export const DAY = 86_400_000;
export const validId = id => typeof id === 'string' && /^\d{1,30}$/.test(id);
// Only Instagram's own image hosts, which the dashboard's CSP allows.
export const pictureUrl = url => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && /(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(hostname) && url.length <= 2000 ? url : null;
  } catch { return null; }
};

export class ApiError extends Error {
  constructor(message, { retry = false, throttle = false, uncertain = false, code } = {}) {
    super(message);
    Object.assign(this, { retry, throttle, uncertain, code });
  }
}

export const errorText = error => error instanceof ApiError
  ? error.message
  : 'The dashboard ran into a problem. Refresh the page. If it keeps happening, check the Worker logs in Cloudflare.';

// Never log Graph response bodies, pagination URLs or exceptions containing a token.
async function request(url, options) {
  let response;
  let data;
  try {
    response = await fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(12_000) });
    data = await response.json();
  } catch {
    throw new ApiError('Instagram didn’t respond as expected. Try again later.', { uncertain: true });
  }
  if (!response.ok || data?.error) {
    const code = Number(data?.error?.code) || response.status;
    const throttle = response.status === 429 || [4, 17, 32, 613, 80002, 80006].includes(code);
    let message = 'Instagram rejected the request';
    if (throttle) message = 'Instagram has limited requests. Wait 15 minutes before trying again';
    else if (code === 190) message = 'Generate a new token in Meta, then click your username and choose Update token';
    else if ([10, 200].includes(code)) message = 'Check the Instagram permissions in your Meta app, then generate a new token';
    else if (code === 100) message = 'Check that the post is still available to this account and that Meta has granted access';
    throw new ApiError(`${message} (code ${code}).`, {
      code, throttle, retry: throttle || data?.error?.is_transient === true,
      uncertain: response.status >= 500 && !data?.error,
    });
  }
  return data;
}

// Instagram Login tokens (IG...) use graph.instagram.com. Facebook Login Page tokens (EAA...)
// use graph.facebook.com and send private replies through the linked Facebook Page.
export const tokenKind = token => /^EAA/.test(token) ? 'facebook' : 'instagram';

export function instagram(token, version, page = null) {
  const facebook = tokenKind(token) === 'facebook';
  const auth = { Authorization: `Bearer ${token}` };
  const base = `https://graph.${facebook ? 'facebook' : 'instagram'}.com/${version}/`;
  const get = (path, params) => request(base + path + '?' + new URLSearchParams(params), { headers: auth });
  const post = (path, body) => request(base + path, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  async function list(path, fields, after, limit = 50) {
    const result = await get(path, { fields, limit: String(limit), ...(after && { after }) });
    if (!Array.isArray(result?.data)) throw new ApiError('Instagram returned an invalid page.');
    const next = result.paging?.next ? result.paging?.cursors?.after : null;
    if (result.paging?.next && (!next || next === after)) throw new ApiError('Invalid Instagram pagination cursor.');
    return { rows: result.data, next };
  }

  return {
    async profile() {
      if (facebook) {
        // System-user tokens from Meta's Unified login list their Instagram accounts directly
        // and message through the Instagram account. Page tokens message through the Page.
        const assigned = await get('me/assigned_instagram_accounts', { fields: 'id' }).catch(error => {
          if (error.code === 100) return null;
          throw error;
        });
        if (assigned?.data?.length > 1 || assigned?.paging?.next) {
          throw new ApiError('This token has access to several Instagram accounts. In Meta, generate a token for just the account that will send DMs.');
        }
        if (assigned?.data?.length) {
          const id = assigned.data[0].id;
          const account = validId(id) && await get(id, { fields: 'id,username,profile_picture_url' });
          if (!account?.username) throw new ApiError('Meta returned an invalid Instagram account for this token.');
          return { id, scopedId: id, username: account.username, page: null, picture: pictureUrl(account.profile_picture_url) };
        }
        const result = await get('me', { fields: 'id,instagram_business_account{id,username,profile_picture_url}' });
        const account = result?.instagram_business_account;
        if (!validId(result?.id) || !validId(account?.id) || !account.username) {
          throw new ApiError('This token can’t see an Instagram account. In Generate access tokens, add your Instagram account, then generate a new token.');
        }
        return { id: account.id, scopedId: account.id, username: account.username, page: result.id,
          picture: pictureUrl(account.profile_picture_url) };
      }
      const result = await get('me', { fields: 'id,user_id,username,profile_picture_url' });
      const profile = result?.data?.[0] ?? result;
      if (!validId(profile?.user_id) || !profile.username) {
        throw new ApiError('This Instagram account isn’t a Business or Creator account. Switch it in Instagram → Settings → Account type, then generate a new token.');
      }
      return { id: profile.user_id, scopedId: profile.id, username: profile.username,
        picture: pictureUrl(profile.profile_picture_url) };
    },
    async media(id, after, limit) {
      const { rows, next } = await list(`${id}/media`,
        'id,caption,permalink,media_type,thumbnail_url,media_url,timestamp,like_count,comments_count', after, limit);
      return {
        posts: rows.filter(row => validId(row.id)).map(row => {
          const video = row.media_type === 'VIDEO';
          const reel = /\/reels?\//.test(row.permalink);
          const type = reel ? 'Reel' : video ? 'Video' : 'Post';
          const caption = row.caption?.trim() || '';
          return {
            media: row.id, type, date: row.timestamp, link: row.permalink, caption,
            title: caption.split('\n')[0].slice(0, 80) || `${type} ${row.id}`,
            thumbnail: row.thumbnail_url || (video || reel ? undefined : row.media_url),
            likes: Number.isFinite(row.like_count) ? row.like_count : undefined,
            comments: Number.isFinite(row.comments_count) ? row.comments_count : undefined,
          };
        }),
        next,
      };
    },
    // Likes and comments are basic fields. Views, saves and shares need the insights permission
    // (instagram_business_manage_insights, or instagram_manage_insights on a Page token).
    // Each metric is its own request so one unsupported metric doesn't hide the rest.
    async stats(media) {
      const row = await get(media, { fields: 'like_count,comments_count' });
      const metrics = await Promise.allSettled(['views', 'saved', 'shares'].map(metric => get(`${media}/insights`, { metric })));
      const blocked = metrics.find(result => result.reason?.throttle || result.reason?.code === 190);
      if (blocked) throw blocked.reason;
      const value = result => {
        const data = result.status === 'fulfilled' ? result.value?.data?.[0] : null;
        const number = data?.values?.[0]?.value ?? data?.total_value?.value;
        return Number.isFinite(number) ? number : null;
      };
      const [views, saves, shares] = metrics.map(value);
      return {
        likes: Number.isFinite(row?.like_count) ? row.like_count : null,
        comments: Number.isFinite(row?.comments_count) ? row.comments_count : null,
        views, saves, shares,
        insights: !metrics.every(result => [10, 200].includes(result.reason?.code)),
        // Why views are missing, when Instagram said so, to show next to the stats.
        viewsError: metrics[0].status === 'rejected' ? errorText(metrics[0].reason) : null,
      };
    },
    // Instagram's image links expire, so a broken thumbnail asks for a fresh one.
    async thumbnail(media) {
      const row = await get(media, { fields: 'media_type,thumbnail_url,media_url' });
      return row?.thumbnail_url || (row?.media_type === 'VIDEO' ? null : row?.media_url) || null;
    },
    comments: (media, after) => list(`${media}/comments`, 'id,text,timestamp,from,parent_id,hidden', after),
    async dm(account, comment, text) {
      const result = await post(`${page || account}/messages`, { recipient: { comment_id: comment }, message: { text } });
      if (!result?.message_id) throw new ApiError('No private message confirmation.', { uncertain: true });
    },
    async reply(comment, message) {
      const result = await post(`${comment}/replies`, { message });
      if (!result?.id) throw new ApiError('No public reply confirmation.', { uncertain: true });
    },
    async subscribe(id) {
      if (page) throw new ApiError('Webhook setup in the dashboard needs an Instagram or Unified login token. Scheduled checks still work.');
      const result = await post(`${id}/subscribed_apps?subscribed_fields=comments`, {});
      if (result?.success !== true) throw new ApiError('Instagram did not confirm the subscription.');
    },
    async refresh() {
      if (facebook) return token; // Only Instagram Login uses this refresh endpoint.
      const url = new URL('https://graph.instagram.com/refresh_access_token');
      url.search = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token });
      const result = await request(url, {});
      if (!result?.access_token) throw new ApiError('Token refresh failed. Reconnect your account.');
      return result.access_token;
    },
  };
}

export function* commentsFromWebhook(payload, owner) {
  for (const event of Array.isArray(payload) ? payload : [payload]) {
    if (event?.object !== 'instagram' || !Array.isArray(event.entry)) continue;
    for (const entry of event.entry) {
      if (entry?.id !== owner) continue;
      for (const change of Array.isArray(entry.changes) ? entry.changes : [entry]) {
        const value = change?.value;
        if (change?.field !== 'comments' || !validId(value?.media?.id)) continue;
        const time = Number(entry.time);
        yield { ...value, id: value.id ?? value.comment_id, media: value.media.id,
          at: value.timestamp ? Date.parse(value.timestamp) : time < 1e12 ? time * 1000 : time };
      }
    }
  }
}
