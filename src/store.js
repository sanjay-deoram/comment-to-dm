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
      CREATE TABLE IF NOT EXISTS media (
        media TEXT PRIMARY KEY, type TEXT, date TEXT, link TEXT, caption TEXT, title TEXT,
        thumbnail TEXT, likes INTEGER, comments INTEGER, seen INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS newest ON media(date DESC, media DESC);
    `);
    // Existing workspaces predate the edit check. Give each save a new revision
    // so an old tab cannot overwrite a change or recreate a deleted automation.
    if (!sql.exec('PRAGMA table_info(rules)').toArray().some(column => column.name === 'revision')) {
      sql.exec("ALTER TABLE rules ADD COLUMN revision TEXT NOT NULL DEFAULT ''");
    }
    if (demo && !this.get('seeded')) {
      for (const post of demoPosts.slice(0, 5)) this.saveRule(post);
      this.set('seeded', true);
    }
    if (demo && !this.get('seededIndex')) this.seedDemo();
  }

  // The demo indexes enough posts and matches to scroll and search through pages.
  seedDemo() {
    const topics = ['Kerning in practice', 'Picking a typeface', 'Contrast checks', 'Spacing systems',
      'Icon grids', 'Logo sketches', 'Moodboards', 'Portfolio review', 'Client feedback', 'Design tokens'];
    const extra = Array.from({ length: 52 }, (_, i) => ({
      media: String(18101 + i), type: i % 3 ? 'Reel' : 'Post',
      title: `${topics[i % topics.length]} #${Math.floor(i / topics.length) + 1}`,
      date: new Date(Date.UTC(2026, 3, 30) - i * 5 * DAY).toISOString(),
    }));
    this.saveMedia([...demoPosts, ...extra].map(post => ({
      ...post, caption: post.title, link: `https://www.instagram.com/reel/Demo${post.media}/`,
      likes: Math.round(3120 / (Number(post.media) - 17990)), comments: Math.round(412 / (Number(post.media) - 17990)),
    })), 1);
    const now = Date.now();
    const statuses = ['sent', 'sent', 'reply', 'sent', 'failed', 'sent', 'pending', 'sent'];
    for (let i = 0; i < 46; i++) {
      const post = demoPosts[i % 5];
      const status = statuses[i % statuses.length];
      this.sql.exec(`INSERT OR IGNORE INTO jobs (comment, media, title, message, reply, created, expires, status, dmAt, error)
        VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?)`, String(17900000001 + i), post.media, post.title, post.reply,
        now - 6e5 - i * 37e5, now + DAY, status, ['sent', 'reply'].includes(status) ? now - i * 37e5 : null,
        status === 'failed' ? 'Instagram rate limit reached (code 4).' : null);
    }
    this.set('mediaIndex', { complete: true, generation: 1, indexedAt: now, headAt: now });
    this.set('seededIndex', true);
  }

  saveMedia(posts, generation) {
    for (const post of posts) {
      this.sql.exec(`INSERT INTO media (media, type, date, link, caption, title, thumbnail, likes, comments, seen)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(media) DO UPDATE SET type=excluded.type, date=excluded.date, link=excluded.link,
          caption=excluded.caption, title=excluded.title, thumbnail=excluded.thumbnail, likes=excluded.likes,
          comments=excluded.comments, seen=MAX(coalesce(seen, 0), excluded.seen)`,
        post.media, post.type, post.date || '', post.link || null, post.caption || '', post.title,
        post.thumbnail || null, post.likes ?? null, post.comments ?? null, generation);
    }
  }

  // Newest first, in numbered pages. A search matches the caption, a pasted post or Reel URL,
  // or a media ID. total counts every indexed match, so the pager knows how many pages exist.
  posts({ query = '', page = 1, limit = 20 } = {}) {
    const code = query.match(/instagram\.com\/(?:reels?|p|tv)\/([\w-]+)/i)?.[1];
    const where = code ? 'WHERE instr(link, ?) > 0' : 'WHERE instr(lower(caption), ?) > 0 OR media = ?';
    const args = code ? [`/${code}/`] : [query.toLowerCase(), query];
    const total = this.one(`SELECT COUNT(*) AS n FROM media ${where}`, ...args).n;
    const pages = Math.max(1, Math.ceil(total / limit));
    page = Math.min(Math.max(1, Math.floor(page) || 1), pages);
    const rows = this.sql.exec(`SELECT * FROM media ${where} ORDER BY date DESC, media DESC LIMIT ? OFFSET ?`,
      ...args, limit, (page - 1) * limit).toArray();
    return { posts: rows.map(media), page, pages, total };
  }

  postsFor(ids) {
    const unique = [...new Set(ids)].slice(0, 200);
    if (!unique.length) return [];
    return this.sql.exec(`SELECT * FROM media WHERE media IN (${unique.map(() => '?').join()})`, ...unique)
      .toArray().map(media);
  }

  // Newest first, searchable by post name, comment ID or status.
  activity({ query = '', limit = 20 } = {}) {
    const activity = this.sql.exec(`SELECT title,media,comment,created,status,error,dmAt,due FROM jobs
      WHERE instr(lower(title), ?) > 0 OR comment = ? OR status = ?
      ORDER BY created DESC, comment DESC LIMIT ?`,
      query.toLowerCase(), query, query.toLowerCase(), limit).toArray();
    return { activity, posts: this.postsFor(activity.map(row => row.media)) };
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
    this.sql.exec(`INSERT INTO rules (media, title, keyword, message, url, reply, enabled, since, revision)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(media) DO UPDATE SET title=excluded.title, keyword=excluded.keyword,
        message=excluded.message, url=excluded.url, reply=excluded.reply, enabled=excluded.enabled, revision=excluded.revision,
        since=CASE WHEN enabled=0 OR keyword<>excluded.keyword THEN excluded.since ELSE since END,
        cursor=NULL, scanStart=NULL, error=NULL`,
      media, title, keyword, message, url, reply, Number(enabled), since, crypto.randomUUID());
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
    const rules = this.sql.exec(`SELECT media,title,keyword,message,url,reply,enabled,since,sent,checked,error,revision
      FROM rules ORDER BY rowid`).toArray();
    const { activity } = this.activity();
    return {
      rules: rules.map(r => ({ ...r, enabled: !!r.enabled })), activity,
      matches: this.one('SELECT COUNT(*) AS n FROM jobs').n,
      // Index rows for every automation and Activity row, for thumbnails, type and stats.
      posts: this.postsFor([...rules.map(r => r.media), ...activity.map(row => row.media)]),
      queued: this.one('SELECT COUNT(*) AS n FROM jobs WHERE due IS NOT NULL').n,
      authError: this.get('tokenError') || this.get('authError'),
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
    // A pause or deletion during the send permanently cancels the rest of this job,
    // even when the post already has a new active rule by the time Instagram answers.
    job.dmAt = Date.now();
    job.tries = 0;
    if (!this.one("SELECT 1 FROM jobs WHERE comment=? AND status='sending'", job.comment)) {
      this.sql.exec('UPDATE jobs SET dmAt=?, status=?, due=NULL WHERE comment=?',
        job.dmAt, job.reply ? 'cancelled' : 'sent', job.comment);
      return false;
    }
    this.sql.exec(`UPDATE jobs SET dmAt=?, status=?, tries=0, error=NULL, due=? WHERE comment=?`,
      job.dmAt, job.reply ? 'reply' : 'sent', job.reply ? job.dmAt : null, job.comment);
    this.sql.exec('UPDATE rules SET sent=sent+1 WHERE media=?', job.media);
    return !!job.reply;
  }

  reschedule(job, due, error) {
    this.sql.exec(`UPDATE jobs SET status=?, due=?, tries=tries+1, error=? WHERE comment=?`,
      job.dmAt ? 'reply' : 'pending', due, error, job.comment);
  }
}

const media = row => ({
  media: row.media, type: row.type, date: row.date, link: row.link, caption: row.caption, title: row.title,
  thumbnail: row.thumbnail ?? undefined, likes: row.likes ?? undefined, comments: row.comments ?? undefined,
});
