import { authenticated, issueSession, verify } from './security.js';
export { Workspace } from './workspace.js';

const json = (error, status) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
const workspace = env => env.WORKSPACE.getByName(env.DEMO === 'true' ? 'demo' : 'owner');

// Bound unauthenticated input even when the sender omits Content-Length.
async function limitedBody(request, limit) {
  if (Number(request.headers.get('content-length')) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new Blob(chunks).arrayBuffer();
}

async function webhook(request, env, params) {
  if (!env.META_APP_SECRET || !env.WEBHOOK_VERIFY_TOKEN || env.DEMO === 'true') return json('Disabled', 404);
  if (request.method === 'GET') {
    const challenge = params.get('hub.challenge');
    if (params.get('hub.mode') !== 'subscribe' || params.get('hub.verify_token') !== env.WEBHOOK_VERIFY_TOKEN ||
        !challenge || !/^\d+$/.test(challenge)) return json('Invalid verification', 403);
    return new Response(challenge, { headers: { 'Cache-Control': 'no-store' } });
  }
  const signature = request.headers.get('x-hub-signature-256');
  if (request.method !== 'POST' || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return json('Signature required', 403);
  const body = await limitedBody(request, 1024 * 1024);
  if (!body) return json('Webhook too large', 413);
  if (!await verify(env.META_APP_SECRET, body, signature.slice(7))) return json('Invalid signature', 403);
  return workspace(env).fetch('https://internal/webhook', { method: 'POST', body });
}

async function dashboard(request, env, url) {
  const post = request.method === 'POST';
  if (!post && request.method !== 'GET') return json('Method not allowed', 405);
  if (post && (request.headers.get('origin') !== url.origin ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/json')) return json('Invalid origin or content type', 403);

  if (env.DEMO !== 'true') {
    if (env.ADMIN_KEY?.length < 32 || !env.ADMIN_KEY || !/^[a-f0-9]{64}$/i.test(env.TOKEN_KEY)) {
      return json('Run npm run setup and deploy with the generated secrets.', 503);
    }
    if (post && ['/api/login', '/api/logout'].includes(url.pathname)) {
      let session = '';
      if (url.pathname === '/api/login') {
        const raw = await limitedBody(request, 4096);
        if (!raw) return json('Login request too large', 413);
        const body = await new Response(raw).json().catch(() => null);
        session = await issueSession(env.ADMIN_KEY, body?.key);
        if (!session) return json('That admin key didn’t work. Run npm run copy-admin in your original project folder and paste the copied key here.', 401);
      }
      return Response.json({ ok: true }, { headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': `__Host-session=${session}; Path=/; Max-Age=${session ? 604800 : 0}; Secure; HttpOnly; SameSite=Strict`,
      } });
    }
    if (!await authenticated(env.ADMIN_KEY, request.headers.get('cookie'))) return json('Sign in to continue.', 401);
  }
  return workspace(env).fetch(request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (env.DEMO === 'true') {
      if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return json('Demo is local only.', 403);
    } else if (url.protocol !== 'https:') {
      return json('Use HTTPS.', 403);
    }
    if (url.pathname === '/webhook') return webhook(request, env, url.searchParams);
    if (url.pathname.startsWith('/api/')) return dashboard(request, env, url);
    return json('Not found', 404);
  },

  async scheduled(_controller, env) {
    if (env.DEMO === 'true') return;
    const response = await workspace(env).fetch('https://internal/tick');
    if (!response.ok) throw new Error('Scheduled check failed.');
  },
};
