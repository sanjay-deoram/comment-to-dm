import { DurableObject } from 'cloudflare:workers';
import { Store } from './store.js';
import { ApiError, DAY, commentsFromWebhook, errorText, instagram, tokenKind, validId } from './instagram.js';
import { seal, unseal } from './security.js';
import { validate } from './rules.js';
import { accountRequest, deliver, dueTime, poll } from './automation.js';

const INDEX_PAGE = 100;
const POSTS_PAGE = 20;
const WEEK = 7 * DAY;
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
    const sealed = this.db.get('token');
    let token;
    try { token = await unseal(this.env.TOKEN_KEY, sealed); }
    catch {
      const message = 'The saved Instagram token can’t be unlocked. Restore the original Worker keys and redeploy, or reconnect this account with a new token.';
      if (sealed === this.db.get('token')) this.db.set('tokenError', message);
      throw new ApiError(message);
    }
    if (this.db.get('tokenError')) this.db.set('tokenError', null);
    return { ...instagram(token, this.env.GRAPH_VERSION, this.db.get('owner')?.page), credential: sealed };
  }

  async connect(token) {
    if (typeof token !== 'string' || !token.trim() || token.length > 4096) return fail('Paste the token from the Meta app dashboard.');
    token = token.trim().replace(/^["']|["']$/g, '');
    if (/\s/.test(token) || token.includes('=')) return fail('That looks like more than the token. Copy only the token itself, without labels or spaces.');
    if (/^IGQ/.test(token)) return fail('That is a retired Basic Display token. Generate a token under Instagram → API setup with Instagram Login.');
    if (!/^(IG|EAA)/.test(token)) return fail('Access tokens start with IG or EAA. In Meta, choose Generate token next to your Instagram username and copy the result.');
    const api = instagram(token, this.env.GRAPH_VERSION);
    let owner;
    try { owner = await api.profile(); }
    catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 190) return fail('Meta says this token is invalid or expired. Click Generate token again and paste the new one.');
      if ([10, 200].includes(error.code)) return fail('In Meta, check the Instagram permissions for profile, comments and messaging. Generate a new token and approve access for your creator account.');
      return fail(error.message);
    }
    const encrypted = await seal(this.env.TOKEN_KEY, token);
    const previous = this.db.get('owner');
    if (previous && previous.id !== owner.id) return fail('Use a separate deployment for another Instagram account.');
    this.db.set('owner', { ...owner, pictureAt: Date.now() });
    this.db.set('token', encrypted);
    this.db.set('refreshAt', tokenKind(token) === 'facebook' ? Number.MAX_SAFE_INTEGER : Date.now() + 2 * DAY);
    this.db.set('refreshError', null);
    this.db.set('authError', null);
    this.db.set('tokenError', null);
    // A new token can carry new permissions, so stats cached under the old one are stale.
    this.stats?.clear();
    this.db.set('mediaIndex', { ...this.indexState(), headAt: 0, retryAt: 0 });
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
    let api;
    try { api = await this.api(); }
    catch (error) {
      if (db.get('tokenError')) return; // Already visible on the dashboard. Retry after the next tick.
      throw error;
    }
    if (db.get('refreshAt') <= Date.now()) {
      const before = db.get('token');
      try {
        const token = await accountRequest(db, api, client => client.refresh());
        const encrypted = await seal(this.env.TOKEN_KEY, token);
        if (db.get('token') !== before) return;
        db.set('token', encrypted);
        db.set('refreshAt', Date.now() + 30 * DAY);
        db.set('refreshError', null);
        api = await this.api();
      } catch (error) {
        if (db.get('token') !== before) return;
        db.set('refreshAt', Date.now() + DAY);
        db.set('refreshError', errorText(error));
      }
    }
    // Instagram's profile picture links expire, so fetch a fresh one twice a day.
    if ((owner.pictureAt || 0) < Date.now() - 12 * 3_600_000) {
      const profile = await accountRequest(db, api, client => client.profile()).catch(() => null);
      const current = db.get('owner');
      db.set('owner', profile?.id === current.id
        ? { ...current, picture: profile.picture, username: profile.username, pictureAt: Date.now() }
        : { ...current, pictureAt: Date.now() - 11 * 3_600_000 });
      owner = db.get('owner');
    }
    await poll(db, api, owner);
    await this.wake();
    // Keep the post index current: the newest page every ten minutes, and a few older pages
    // per minute until every post is indexed. Each full pass repeats weekly to drop deleted posts.
    if (db.get('pausedUntil') > Date.now() || db.get('authError')) return;
    if ((db.get('mediaIndex')?.headAt || 0) < Date.now() - 600_000) await this.syncNewest(api, owner).catch(() => {});
    await this.backfill(api, owner, 3);
  }

  indexState() {
    let index = this.db.get('mediaIndex');
    if (!index?.generation || (index.complete && index.indexedAt < Date.now() - WEEK)) {
      index = { ...index, generation: (index?.generation || 0) + 1, cursor: null, complete: false, retryAt: 0 };
      this.db.set('mediaIndex', index);
    }
    return index;
  }

  // The newest posts, so a just-published Reel shows up first. Errors reach the caller.
  async syncNewest(api, owner) {
    const { generation } = this.indexState();
    const page = await accountRequest(this.db, api, client => client.media(owner.id, null, 50));
    this.db.saveMedia(page.posts, generation);
    this.db.set('mediaIndex', { ...this.db.get('mediaIndex'), headAt: Date.now() });
  }

  // Walk older pages from the stored cursor. One walk runs at a time and the cron finishes
  // anything a request leaves undone, so a large account indexes in the background.
  backfill(api, owner, pages) {
    this.backfilling ??= (async () => {
      for (let i = 0; i < pages; i++) {
        const index = this.indexState();
        if (index.complete || index.retryAt > Date.now()) return;
        let page;
        try { page = await accountRequest(this.db, api, client => client.media(owner.id, index.cursor, INDEX_PAGE)); }
        catch (error) {
          // An expired cursor restarts the pass. Anything else waits a few minutes.
          this.db.set('mediaIndex', { ...this.db.get('mediaIndex'), retryAt: Date.now() + 300_000, error: errorText(error),
            ...(error.code === 100 && { cursor: null }) });
          return;
        }
        this.db.saveMedia(page.posts, index.generation);
        const done = !page.next;
        if (done) this.db.sql.exec('DELETE FROM media WHERE seen IS NULL OR seen < ?', index.generation);
        this.db.set('mediaIndex', { ...this.db.get('mediaIndex'), cursor: page.next, complete: done, error: null,
          ...(done && { indexedAt: Date.now() }) });
        if (done) return;
      }
    })().catch(error => console.error('Post index failed', error.name)).finally(() => this.backfilling = null);
    return this.backfilling;
  }

  async wake() {
    if (this.db.get('authError') || this.db.get('tokenError')) return;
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
        return json({
          demo: this.demo, username: this.demo ? 'demo.studio' : owner?.username,
          picture: this.demo ? null : owner?.picture || null,
          webhooks: !!(this.env.META_APP_SECRET && this.env.WEBHOOK_VERIFY_TOKEN),
          envConnectError: owner ? null : db.get('envConnectError'),
          ...dashboard,
        });
      }

      const body = request.method === 'POST' ? await request.json().catch(() => null) : null;
      if (route === 'POST /api/connect' && !this.demo) return await this.connect(body?.token);
      if (!this.demo && !owner) return fail('Connect Instagram first.');
      if (route === 'GET /api/media') {
        let warning;
        const query = (url.searchParams.get('q') || '').trim().slice(0, 200);
        const page = Math.min(Math.max(1, Number.parseInt(url.searchParams.get('page'), 10) || 1), 10_000);
        if (!this.demo) {
          const api = await this.api();
          const index = this.indexState();
          // Opening the picker checks for new posts at most once a minute. Refresh always checks.
          const fresh = !url.searchParams.has('refresh') && (index.headAt || 0) > Date.now() - 60_000;
          if ((page === 1 || url.searchParams.has('refresh')) && !fresh) {
            try { await this.syncNewest(api, owner); }
            catch (error) {
              if (!db.one('SELECT 1 AS n FROM media LIMIT 1')) throw error;
              warning = 'Showing saved posts. ' + errorText(error);
            }
          }
          // A page past the indexed posts waits for older ones from Instagram, a few pages at most.
          // Otherwise don't wait: older pages fill in while the person browses the newest ones.
          for (let i = 0; !query && i < 3 && page * POSTS_PAGE > db.one('SELECT COUNT(*) AS n FROM media').n; i++) {
            const before = this.db.get('mediaIndex');
            if (before?.complete || before?.retryAt > Date.now()) break;
            await this.backfill(api, owner, 1);
          }
          this.backfill(api, owner, 5);
        }
        const index = db.get('mediaIndex');
        return json({
          ...db.posts({ query, page, limit: POSTS_PAGE }),
          warning: warning || (!index.complete && index.error && index.retryAt > Date.now() ? 'Some older posts are missing. ' + index.error : undefined),
          indexing: !index.complete, indexed: db.one('SELECT COUNT(*) AS n FROM media').n,
        });
      }
      if (route === 'GET /api/activity') {
        const query = (url.searchParams.get('q') || '').trim().slice(0, 200);
        return json(db.activity({ query }));
      }
      if (route === 'GET /api/thumbnail' && validId(url.searchParams.get('media'))) {
        const media = url.searchParams.get('media');
        if (this.demo) return json({ thumbnail: null });
        this.thumbs ??= new Map();
        if ((this.thumbs.get(media) || 0) > Date.now() - 600_000) {
          return json({ thumbnail: db.one('SELECT thumbnail FROM media WHERE media=?', media)?.thumbnail ?? null });
        }
        this.thumbs.set(media, Date.now());
        const thumbnail = await accountRequest(db, await this.api(), client => client.thumbnail(media));
        db.sql.exec('UPDATE media SET thumbnail=? WHERE media=?', thumbnail, media);
        return json({ thumbnail });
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
        const data = await accountRequest(db, await this.api(), client => client.stats(media));
        this.stats.set(media, { data, until: Date.now() + 600_000 });
        // Keep the index's counts current for cards that show them without views.
        db.sql.exec('UPDATE media SET likes=coalesce(?, likes), comments=coalesce(?, comments) WHERE media=?',
          data.likes, data.comments, media);
        return json(data);
      }
      if (route === 'POST /api/subscribe' && !this.demo && this.env.META_APP_SECRET && this.env.WEBHOOK_VERIFY_TOKEN) {
        await accountRequest(db, await this.api(), client => client.subscribe(owner.id));
        db.set('subscribed', true);
        return json({ ok: true });
      }
      if (['POST /api/rules', 'POST /api/status', 'POST /api/remove'].includes(route)) {
        if (!validId(body?.media)) return fail('Choose a post or enter its numeric Instagram media ID.');
        const current = db.one('SELECT * FROM rules WHERE media=?', body.media);
        if (route === 'POST /api/rules') {
          const error = validate(body);
          if (error) return fail(error);
        }
        if (route === 'POST /api/rules' && body.create === true) {
          if (current) return fail('This post already has an automation. Edit it from the list.', 409);
        } else if (!current || current.revision !== body.revision) {
          return fail('This automation changed or was deleted. Refresh the page before making more changes.', 409);
        }
        if (route === 'POST /api/remove') {
          db.cancel(body.media);
          db.sql.exec('DELETE FROM rules WHERE media=?', body.media);
        } else if (route === 'POST /api/status') {
          if (typeof body.enabled !== 'boolean') return fail('Choose an automation status.');
          db.saveRule({ ...current, enabled: body.enabled });
        } else db.saveRule(body);
        return json({ ok: true });
      }
      return fail('Not found', 404);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('Workspace request failed', route, error.name);
      return fail(errorText(error), error instanceof ApiError ? 502 : 500);
    }
  }
}
