import { globSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';

const origin = 'https://app.test';
const token = 'EAAtest-page-token';
const bindings = {
  ADMIN_KEY: 'a'.repeat(64), TOKEN_KEY: 'b'.repeat(64), GRAPH_VERSION: 'v27.0', INSTAGRAM_ACCESS_TOKEN: token,
};

for (const kind of ['page', 'system user']) test(`a ${kind} token from the Worker secret connects on the schedule and sends the DM`, async t => {
  const calls = [];
  const comments = [];
  const sources = globSync('src/*.js').filter(path => path !== 'src/index.js');
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: ['src/index.js', ...sources, 'public/match.js'].map(path => ({ type: 'ESModule', path })),
    compatibilityDate: '2026-11-01',
    durableObjects: { WORKSPACE: { className: 'Workspace', useSQLite: true } },
    bindings,
    async outboundService(request) {
      const url = new URL(request.url);
      assert.equal(url.host, 'graph.facebook.com');
      assert.equal(request.headers.get('authorization'), 'Bearer ' + token);
      const body = request.method === 'POST' ? await request.json() : null;
      calls.push({ path: url.pathname, body });
      switch (url.pathname) {
        case '/v27.0/me/assigned_instagram_accounts':
          return kind === 'page'
            ? Response.json({ error: { message: 'nonexisting field', code: 100 } }, { status: 400 })
            : Response.json({ data: [{ id: '200' }] });
        case '/v27.0/200': return Response.json({ id: '200', username: 'owner' });
        case '/v27.0/me':
          return Response.json({ id: '900', instagram_business_account: { id: '200', username: 'owner' } });
        case '/v27.0/200/messages': return Response.json({ message_id: 'abc' });
        case '/v27.0/18001/comments': return Response.json({ data: comments });
        case '/v27.0/900/messages': return Response.json({ message_id: 'abc' });
        case '/v27.0/300/replies': return Response.json({ id: '301' });
        default: throw new Error('Unexpected Graph request ' + url.pathname);
      }
    },
  }));
  t.after(() => mf.dispose());
  const worker = await mf.getWorker();
  await worker.scheduled({ cron: '* * * * *' });

  const login = await mf.dispatchFetch(origin + '/api/login', {
    method: 'POST', body: JSON.stringify({ key: bindings.ADMIN_KEY }),
    headers: { origin, 'Content-Type': 'application/json' },
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, data) => mf.dispatchFetch(origin + path, {
    method: 'POST', body: JSON.stringify(data), headers: { cookie, origin, 'Content-Type': 'application/json' },
  });
  const state = async () => (await mf.dispatchFetch(origin + '/api/state', { headers: { cookie } })).json();
  const connected = await state();
  assert.equal(connected.username, 'owner');
  assert.ok(!JSON.stringify(connected).includes(token));

  const rule = { media: '18001', title: 'Kit', type: 'Reel', url: 'https://example.com/kit', keyword: 'link', message: 'Here you go', reply: 'Check your DMs', enabled: true, create: true };
  assert.equal((await post('/api/rules', rule)).status, 200);
  comments.push({ id: '300', text: 'LINK', timestamp: new Date(Date.now() + 1000).toISOString(), from: { id: '555', username: 'fan' } });
  await worker.scheduled({ cron: '* * * * *' });
  for (let i = 0; i < 80 && (await state()).activity[0]?.status !== 'sent'; i++) await wait(50);
  assert.equal((await state()).activity[0]?.status, 'sent', JSON.stringify(calls));
  const dm = calls.find(call => call.path === `/v27.0/${kind === 'page' ? 900 : 200}/messages`);
  assert.deepEqual(dm.body.recipient, { comment_id: '300' });
});

test('account discovery refuses ambiguous access and preserves expired Page token errors', async t => {
  const { instagram } = await import('../src/instagram.js');
  const client = instagram(token, 'v27.0');
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: '200' }, { id: '201' }] }));
  await assert.rejects(client.profile(), /several Instagram accounts/);
  request.mock.mockImplementation(async url => Response.json({
    error: { code: url.includes('assigned_instagram_accounts') ? 100 : 190, message: 'Private provider details' },
  }, { status: 400 }));
  await assert.rejects(client.profile(), error => error.code === 190 && !error.message.includes('Private provider details'));
});
