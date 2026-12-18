import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Store } from '../src/store.js';
import { deliver, poll } from '../src/automation.js';
import { ApiError, commentsFromWebhook, DAY } from '../src/instagram.js';
import { demoPosts, validate } from '../src/rules.js';
import { matches, privateMessage } from '../public/match.js';

const owner = { id: '700', username: 'Studio', scopedId: '701' };
const comment = (media = '18001', id = '123') =>
  ({ media, id, text: 'DESIGN!', from: { id: '99' }, at: Date.now() });

function setup(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = new Store({
    exec(query, ...params) {
      if (!params.length && query.includes('CREATE TABLE')) return sqlite.exec(query);
      const result = sqlite.prepare(query).all(...params);
      return { toArray: () => result };
    },
  }, true);
  let clock = Date.now() + 1000;
  t.mock.method(Date, 'now', () => clock);
  const calls = [];
  const api = {
    dm: async (...args) => calls.push(['dm', ...args]),
    reply: async (...args) => calls.push(['reply', ...args]),
  };
  return { db, api, calls, advance: ms => clock += ms };
}

test('matches only the requested keyword, with case, emoji and punctuation tolerance', () => {
  for (const text of ['design', 'Design', ' DESIGN!! ', '🎨 design 🙌', '“ＤＥＳＩＧＮ”']) assert.ok(matches('design', text));
  for (const text of ['redesign', 'designs', 'no design', '👋', '', null]) assert.ok(!matches('design', text));
  assert.ok(matches('my guide', 'My   GUIDE!'));
  assert.ok(matches('link', 'Link'));
});

test('rule validation preserves numeric IDs as strings and requires a secure resource URL', () => {
  assert.equal(validate({ ...demoPosts[0] }), undefined);
  for (const invalid of [{ media: 100 }, { url: 'javascript:alert(1)' }, { url: 'http://example.org' },
    { url: 'https:example.com' }, { url: 'https://name:pass@example.com' }, { url: 'https://example.com/a b' },
    { keyword: '🔥' }, { keyword: 'C++' }, { message: '🙂'.repeat(300) }]) {
    assert.ok(validate({ ...demoPosts[0], ...invalid }));
  }
});

test('one person can request five different playbooks using the same keyword', async t => {
  const { db, api, advance, calls } = setup(t);
  for (const rule of demoPosts.slice(0, 5)) {
    const event = comment(rule.media, '999' + rule.media);
    db.enqueue(owner, event);
    db.enqueue(owner, event);
  }
  assert.equal(db.dashboard().queued, 5);
  for (const rule of demoPosts.slice(0, 5)) {
    await deliver(db, api, owner);
    assert.deepEqual(calls.splice(0), [
      ['dm', owner.id, '999' + rule.media, privateMessage(rule)],
      ['reply', '999' + rule.media, rule.reply],
    ]);
    advance(5000);
  }
  assert.equal(db.dashboard().queued, 0);
  assert.ok(db.dashboard().rules.every(rule => rule.sent === 1));
});

test('ignore old, missing, hidden, unmatched, nested, self and unconfigured comments', t => {
  const { db } = setup(t);
  for (const extra of [{ at: Date.now() - 5000 }, { at: Date.now() - 8 * DAY }, { at: NaN },
    { parent_id: '100' }, { from: { id: '700' } }, { from: { id: '701' } },
    { from: { id: '100', username: 'studio' } }, { from: null }, { hidden: true },
    { text: 'thanks' }, { media: '888' }, { id: undefined }]) {
    db.enqueue(owner, { ...comment(), ...extra });
  }
  assert.equal(db.dashboard().queued, 0);
});

test('parse both notification formats, including batched changes, while isolating the owner', () => {
  const value = { media: { id: '900' }, comment_id: '101', text: 'design' };
  const entry = { id: owner.id, time: 1700000000, field: 'comments', value };
  const payload = [{ object: 'instagram', entry: [
    entry, { ...entry, id: '333' }, { ...entry, field: 'live_comments' },
    { id: owner.id, time: 1700000000000, changes: [{ field: 'comments', value: { ...value, id: '102' } }] },
  ] }];
  const result = [...commentsFromWebhook(payload, owner.id)];
  assert.deepEqual(result.map(c => c.id), ['101', '102']);
  assert.ok(result.every(c => c.at === 1700000000000 && c.media === '900'));
});

test('no public confirmation for a rejected or ambiguous DM, including interrupted sends', async t => {
  const { db, api, advance, calls } = setup(t);
  for (const [id, status] of [['100', 'failed'], ['101', 'unknown'], ['102', 'unknown']]) {
    db.enqueue(owner, comment('18001', id));
    api.dm = async () => { throw new ApiError('Error', { uncertain: status === 'unknown' }); };
    if (id === '102') db.sql.exec("UPDATE jobs SET status='sending' WHERE comment=?", id);
    await deliver(db, api, owner);
    assert.equal(db.one('SELECT status FROM jobs WHERE comment=?', id).status, status);
    advance(5000);
  }
  assert.deepEqual(calls, []);
  assert.equal(db.dashboard().queued, 0);
});

test('retry only the public reply after the DM succeeds and stop during throttling', async t => {
  const { db, api, calls, advance } = setup(t);
  db.enqueue(owner, comment());
  const reply = api.reply;
  api.reply = async () => { throw new ApiError('Rate limited', { retry: true, throttle: true }); };
  await deliver(db, api, owner);
  assert.ok(db.nextJob().dmAt);
  assert.equal(db.nextJob().status, 'reply');
  api.reply = reply;
  advance(60_000);
  await deliver(db, api, owner);
  assert.equal(calls.length, 1);
  advance(15 * 60_000);
  await deliver(db, api, owner);
  assert.deepEqual(calls.map(c => c[0]), ['dm', 'reply']);
  assert.equal(db.dashboard().rules[0].sent, 1);
});

test('pausing cancels pending jobs, resuming skips paused comments and expired jobs never send', async t => {
  const { db, api, calls, advance } = setup(t);
  const rule = demoPosts[0];
  db.enqueue(owner, comment());
  db.saveRule({ ...rule, enabled: false });
  const paused = comment(rule.media, '222');
  advance(10_000);
  db.saveRule(rule);
  db.enqueue(owner, paused);
  assert.equal(db.dashboard().queued, 0);
  db.enqueue(owner, comment(rule.media, '223'));
  advance(7 * DAY);
  await deliver(db, api, owner);
  assert.deepEqual(calls, []);
  assert.equal(db.dashboard().activity[0].status, 'expired');
});

test('round-robin polling follows cursors through bursts and skips pre-activation history', async t => {
  const { db, api, advance } = setup(t);
  const seen = [];
  api.comments = async (media, cursor) => {
    seen.push([media, cursor]);
    if (media !== '18001') return { rows: [], next: null };
    const row = { ...comment(media, cursor ? '302' : '301'), timestamp: new Date(Date.now()).toISOString() };
    if (!cursor) return { rows: [row], next: 'second' };
    return { rows: [row, { ...row, id: '303', timestamp: new Date(Date.now() - DAY).toISOString() }], next: 'old' };
  };
  for (let i = 0; i < 6; i++) {
    await poll(db, api, owner);
    advance(60_000);
  }
  assert.deepEqual(seen.map(s => s[0]), ['18001', '18002', '18003', '18004', '18005', '18001']);
  assert.equal(seen[5][1], 'second');
  assert.equal(db.dashboard().queued, 2);
  assert.equal(db.one('SELECT cursor FROM rules WHERE media=?', '18001').cursor, null);
});

test('recent matches expire seven days after the comment and resuming only processes new comments', async t => {
  const { db, api, calls, advance } = setup(t);
  const rule = { ...demoPosts[6], keyword: 'link' };
  db.saveRule({ ...rule, create: true, includeRecent: true });
  const before = Date.now() - 7 * DAY;
  const old = { ...comment(rule.media), text: 'link', at: before };
  db.enqueue(owner, old);
  assert.equal(db.nextJob(), undefined);
  db.enqueue(owner, { ...old, at: before + 5000 });
  assert.equal(db.nextJob().expires, Date.now() + 5000);
  advance(5000);
  await deliver(db, api, owner);
  assert.equal(db.dashboard().activity[0].status, 'expired');
  assert.deepEqual(calls, []);
  db.saveRule({ ...rule, enabled: false });
  advance(60_000);
  db.saveRule(rule);
  db.enqueue(owner, { ...old, id: '124', at: Date.now() - 1000 });
  assert.equal(db.nextJob(), undefined);
});

test('no public reply when left empty, queued resource is frozen at match time', async t => {
  const { db, api, calls } = setup(t);
  const rule = { ...demoPosts[0], reply: '' };
  db.saveRule(rule);
  db.enqueue(owner, comment());
  db.saveRule({ ...rule, url: 'https://example.org/new' });
  await deliver(db, api, owner);
  assert.deepEqual(calls, [['dm', owner.id, '123', privateMessage(rule)]]);
});

test('revoked credentials suspend delivery until a new token is supplied', async t => {
  const { db, api, calls, advance } = setup(t);
  db.enqueue(owner, comment());
  const dm = api.dm;
  api.dm = async () => { throw new ApiError('Reconnect', { code: 190 }); };
  await deliver(db, api, owner);
  assert.equal(db.dashboard().authError, 'Reconnect');
  api.dm = dm;
  advance(30_000);
  await deliver(db, api, owner);
  assert.equal(calls.length, 0);
  db.set('authError', null);
  await deliver(db, api, owner);
  assert.deepEqual(calls.map(c => c[0]), ['dm', 'reply']);
});

test('the post index pages newest first and searches every indexed post', t => {
  const { db } = setup(t);
  const seen = [];
  let page = db.posts();
  assert.equal(page.page, 1);
  while (true) {
    seen.push(...page.posts.map(post => post.media));
    if (page.page >= page.pages) break;
    page = db.posts({ page: page.page + 1 });
  }
  const total = db.one('SELECT COUNT(*) AS n FROM media').n;
  assert.equal(seen.length, total);
  assert.equal(new Set(seen).size, total);
  assert.equal(page.total, total);
  assert.equal(page.pages, Math.ceil(total / 20));
  assert.equal(db.posts().posts.length, 20);
  // A page past the end clamps to the last page.
  assert.deepEqual(db.posts({ page: 9999 }).posts, page.posts);
  assert.equal(seen[0], demoPosts[0].media);
  // The oldest post is found without paging to it.
  assert.deepEqual(db.posts({ query: 'KERNING' }).posts.map(post => post.title).slice(0, 2),
    ['Kerning in practice #1', 'Kerning in practice #2']);
  const old = db.posts({ query: 'https://www.instagram.com/reel/Demo18152/?igsh=abc' }).posts;
  assert.deepEqual(old.map(post => post.media), ['18152']);
  assert.deepEqual(db.posts({ query: '18152' }).posts.map(post => post.media), ['18152']);
  assert.equal(db.posts({ query: '100%' }).posts.length, 0, 'wildcards are matched literally');
});

test('Activity shows the latest 20 matches and searches by post, comment or status', t => {
  const { db } = setup(t);
  const first = db.activity();
  assert.equal(first.activity.length, 20);
  assert.equal(first.next, undefined, 'only the latest 20, no further pages');
  assert.equal(new Set(first.activity.map(row => row.comment)).size, 20);
  assert.ok(first.activity.every((row, i, all) => !i || all[i - 1].created >= row.created));
  assert.ok(first.posts.some(post => post.media === first.activity[0].media));
  assert.ok(db.activity({ query: 'typography' }).activity.every(row => row.title === demoPosts[0].title));
  assert.ok(db.activity({ query: 'failed' }).activity.every(row => row.status === 'failed'));
  assert.deepEqual(db.activity({ query: '17900000003' }).activity.map(row => row.comment), ['17900000003']);
});

test('profile pictures are accepted only from Instagram image hosts', async () => {
  const { pictureUrl } = await import('../src/instagram.js');
  assert.equal(pictureUrl('https://scontent-lax3-1.cdninstagram.com/v/p.jpg?x=1'), 'https://scontent-lax3-1.cdninstagram.com/v/p.jpg?x=1');
  assert.equal(pictureUrl('https://scontent.xx.fbcdn.net/p.jpg'), 'https://scontent.xx.fbcdn.net/p.jpg');
  for (const bad of ['http://scontent.cdninstagram.com/p.jpg', 'https://evil.com/cdninstagram.com.jpg',
    'https://cdninstagram.com.evil.com/p.jpg', 'javascript:alert(1)', undefined, '']) assert.equal(pictureUrl(bad), null);
});

test('a pause or deletion during delivery cancels the remaining steps, even after reactivation', async t => {
  const { db, api, advance, calls } = setup(t);
  const rule = demoPosts[0];
  for (const action of ['pause', 'delete']) {
    for (const result of ['accepted', 'transient']) {
      const id = String(500 + calls.length);
      db.enqueue(owner, comment(rule.media, id));
      const request = Promise.withResolvers();
      api.dm = () => { calls.push('dm'); return request.promise; };
      const sending = deliver(db, api, owner);
      if (action === 'pause') db.saveRule({ ...rule, enabled: false });
      else {
        db.cancel(rule.media);
        db.sql.exec('DELETE FROM rules WHERE media=?', rule.media);
      }
      advance(1000);
      db.saveRule(rule);
      if (result === 'accepted') request.resolve();
      else request.reject(new ApiError('Busy', { retry: true }));
      await sending;
      const job = db.one('SELECT * FROM jobs WHERE comment=?', id);
      assert.equal(job.status, 'cancelled');
      assert.equal(job.due, null);
      assert.equal(!!job.dmAt, result === 'accepted');
      advance(60_000);
    }
  }
  assert.deepEqual(calls, ['dm', 'dm', 'dm', 'dm']);
});

test('an expired token response cannot disable an account that has since reconnected', async t => {
  const { db, api, advance, calls } = setup(t);
  db.set('token', 'first');
  db.enqueue(owner, comment());
  const requests = Promise.withResolvers();
  const old = { dm: () => requests.promise, comments: () => requests.promise };
  const pending = [deliver(db, old, owner), poll(db, old, owner)];
  db.set('token', 'replacement');
  requests.reject(new ApiError('Expired', { code: 190 }));
  await Promise.all(pending);
  assert.ok(!db.get('authError'));
  assert.equal(db.dashboard().rules[0].error, null);
  advance(5000);
  await deliver(db, api, owner);
  assert.deepEqual(calls.map(call => call[0]), ['dm', 'reply']);
});

test('reconnecting mid-send leaves only the public reply for the new token', async t => {
  const { db, api, advance, calls } = setup(t);
  db.set('token', 'first');
  db.enqueue(owner, comment());
  await deliver(db, {
    credential: 'first',
    dm: async () => db.set('token', 'replacement'),
    reply: async () => assert.fail('old token must not post a reply'),
  }, owner);
  assert.equal(db.nextJob().status, 'reply');
  advance(30_000);
  await deliver(db, api, owner);
  assert.deepEqual(calls.map(call => call[0]), ['reply']);
  assert.equal(db.dashboard().rules[0].sent, 1);
});
