import { DAY, errorText } from './instagram.js';

const MINUTE = 60_000;

export function backoff(db, error) {
  if (error.throttle) db.set('pausedUntil', Date.now() + 15 * MINUTE);
  if (error.code === 190) db.set('authError', errorText(error));
}

// Fetch one page per minute across the account. Rotate even on failures. A busy
// post keeps a cursor until we reach the previous scan's overlapping watermark.
export async function poll(db, api, owner) {
  const now = Date.now();
  const rule = db.one('SELECT * FROM rules WHERE enabled=1 ORDER BY attempted, rowid LIMIT 1');
  if (!rule || db.get('authError') || db.get('pausedUntil') > now) return;
  db.sql.exec('UPDATE rules SET attempted=? WHERE media=?', now, rule.media);

  try {
    const { rows, next } = await api.comments(rule.media, rule.cursor);
    const current = db.one('SELECT * FROM rules WHERE media=?', rule.media);
    if (!current?.enabled || current.since !== rule.since || current.attempted !== now) return;
    const cutoff = Math.max(rule.since, rule.checked - 2 * MINUTE, now - 7 * DAY);
    let more = !!next;
    for (const row of rows) {
      const at = Date.parse(row.timestamp);
      if (at < cutoff) { more = false; break; }
      db.enqueue(owner, { ...row, media: rule.media, at });
    }
    const started = rule.scanStart ?? now;
    db.sql.exec(`UPDATE rules SET cursor=?, scanStart=?, checked=?, error=NULL WHERE media=?`,
      more ? next : null, more ? started : null, more ? rule.checked : started, rule.media);
  } catch (error) {
    backoff(db, error);
    // Restart an invalidated cursor without advancing the watermark.
    if (error.code === 100) db.sql.exec('UPDATE rules SET cursor=NULL, scanStart=NULL WHERE media=?', rule.media);
    db.sql.exec('UPDATE rules SET error=? WHERE media=?', errorText(error), rule.media);
  }
}

export function dueTime(db, job) {
  return Math.max(job.due, db.get('pausedUntil') || 0, job.dmAt ? 0 : db.get('nextDm') || 0);
}

// Run only from the object's single alarm. Persist the in-flight state before
// each side effect. A crash after a send cannot safely be treated as a failure.
export async function deliver(db, api, owner) {
  if (db.get('authError')) return;
  const job = db.nextJob();
  if (!job || dueTime(db, job) > Date.now()) return;
  if (['sending', 'posting'].includes(job.status)) {
    return db.finish(job, 'unknown', 'Interrupted during delivery. Check Instagram before responding.');
  }
  if (job.expires <= Date.now()) return db.finish(job, 'expired', 'The reply window closed.');
  if (!db.one('SELECT media FROM rules WHERE enabled=1 AND media=?', job.media)) return db.finish(job, 'cancelled');

  try {
    if (!job.dmAt) {
      db.set('nextDm', Date.now() + 5_000);
      db.sql.exec("UPDATE jobs SET status='sending' WHERE comment=?", job.comment);
      await api.dm(owner.id, job.comment, job.message);
      db.privateSent(job);
      job.dmAt = Date.now();
      job.tries = 0;
      if (!job.reply) return;
      if (!db.one('SELECT media FROM rules WHERE enabled=1 AND media=?', job.media)) return db.finish(job, 'cancelled');
    }
    db.sql.exec("UPDATE jobs SET status='posting' WHERE comment=?", job.comment);
    await api.reply(job.comment, job.reply);
    db.finish(job, 'sent');
  } catch (error) {
    backoff(db, error);
    const message = errorText(error);
    if (error.uncertain) return db.finish(job, 'unknown', message);
    if (error.code === 190) return db.reschedule(job, Date.now(), message);
    if (error.retry && job.tries < 5) {
      const delay = Math.max(30_000 * 2 ** job.tries, error.throttle ? 15 * MINUTE : 0);
      return db.reschedule(job, Date.now() + delay, message);
    }
    db.finish(job, 'failed', message);
  }
}
