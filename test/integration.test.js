import { globSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';
import { demoPosts } from '../src/rules.js';

const origin = 'https://app.test';
const bindings = {
  ADMIN_KEY: 'a'.repeat(64), TOKEN_KEY: 'b'.repeat(64), GRAPH_VERSION: 'v27.0',
  WEBHOOK_VERIFY_TOKEN: 'test-verify', META_APP_SECRET: 'test-signature',
};
const owner = { id: '100', user_id: '200', username: 'owner', profile_picture_url: 'https://scontent.cdninstagram.com/owner.jpg' };
const token = 'IGtest-access-token';

async function setup(t, demo = false) {
  const calls = [];
  const comments = [];
  const latest = { id: '18001', caption: 'First', media_type: 'IMAGE', media_url: 'https://img.cdninstagram.com/first.jpg',
    timestamp: new Date().toISOString() };
  const older = {
    id: '18007', caption: 'Starter kit\nComment LINK for my template', media_type: 'VIDEO',
    permalink: 'https://www.instagram.com/reel/OldExample/', timestamp: '2022-10-12T12:00:00+0000',
    thumbnail_url: 'https://img.cdninstagram.com/old.jpg', media_url: 'https://img.cdninstagram.com/old.mp4',
  };
  let currentToken = token;
  const graph = {};
  const sources = globSync('src/*.js').filter(path => path !== 'src/index.js');
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: ['src/index.js', ...sources, 'public/match.js'].map(path => ({ type: 'ESModule', path })),
    compatibilityDate: '2026-11-01',
    unsafeInspectDurableObjects: true,
    durableObjects: { WORKSPACE: { className: 'Workspace', useSQLite: true } },
    bindings: demo ? { DEMO: 'true' } : bindings,
    async outboundService(request) {
      const url = new URL(request.url);
      assert.equal(url.host, 'graph.instagram.com');
      if (url.pathname === '/refresh_access_token') {
        assert.equal(url.searchParams.get('grant_type'), 'ig_refresh_token');
        assert.equal(url.searchParams.get('access_token'), currentToken);
        currentToken = 'new-test-secret';
        return Response.json({ access_token: currentToken });
      }
      assert.equal(request.headers.get('authorization'), 'Bearer ' + currentToken);
      const body = request.method === 'POST' ? await request.json() : null;
      calls.push({ path: url.pathname, body });
      if (graph[url.pathname]) return graph[url.pathname](url);
      switch (url.pathname) {
        case '/v27.0/me': return Response.json(owner);
        case '/v27.0/200/media': {
          const fields = url.searchParams.get('fields').split(',');
          assert.ok(fields.includes('thumbnail_url') && fields.includes('media_type'));
          assert.ok(!fields.includes('media_product_type'));
          if (url.searchParams.has('after')) {
            assert.equal(url.searchParams.get('after'), 'page+2=');
            return Response.json({ data: [older] });
          }
          return Response.json({ data: [latest], paging: { next: 'https://graph.instagram.com/next', cursors: { after: 'page+2=' } } });
        }
        case '/v27.0/18001': return Response.json(url.searchParams.get('fields').includes('thumbnail_url')
          ? { media_type: 'IMAGE', media_url: 'https://img.cdninstagram.com/fresh.jpg' } : { like_count: 42, comments_count: 7 });
        case '/v27.0/18001/insights': {
          // A token without the insights permission is rejected for every metric.
          return Response.json({ error: { code: 10, message: 'Permission denied' } }, { status: 403 });
        }
        case '/v27.0/200/subscribed_apps': return Response.json({ success: true });
        case '/v27.0/18001/comments':
        case '/v27.0/18009/comments':
        case '/v27.0/18007/comments': return Response.json({ data: comments });
        case '/v27.0/200/messages': return Response.json({ message_id: 'abc' });
        case '/v27.0/300/replies': return Response.json({ id: '301' });
        default: throw new Error('Unexpected Graph request ' + url.pathname);
      }
    },
  }));
  t.after(() => mf.dispose());
  let cookie = '';
  const base = demo ? 'http://127.0.0.1:8787' : origin;
  const get = path => mf.dispatchFetch(base + path, { headers: { cookie } });
  const post = (path, data, headers) => mf.dispatchFetch(base + path, {
    method: 'POST', body: JSON.stringify(data), headers: { cookie, origin: base, 'Content-Type': 'application/json', ...headers },
  });
  const state = async () => (await get('/api/state')).json();
  async function connect() {
    const login = await post('/api/login', { key: bindings.ADMIN_KEY });
    assert.equal(login.status, 200);
    cookie = login.headers.get('set-cookie').split(';')[0];
    const response = await post('/api/connect', { token });
    assert.equal(response.status, 200, await response.text());
    const save = await post('/api/rules', { ...demoPosts[0], create: true });
    assert.equal(save.status, 200, await save.text());
  }
  async function sent() {
    for (let i = 0; i < 80; i++) {
      const result = await state();
      if (result.activity[0]?.status === 'sent') return result;
      await wait(50);
    }
    assert.fail(JSON.stringify(await state()) + JSON.stringify(calls));
  }
  const storage = () => mf.unsafeGetDurableObjectStorage('', 'Workspace', { name: 'owner' });
  return { mf, get, post, calls, comments, connect, state, sent, latest, graph, storage };
}

test('demo runs without keys, persists edits and cannot contact Instagram', async t => {
  const { state, post, calls, mf } = await setup(t, true);
  assert.equal((await mf.dispatchFetch(origin + '/api/state')).status, 403);
  const { rules } = await state();
  assert.equal(rules.length, 5);
  assert.equal((await post('/api/rules', { ...rules[0], enabled: false })).status, 200);
  assert.equal((await state()).rules[0].enabled, false);
  assert.equal((await post('/api/connect', { token })).status, 404);
  assert.deepEqual(calls, []);
});

test('production requires HTTPS, limits public request sizes and rejects tampered sessions', async t => {
  const { mf, post, calls } = await setup(t);
  assert.equal((await mf.dispatchFetch('http://app.test/api/state')).status, 403);
  assert.equal((await post('/api/login', { key: 'x'.repeat(5000) })).status, 413);
  const headers = { 'x-hub-signature-256': 'sha256=' + 'a'.repeat(64) };
  assert.equal((await post('/webhook', { data: 'x'.repeat(1024 * 1024) }, headers)).status, 413);
  const login = await post('/api/login', { key: bindings.ADMIN_KEY });
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /Secure; HttpOnly; SameSite=Strict/);
  const altered = cookie.split(';')[0].replace('session=', 'session=9');
  const response = await mf.dispatchFetch(origin + '/api/state', { headers: { cookie: altered } });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls, []);
});

test('private workspace, owner discovery, media picker and scheduled delivery', async t => {
  const { get, post, connect, mf, comments, calls, sent } = await setup(t);
  assert.equal((await get('/api/state')).status, 401);
  assert.equal((await post('/api/login', { key: 'wrong' })).status, 401);
  assert.equal((await post('/api/login', { key: bindings.ADMIN_KEY }, { origin: 'https://other.test' })).status, 403);
  await connect();
  // The profile picture reaches the dashboard.
  assert.equal((await (await get('/api/state')).json()).picture, owner.profile_picture_url);
  const media = await (await get('/api/media')).json();
  assert.equal(media.posts[0].media, '18001');
  assert.equal((await post('/api/rules', { ...demoPosts[0], create: true })).status, 409);
  comments.push({ id: '300', text: 'DESIGN!', from: { id: '400' }, timestamp: new Date().toISOString() });
  const worker = await mf.getWorker();
  await worker.scheduled({ cron: '* * * * *' });
  const result = await sent();
  assert.equal(result.rules[0].sent, 1);
  assert.equal(JSON.stringify(result).includes(token), false);
  assert.deepEqual(calls.slice(-2), [
    { path: '/v27.0/200/messages', body: { recipient: { comment_id: '300' },
      message: { text: demoPosts[0].message + '\n' + demoPosts[0].url } } },
    { path: '/v27.0/300/replies', body: { message: demoPosts[0].reply } },
  ]);
  assert.equal((await get('/tick')).status, 404);
});

test('post stats show likes and comments, and flag a token without the insights permission', async t => {
  const { get, connect, calls } = await setup(t);
  await connect();
  const stats = await (await get('/api/stats?media=18001')).json();
  assert.deepEqual(stats, { likes: 42, comments: 7, views: null, saves: null, shares: null, insights: false,
    viewsError: 'Check the Instagram permissions in your Meta app, then generate a new token (code 10).' });
  const requests = calls.length;
  assert.deepEqual(await (await get('/api/stats?media=18001')).json(), stats);
  assert.equal(calls.length, requests, 'the second request is served from the cache');
  assert.equal((await get('/api/stats?media=abc')).status, 404);
});

test('browse an older Reel, attach LINK and get new comments even years after publication', async t => {
  const { get, post, connect, latest, mf, comments, calls, sent, state } = await setup(t);
  await connect();
  // A page past the indexed posts waits for older ones from Instagram instead of coming back short.
  const deep = await (await get('/api/media?page=2')).json();
  assert.deepEqual(deep.posts.map(post => post.media), ['18001', '18007']);
  assert.equal(deep.indexing, false);
  assert.equal(deep.page, 1, 'a page past the last one clamps to it');
  const first = await (await get('/api/media')).json();
  assert.equal(first.posts[0].thumbnail, latest.media_url);
  // Older pages are indexed in the background, then search finds them without paging.
  let index = first;
  for (let i = 0; index.indexing && i < 40; i++) {
    await wait(25);
    index = await (await get('/api/media')).json();
  }
  assert.equal(index.indexing, false);
  assert.deepEqual(index.posts.map(post => post.media), ['18001', '18007']);
  const page = await (await get('/api/media?q=' + encodeURIComponent('starter KIT'))).json();
  const [reel] = page.posts;
  assert.equal(page.posts.length, 1);
  assert.equal(page.pages, 1);
  assert.equal(reel.media, '18007');
  assert.equal(reel.type, 'Reel');
  assert.equal(reel.title, 'Starter kit');
  assert.match(reel.caption, /Comment LINK/);
  assert.equal(reel.thumbnail, 'https://img.cdninstagram.com/old.jpg');
  assert.equal(JSON.stringify(page).includes('.mp4'), false);
  const byLink = await (await get('/api/media?q=' + encodeURIComponent('instagram.com/reel/OldExample/?igsh=1'))).json();
  assert.deepEqual(byLink.posts.map(post => post.media), ['18007']);
  const thumbnail = await (await get('/api/thumbnail?media=18001')).json();
  assert.equal(thumbnail.thumbnail, 'https://img.cdninstagram.com/fresh.jpg');
  const rule = { ...demoPosts[6], title: reel.title, media: reel.media, keyword: 'link', create: true };
  assert.equal((await post('/api/rules', rule)).status, 200);
  assert.equal((await post('/api/status', { ...(await state()).rules[0], enabled: false })).status, 200);
  comments.push(
    { id: '300', from: { id: '701' }, text: 'LINK!', timestamp: new Date().toISOString() },
    { id: '299', from: { id: '702' }, text: 'link', timestamp: new Date(Date.now() - 60_000).toISOString() },
  );
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  const result = await sent();
  assert.deepEqual(result.activity.map(job => job.comment), ['300']);
  assert.equal(calls.at(-3).path, '/v27.0/18007/comments');
  assert.equal(calls.at(-2).body.recipient.comment_id, '300');
  assert.ok(calls.at(-2).body.message.text.endsWith(rule.url));
  assert.equal(calls.at(-1).path, '/v27.0/300/replies');
});

test('refresh after publishing and deliver the resource assigned to the new video', async t => {
  const { get, post, connect, latest, mf, comments, calls, sent } = await setup(t);
  await connect();
  assert.equal((await (await get('/api/media')).json()).posts[0].media, '18001');
  Object.assign(latest, { id: '18009', media_type: 'VIDEO', caption: 'Just published', timestamp: new Date(Date.now() + 1000).toISOString() });
  const refreshed = await (await get('/api/media?refresh=1')).json();
  const [video] = refreshed.posts;
  assert.equal(video.media, '18009');
  assert.equal(video.type, 'Video');
  assert.equal(video.thumbnail, undefined);
  const rule = { ...demoPosts[0], media: video.media, title: video.title, url: 'https://example.com/new', create: true };
  assert.equal((await post('/api/rules', rule)).status, 200);
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  comments.push({ id: '300', from: { id: '701' }, text: 'design', timestamp: new Date().toISOString() });
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  const result = await sent();
  assert.equal(result.activity[0].media, video.media);
  assert.equal(calls.at(-3).path, '/v27.0/18009/comments');
  assert.ok(calls.at(-2).body.message.text.endsWith(rule.url));
  assert.equal(calls.at(-1).path, '/v27.0/300/replies');
});

test('explicit recent-comment opt-in is creation-only and cannot bypass the reply window', async t => {
  const { state, post, connect, comments, mf, sent } = await setup(t);
  await connect();
  const rule = { ...demoPosts[6], keyword: 'link', create: true, includeRecent: true };
  assert.equal((await post('/api/rules', { ...rule, enabled: false })).status, 400);
  assert.equal((await post('/api/rules', rule)).status, 200);
  assert.equal((await post('/api/rules', rule)).status, 409);
  assert.equal((await post('/api/rules', { ...rule, create: false })).status, 400);
  assert.equal((await post('/api/status', { ...(await state()).rules[0], enabled: false })).status, 200);
  for (const [id, days] of [['300', 3], ['299', 8]]) {
    comments.push({ id, text: 'Link', from: { id: '711' }, timestamp: new Date(Date.now() - days * 86_400_000).toISOString() });
  }
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  const result = await sent();
  assert.deepEqual(result.activity.map(job => job.comment), ['300']);
});

test('webhook handshake, raw signature, duplicate notifications and polling share one job', async t => {
  const { get, post, connect, sent, state, mf, comments, calls } = await setup(t);
  await connect();
  const query = '/webhook?hub.mode=subscribe&hub.challenge=1234&hub.verify_token=';
  assert.equal((await get(query + 'bad')).status, 403);
  assert.equal(await (await get(query + bindings.WEBHOOK_VERIFY_TOKEN)).text(), '1234');
  assert.equal((await post('/api/subscribe', {})).status, 200);
  const value = { id: '300', media: { id: '18001' }, text: 'design', from: { id: '400' } };
  const payload = { object: 'instagram', entry: [{ id: '200', time: Date.now(), changes: [{ field: 'comments', value }] }] };
  const signature = createHmac('sha256', bindings.META_APP_SECRET).update(JSON.stringify(payload)).digest('hex');
  const headers = { 'x-hub-signature-256': 'sha256=' + signature };
  assert.equal((await post('/webhook', {}, headers)).status, 403);
  assert.equal((await post('/webhook', payload)).status, 403);
  const responses = await Promise.all([post('/webhook', payload, headers), post('/webhook', payload, headers)]);
  assert.ok(responses.every(r => r.status === 200));
  await sent();
  comments.push({ ...value, timestamp: new Date().toISOString() });
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  assert.equal((await state()).activity.length, 1);
  assert.equal(calls.filter(c => c.path.endsWith('/messages')).length, 1);
});

test('token rotation encrypts the replacement and never exposes it to the dashboard', async t => {
  const { mf, connect, state } = await setup(t);
  await connect();
  const storage = await mf.unsafeGetDurableObjectStorage('', 'Workspace', { name: 'owner' });
  const old = await storage.exec("SELECT value FROM settings WHERE key='token'");
  assert.equal(JSON.stringify(old).includes(token), false);
  await storage.exec("UPDATE settings SET value='0' WHERE key='refreshAt'");
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  const current = await storage.exec("SELECT value FROM settings WHERE key='token'");
  assert.notDeepEqual(current, old);
  assert.equal(JSON.stringify(current).includes('new-test-secret'), false);
  const result = await state();
  assert.equal(result.refreshError, null);
  assert.equal(result.rules[0].error, null);
  assert.equal(JSON.stringify(result).includes('new-test-secret'), false);
});

test('connect explains common token mistakes before calling Meta', async t => {
  const { post, calls } = await setup(t);
  const login = await post('/api/login', { key: bindings.ADMIN_KEY });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const connect = async value => (await post('/api/connect', { token: value }, { cookie })).json();
  assert.match((await connect('INSTAGRAM_ACCESS_TOKEN=IGabc')).error, /only the token/);
  assert.match((await connect('IGQVJabc')).error, /Basic Display/);
  assert.match((await connect('hello')).error, /start with IG/);
  assert.deepEqual(calls, []);
});

test('stale tabs cannot overwrite, delete or recreate a changed automation', async t => {
  const { post, state } = await setup(t, true);
  const [first] = (await state()).rules;
  const edit = { ...first, create: false, url: 'https://example.org/new' };
  assert.equal((await post('/api/rules', edit)).status, 200);
  for (const route of ['rules', 'status', 'remove']) {
    assert.equal((await post('/api/' + route, first)).status, 409);
  }
  const [current] = (await state()).rules;
  assert.equal((await post('/api/status', { ...current, url: first.url, enabled: false })).status, 200);
  const [paused] = (await state()).rules;
  assert.equal(paused.enabled, false);
  assert.equal(paused.url, edit.url);
  assert.equal((await post('/api/remove', paused)).status, 200);
  assert.equal((await post('/api/rules', paused)).status, 409);
  assert.ok(!(await state()).rules.some(rule => rule.media === first.media));
});

test('long literal searches and object property names work in the Worker database', async t => {
  const { get } = await setup(t, true);
  for (const query of ['constructor', '__proto__', 'my_long_caption_%'.repeat(10)]) {
    for (const route of ['activity', 'media']) {
      const response = await get('/api/' + route + '?q=' + encodeURIComponent(query));
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.deepEqual(result.activity || result.posts, []);
    }
  }
});

test('a complete reindex drops old and legacy unversioned posts only after the last page', async t => {
  const { get, connect, graph, storage, latest } = await setup(t);
  await connect();
  const first = await (await get('/api/media')).json();
  assert.equal(first.indexing, false);
  assert.equal(first.total, 2);
  const sql = await storage();
  await sql.exec("UPDATE media SET seen=NULL WHERE media='18007'");
  await sql.exec("UPDATE settings SET value=json_set(value,'$.indexedAt',0) WHERE key='mediaIndex'");
  graph['/v27.0/200/media'] = () => Response.json({ data: [{ ...latest, id: '18010' }] });
  const next = await (await get('/api/media?refresh=1')).json();
  assert.equal(next.indexing, false);
  assert.deepEqual(next.posts.map(row => row.media), ['18010']);
});

test('a scheduled rate limit protects delivery and serves saved posts without extending the pause', async t => {
  const { get, connect, graph, storage, state, calls, mf } = await setup(t);
  await connect();
  await get('/api/media');
  await (await storage()).exec("UPDATE settings SET value=json_set(value,'$.headAt',0) WHERE key='mediaIndex'");
  graph['/v27.0/200/media'] = () => Response.json({ error: { code: 4 } }, { status: 429 });
  await (await mf.getWorker()).scheduled({ cron: '* * * * *' });
  const { pausedUntil } = await state();
  assert.ok(pausedUntil > Date.now());
  const count = calls.length;
  const result = await (await get('/api/media?refresh=1')).json();
  assert.match(result.warning, /Showing saved posts/);
  assert.equal(result.posts.length, 2);
  assert.equal((await get('/api/stats?media=18001')).status, 502);
  assert.equal((await get('/api/thumbnail?media=18001')).status, 502);
  assert.equal((await state()).pausedUntil, pausedUntil);
  assert.equal(calls.length, count);
});

test('a token that cannot be decrypted gives recovery instructions and reconnect clears them', async t => {
  const { get, post, connect, storage, state } = await setup(t);
  await connect();
  await (await storage()).exec(`UPDATE settings SET value='"invalid"' WHERE key='token'`);
  assert.equal((await get('/api/media')).status, 502);
  assert.match((await state()).authError, /Restore the original Worker keys/);
  assert.equal((await post('/api/connect', { token })).status, 200);
  assert.equal((await state()).authError, null);
});
