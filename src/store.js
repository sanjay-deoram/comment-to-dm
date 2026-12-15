import { DAY } from './instagram.js';
import { eligible, demoPosts } from './rules.js';
import { privateMessage } from '../public/match.js';

export class Store {
  constructor(sql, demo) {
    this.sql = sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS rules (
        media TEXT PRIMARY KEY, title TEXT, keyword TEXT, message TEXT, url TEXT, reply TEXT,
        enabled INTEGER, since INTEGER, sent INTEGER DEFAULT 0,
        checked INTEGER DEFAULT 0, attempted INTEGER DEFAULT 0, scanStart INTEGER, cursor TEXT, error TEXT
      );
      CREATE TABLE IF NOT EXISTS jobs (
        comment TEXT PRIMARY KEY, media TEXT, title TEXT, message TEXT, reply TEXT,
        created INTEGER, expires INTEGER, status TEXT, due INTEGER, tries INTEGER DEFAULT 0,
        dmAt INTEGER, error TEXT
      );
      CREATE INDEX IF NOT EXISTS queue ON jobs(due) WHERE due IS NOT NULL;
      CREATE INDEX IF NOT EXISTS history ON jobs(created);
    `);
    if (demo && !this.get('seeded')) {
      for (const post of demoPosts.slice(0, 5)) this.saveRule(post);
      this.set('seeded', true);
    }
  }

  one(query, ...params) {
    return this.sql.exec(query, ...params).toArray()[0];
  }

  get(key) {
    const row = this.one('SELECT value FROM settings WHERE key = ?', key);
    return row && JSON.parse(row.value);
  }

  set(key, value) {
    this.sql.exec('INSERT OR REPLACE INTO settings VALUES (?, ?)', key, JSON.stringify(value));
  }

  saveRule(rule) {
    const { media, title, keyword, message, url, reply, enabled } = rule;
    // Only a new, explicitly opted-in rule can start before its activation.
    const since = Date.now() - (rule.create === true && enabled && rule.includeRecent === true ? 7 * DAY : 0);
    if (!enabled) this.cancel(media);
    this.sql.exec(`INSERT INTO rules (media, title, keyword, message, url, reply, enabled, since)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(media) DO UPDATE SET title=excluded.title, keyword=excluded.keyword,
        message=excluded.message, url=excluded.url, reply=excluded.reply, enabled=excluded.enabled,
        since=CASE WHEN enabled=0 OR keyword<>excluded.keyword THEN excluded.since ELSE since END,
        cursor=NULL, scanStart=NULL, error=NULL`,
      media, title, keyword, message, url, reply, Number(enabled), since);
  }

  cancel(media) {
    this.sql.exec(`UPDATE jobs SET status='cancelled', due=NULL
      WHERE due IS NOT NULL AND media=?`, media);
  }

  enqueue(owner, comment) {
    const rule = this.one('SELECT * FROM rules WHERE media=?', comment.media);
    const now = Date.now();
    if (!eligible(owner, rule, comment, now)) return;
    // A queued comment retains the resource it matched, even if the rule changes.
    this.sql.exec(`INSERT OR IGNORE INTO jobs
      (comment, media, title, message, reply, created, expires, status, due)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      comment.id, rule.media, rule.title, privateMessage(rule), rule.reply, now, comment.at + 7 * DAY, now);
  }

  dashboard() {
    const rules = this.sql.exec(`SELECT media,title,keyword,message,url,reply,enabled,since,sent,checked,error
      FROM rules ORDER BY rowid`).toArray();
    const activity = this.sql.exec(`SELECT title,media,comment,created,status,error,dmAt,due FROM jobs
      ORDER BY created DESC LIMIT 50`).toArray();
    return {
      rules: rules.map(r => ({ ...r, enabled: !!r.enabled })), activity,
      queued: this.one('SELECT COUNT(*) AS n FROM jobs WHERE due IS NOT NULL').n,
      authError: this.get('authError'),
      pausedUntil: this.get('pausedUntil') || 0, refreshError: this.get('refreshError'),
      subscribed: !!this.get('subscribed'), lastEvent: this.get('lastEvent'),
    };
  }

  nextJob() {
    return this.one('SELECT * FROM jobs WHERE due IS NOT NULL ORDER BY due, rowid LIMIT 1');
  }

  finish(job, status, error = null) {
    this.sql.exec('UPDATE jobs SET status=?, error=?, due=NULL WHERE comment=?', status, error, job.comment);
  }

  privateSent(job) {
    this.sql.exec(`UPDATE jobs SET dmAt=?, status=?, tries=0, error=NULL, due=? WHERE comment=?`,
      Date.now(), job.reply ? 'reply' : 'sent', job.reply ? Date.now() : null, job.comment);
    this.sql.exec('UPDATE rules SET sent=sent+1 WHERE media=?', job.media);
  }

  reschedule(job, due, error) {
    this.sql.exec(`UPDATE jobs SET status=?, due=?, tries=tries+1, error=? WHERE comment=?`,
      job.dmAt ? 'reply' : 'pending', due, error, job.comment);
  }
}
