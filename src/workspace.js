import { DurableObject } from 'cloudflare:workers';
import { Store } from './store.js';
import { ApiError, DAY, commentsFromWebhook, errorText, instagram, tokenKind, validId } from './instagram.js';
import { seal, unseal } from './security.js';
import { demoPosts, validate } from './rules.js';
import { backoff, deliver, dueTime, poll } from './automation.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status = 400) => json({ error }, status);

export class Workspace extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.storage = ctx.storage;
    this.demo = env.DEMO === 'true';
    this.db = new Store(ctx.storage.sql, this.demo);
  }

  async api() {
    const token = await unseal(this.env.TOKEN_KEY, this.db.get('token'));
    return instagram(token, this.env.GRAPH_VERSION, this.db.get('owner')?.page);
  }

  async connect(token) {
    if (typeof token !== 'string' || !token.trim() || token.length > 4096) return fail('Paste the token from the Meta app dashboard.');
    token = token.trim().replace(/^["']|["']$/g, '');
    if (/\s/.test(token) || token.includes('=')) return fail('That looks like more than the token. Copy only the token itself, without labels or spaces.');
    if (/^IGQ/.test(token)) return fail('That is a retired Basic Display token. Generate a token under Instagram → API setup with Instagram Login.');
    if (!/^(IG|EAA)/.test(token)) return fail('That doesn’t look like an access token. Instagram tokens start with IG, Facebook Page tokens with EAA.');
    const api = instagram(token, this.env.GRAPH_VERSION);
    let owner;
    try { owner = await api.profile(); }
    catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 190) return fail('Meta says this token is invalid or expired. Click Generate token again and paste the new one.');
      if ([10, 200].includes(error.code)) return fail('The token is missing permissions. Regenerate it with the permissions listed in step 3.');
      return fail(error.message);
    }
    const encrypted = await seal(this.env.TOKEN_KEY, token);
    const previous = this.db.get('owner');
    if (previous && previous.id !== owner.id) return fail('Use a separate deployment for another Instagram account.');
    this.db.set('owner', owner);
    this.db.set('token', encrypted);
    this.db.set('refreshAt', tokenKind(token) === 'facebook' ? Number.MAX_SAFE_INTEGER : Date.now() + 2 * DAY);
    this.db.set('refreshError', null);
    this.db.set('authError', null);
    // A new token can carry new permissions, so stats cached under the old one are stale.
    this.stats?.clear();
    await this.wake();
    return json({ username: owner.username });
  }

  async tick(owner) {
    const db = this.db;
    if (this.demo) return;
    // Optional: connect from the INSTAGRAM_ACCESS_TOKEN Worker secret instead of pasting in the dashboard.
    // The secret is only read until the first successful connection; the stored token is used after that.
    if (!owner && this.env.INSTAGRAM_ACCESS_TOKEN && (db.get('envRetryAt') || 0) <= Date.now()) {
      const result = await this.connect(this.env.INSTAGRAM_ACCESS_TOKEN).catch(error => fail(errorText(error)));
      db.set('envConnectError', result.ok ? null : (await result.json()).error);
      if (!result.ok) db.set('envRetryAt', Date.now() + 3_600_000);
      owner = db.get('owner');
    }
    if (!owner) return;
    if ((db.get('cleanupAt') || 0) < Date.now()) {
      db.sql.exec("UPDATE jobs SET status='expired', due=NULL WHERE due IS NOT NULL AND expires<=?", Date.now());
      db.sql.exec('DELETE FROM jobs WHERE created < ? AND due IS NULL', Date.now() - 8 * DAY);
      db.set('cleanupAt', Date.now() + DAY);
    }
    await this.wake();
    if (db.get('authError') || db.get('pausedUntil') > Date.now()) return;
    let api = await this.api();
    if (db.get('refreshAt') <= Date.now()) {
      const before = db.get('token');
      try {
        const token = await api.refresh();
        const encrypted = await seal(this.env.TOKEN_KEY, token);
        if (db.get('token') !== before) return;
        db.set('token', encrypted);
        db.set('refreshAt', Date.now() + 30 * DAY);
        db.set('refreshError', null);
        api = instagram(token, this.env.GRAPH_VERSION, owner.page);
      } catch (error) {
        if (db.get('token') !== before) return;
        backoff(db, error);
        db.set('refreshAt', Date.now() + DAY);
        db.set('refreshError', errorText(error));
      }
    }
    await poll(db, api, owner);
    await this.wake();
  }

  async wake() {
    if (this.db.get('authError')) return;
    const alarm = await this.storage.getAlarm();
    const job = this.db.nextJob();
    if (!job) return;
    const due = Math.max(Date.now(), dueTime(this.db, job));
    if (alarm === null || alarm > due) await this.storage.setAlarm(due);
  }

  async alarm() {
    const owner = this.db.get('owner');
    if (!owner || this.demo) return;
    await deliver(this.db, await this.api(), owner);
    await this.wake();
  }

  async fetch(request) {
    const url = new URL(request.url);
    const db = this.db;
    const owner = db.get('owner');
    const route = request.method + ' ' + url.pathname;
    try {
      if (route === 'GET /tick') {
        await this.tick(owner);
        return json({ ok: true });
      }
      if (route === 'POST /webhook') {
        const payload = await request.json().catch(() => null);
        if (!payload) return fail('Invalid JSON');
        if (owner && !this.demo) {
          for (const comment of commentsFromWebhook(payload, owner.id)) {
            db.set('lastEvent', Date.now());
            db.enqueue(owner, comment);
          }
          await this.wake();
        }
        return json({ ok: true });
      }
      if (route === 'GET /api/state') {
        const dashboard = db.dashboard();
        // The demo shows a few sample matches so Activity isn't empty.
        if (this.demo && !dashboard.activity.length) {
          const now = Date.now();
          dashboard.activity = [
            { status: 'sent', ago: 6e5 }, { status: 'reply', ago: 54e5, dm: true },
            { status: 'sent', ago: 9e7 }, { status: 'failed', ago: 17e7, error: 'Instagram rate limit reached (code 4).' },
          ].map(({ status, ago, dm, error }, i) => ({
            title: demoPosts[i].title, media: demoPosts[i].media, comment: String(17900000001 + i),
            created: now - ago, status, error: error || null, dmAt: status === 'sent' || dm ? now - ago + 6e4 : null, due: null,
          }));
        }
        return json({
          demo: this.demo, username: this.demo ? 'demo.studio' : owner?.username,
          webhooks: !!(this.env.META_APP_SECRET && this.env.WEBHOOK_VERIFY_TOKEN),
          envConnectError: owner ? null : db.get('envConnectError'),
          ...dashboard,
        });
      }

      const body = request.method === 'POST' ? await request.json().catch(() => null) : null;
      if (route === 'POST /api/connect' && !this.demo) return await this.connect(body?.token);
      if (!this.demo && !owner) return fail('Connect Instagram first.');
      if (route === 'GET /api/media') {
        const after = url.searchParams.get('after');
        if (this.demo) {
          return json(after ? { posts: demoPosts.slice(6), next: null }
            : { posts: demoPosts.slice(0, 6), next: 'older' });
        }
        return json(await (await this.api()).media(owner.id, after));
      }
      if (route === 'GET /api/stats' && validId(url.searchParams.get('media'))) {
        const media = url.searchParams.get('media');
        if (this.demo) {
          const n = Number(media) - 18000;
          return json({ views: 48200 / n | 0, likes: 3120 / n | 0, comments: 412 / n | 0, saves: 880 / n | 0, shares: 236 / n | 0, insights: true });
        }
        // Cache for ten minutes so browsing automations stays well inside Instagram's rate limits.
        this.stats ??= new Map();
        const cached = this.stats.get(media);
        if (cached?.until > Date.now()) return json(cached.data);
        const data = await (await this.api()).stats(media);
        this.stats.set(media, { data, until: Date.now() + 600_000 });
        return json(data);
      }
      if (route === 'POST /api/subscribe' && !this.demo && this.env.META_APP_SECRET && this.env.WEBHOOK_VERIFY_TOKEN) {
        await (await this.api()).subscribe(owner.id);
        db.set('subscribed', true);
        return json({ ok: true });
      }
      if (route === 'POST /api/rules') {
        const error = validate(body);
        if (error) return fail(error);
        if (body.create && db.one('SELECT media FROM rules WHERE media=?', body.media)) {
          return fail('This post already has an automation. Edit it from the list.', 409);
        }
        db.saveRule(body);
        return json({ ok: true });
      }
      if (route === 'POST /api/remove' && validId(body?.media)) {
        db.cancel(body.media);
        db.sql.exec('DELETE FROM rules WHERE media=?', body.media);
        return json({ ok: true });
      }
      return fail('Not found', 404);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('Workspace request failed', route, error.name);
      return fail(errorText(error), error instanceof ApiError ? 502 : 500);
    }
  }
}
