import { ApiError, DAY, errorText } from './instagram.js';

const MINUTE = 60_000;

// Share one cooldown across the dashboard, scheduled checks and delivery.
export async function accountRequest(db, api, request) {
  const authError = db.get('authError');
  if (authError) throw new ApiError(authError, { code: 190 });
  if (db.get('pausedUntil') > Date.now()) {
    throw new ApiError('Instagram has temporarily limited requests. Wait a few minutes, then refresh.', { throttle: true, retry: true });
  }
  const token = db.get('token');
  // A reconnect can happen between the DM and its public reply, or between pages.
  if (api.credential && api.credential !== token) {
    throw new ApiError('The connection changed. Try again with the updated account.', { retry: true });
  }
  try {
    return await request(api);
  } catch (error) {
    if (error.throttle && !(db.get('pausedUntil') > Date.now())) db.set('pausedUntil', Date.now() + 15 * MINUTE);
    if (error.code === 190 && token === db.get('token')) db.set('authError', errorText(error));
    throw error;
  }
}

// Fetch one page per minute across the account. Rotate even on failures. A busy
// post keeps a cursor until we reach the previous scan's overlapping watermark.
export async function poll(db, api, owner) {
  const now = Date.now();
  const rule = db.one('SELECT * FROM rules WHERE enabled=1 ORDER BY attempted, rowid LIMIT 1');
  if (!rule || db.get('authError') || db.get('pausedUntil') > now) return;
  db.sql.exec('UPDATE rules SET attempted=? WHERE media=?', now, rule.media);

  try {
    const { rows, next } = await accountRequest(db, api, client => client.comments(rule.media, rule.cursor));
    const current = db.one('SELECT * FROM rules WHERE media=?', rule.media);
    if (!current?.enabled || current.revision !== rule.revision || current.attempted !== now) return;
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
    if (error.code === 190 && !db.get('authError')) return;
    // Restart an invalidated cursor without advancing the watermark.
    if (error.code === 100) db.sql.exec('UPDATE rules SET cursor=NULL, scanStart=NULL WHERE media=? AND revision=?', rule.media, rule.revision);
    db.sql.exec('UPDATE rules SET error=? WHERE media=? AND revision=?', errorText(error), rule.media, rule.revision);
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
      await accountRequest(db, api, client => client.dm(owner.id, job.comment, job.message));
      if (!db.privateSent(job)) return;
    }
    db.sql.exec("UPDATE jobs SET status='posting' WHERE comment=?", job.comment);
    await accountRequest(db, api, client => client.reply(job.comment, job.reply));
    db.finish(job, 'sent');
  } catch (error) {
    const message = errorText(error);
    if (error.uncertain) return db.finish(job, 'unknown', message + ' Check Instagram before replying manually.');
    if (!db.one('SELECT 1 FROM jobs WHERE comment=? AND due IS NOT NULL', job.comment)) return;
    if (error.code === 190) return db.reschedule(job, Date.now(), message);
    if (error.retry && job.tries < 5) {
      const delay = Math.max(30_000 * 2 ** job.tries, error.throttle ? 15 * MINUTE : 0);
      return db.reschedule(job, Date.now() + delay, message);
    }
    db.finish(job, 'failed', message);
  }
}
