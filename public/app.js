import { icons } from './icons.js';
import { matches, privateMessage } from './match.js';

const $ = selector => document.querySelector(selector);
// “Dec 16, 6:35 PM”, with the year only when it isn't this year.
const time = value => {
  if (!value) return 'Never';
  const date = new Date(value);
  return date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  });
};
// The loader: three marks that each variant animates. Hidden for the first 300ms.
function loader(mini = false) {
  const node = el('span', '');
  node.className = mini ? 'loader mini' : 'loader';
  node.setAttribute('aria-hidden', 'true');
  node.append(el('i', ''), el('i', ''), el('i', ''));
  return node;
}
// “Dec 5”, with the year only when it isn't this year.
function day(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  });
}
const count = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
let state, selected, timer;

icons(document);
const ruleSearch = $('#ruleSearch');

function notice(text) {
  const toast = $('#toast');
  clearTimeout(timer);
  toast.textContent = text;
  toast.hidden = false;
  timer = setTimeout(() => toast.hidden = true, 3200);
}

async function api(path, data) {
  const options = data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  };
  let response;
  try {
    response = await fetch('/api/' + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new Error(data === undefined
      ? 'Couldn’t reach your dashboard. Check your internet connection and refresh the page.'
      : 'Couldn’t confirm the change. Check your connection and refresh the page before trying again.');
  }
  if (response.status === 401 && path !== 'login') {
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    if (!$('#workspace').hidden) $('#login .error').textContent = 'Your session ended. Sign in again with your admin key.';
    $('#workspace').hidden = true;
    $('#login').hidden = false;
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'The dashboard didn’t respond as expected. Refresh the page before trying again.');
  return result;
}

async function submit(button, action, errorNode) {
  button.disabled = true;
  if (errorNode) errorNode.textContent = '';
  try { await action(); }
  catch (error) {
    if (!$('#login').hidden && button !== $('#login button')) return;
    if (errorNode && !errorNode.closest('dialog:not([open])')) {
      errorNode.textContent = error.message;
      errorNode.scrollIntoView({ block: 'nearest' });
    } else warning(error.message);
  } finally { button.disabled = false; }
}

function warning(message) {
  const node = $('#warning');
  node.textContent = message;
  node.hidden = false;
  node.scrollIntoView({ block: 'nearest' });
}

// A confirmed change is still saved if the follow-up request fails.
async function refreshAfter(message) {
  try {
    await load();
    notice(message);
    return true;
  } catch {
    if ($('#login').hidden) warning(message + '. Couldn’t refresh your dashboard. Reload the page to see the change.');
    return false;
  }
}

function paintAvatars() {
  for (const avatar of document.querySelectorAll('.avatar')) {
    avatar.textContent = photo ? '' : (state.username || '').charAt(0).toUpperCase();
    avatar.classList.toggle('photo', !!photo);
    if (photo) avatar.style.setProperty('--photo', `url("${photo}")`);
    else avatar.style.removeProperty('--photo');
  }
}

function renderChat(rule) {
  for (const name of document.querySelectorAll('.chat-name')) name.textContent = state.username;
  paintAvatars();

  // Preserve the exact outgoing text, including line breaks and any extra links.
  const bubble = $('.dm');
  const message = privateMessage(rule);
  bubble.replaceChildren();
  let start = 0;
  for (const match of message.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const url = match.index === message.length - rule.url.length ? rule.url : match[0].replace(/[.,!?:;)]+$/, '');
    if (!URL.canParse(url)) continue;
    const link = el('a', url);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    bubble.append(message.slice(start, match.index), link);
    start = match.index + url.length;
  }
  bubble.append(message.slice(start));
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const replay = new Set();

function stopReplay() {
  for (const animation of replay) animation.cancel();
  replay.clear();
}

reducedMotion.addEventListener('change', stopReplay);

function replayChat() {
  const style = getComputedStyle(document.documentElement);
  const ms = token => parseFloat(style.getPropertyValue('--dur-' + token));
  const ease = style.getPropertyValue('--ease-out').trim();
  const enter = ms('slow');
  const beat = ms('base');
  const replyAt = enter + 2 * beat;

  function play(node, frames, duration, delay = 0, easing = ease) {
    const animation = node.animate(frames, { duration, delay, easing, fill: 'backwards' });
    replay.add(animation);
    animation.onfinish = () => replay.delete(animation);
  }

  // Measure after scrolling so the quote travels from the input on either layout.
  const input = $('#comment').getBoundingClientRect();
  const quote = $('.thread blockquote');
  const target = quote.getBoundingClientRect();
  const dx = input.left + 14 - target.left;
  const dy = input.top + input.height / 2 - target.top - target.height / 2;
  play(quote, [
    { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.96)` },
    { opacity: 1, transform: 'none' },
  ], enter);
  const fade = [{ opacity: 0 }, { opacity: 1 }];
  play($('.context'), fade, beat);
  play($('.incoming .avatar'), fade, beat, enter);
  play($('.typing'), [
    { opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { opacity: 0 },
  ], 2 * beat, enter, 'linear');
  $('.typing').querySelectorAll('span').forEach((dot, index) => {
    play(dot, [{ transform: 'none' }, { transform: 'translateY(-4px)' }, { transform: 'none' }],
      enter, enter + index * (beat / 4), 'ease-in-out');
  });
  play($('.dm'), [
    { opacity: 0, transform: 'translateY(8px) scale(.95)' },
    { opacity: 1, transform: 'none' },
  ], enter, replyAt);
  if (!$('#public').hidden) {
    play($('#public'), fade, beat, replyAt + ms('fast'));
    play($('.comment.reply'), [
      { opacity: 0, transform: 'translateY(6px)' },
      { opacity: 1, transform: 'none' },
    ], enter, replyAt + ms('fast') + beat);
  }
}

function preview() {
  stopReplay();
  const rule = currentRule();
  if (!rule) return;
  const match = rule.enabled && matches(rule.keyword, $('#comment').value);
  $('#result').textContent = match ? 'Matched' : rule.enabled ? 'No match' : 'Paused';
  $('#result').classList.toggle('match', match);
  $('#messages').hidden = !match;
  $('#no-match').hidden = match;
  $('#no-match button').hidden = !rule.enabled;
  $('#no-match h3').textContent = rule.enabled ? 'No reply triggered' : 'Automation paused';
  $('#no-match p').textContent = rule.enabled
    ? `Use “${rule.keyword}” on its own to preview the reply.`
    : 'Turn on this automation to test a comment.';
  $('#public').hidden = !match || !rule.reply;
  if (match) {
    const now = new Date();
    $('.thread time').dateTime = now.toISOString();
    $('.thread time').textContent = now.toLocaleTimeString(undefined, { timeStyle: 'short' });
    $('.thread blockquote').textContent = $('.comment-text').textContent = $('#comment').value;
  }
}

const stats = new Map();
let insights = true;
// Every post the server has sent, by media ID: library pages, automations and Activity rows.
const posts = new Map();
function remember(list = []) {
  for (const post of list) posts.set(post.media, { ...posts.get(post.media), ...post });
}

// One request per post, shared by the automation view and the post cards.
function fetchStats(media) {
  if (!stats.has(media)) {
    const pending = api('stats?media=' + encodeURIComponent(media)).then(data => {
      if (!data.insights) insights = false;
      return data;
    }, error => {
      if (stats.get(media) === pending) stats.delete(media);
      return { error: error.message };
    });
    stats.set(media, pending);
    setTimeout(() => {
      if (stats.get(media) === pending) stats.delete(media);
    }, 600_000);
  }
  return stats.get(media);
}

async function loadStats(media) {
  const cells = document.querySelectorAll('[data-metric]');
  const note = $('#metricsNote');
  const show = data => {
    for (const cell of cells) {
      const value = data?.[cell.dataset.metric];
      cell.className = '';
      cell.textContent = Number.isFinite(value) ? count.format(value) : '—';
      cell.title = Number.isFinite(value) ? value.toLocaleString() : 'Not available';
    }
  };
  if (!stats.has(media)) {
    for (const cell of cells) {
      cell.className = 'loading';
      cell.replaceChildren(loader(true));
      cell.title = '';
    }
    note.hidden = true;
  }
  const data = await fetchStats(media);
  if (media !== selected) return;
  show(data);
  note.textContent = data.error ? 'Couldn’t load post stats. ' + data.error
    : !data.insights ? 'To see views, saves and shares, generate a new token with the insights permission and paste it in Account.'
    : data.viewsError ? 'Instagram didn’t return views for this post. ' + data.viewsError : '';
  note.hidden = !note.textContent;
}

function currentRule() {
  return state.rules.find(r => r.media === selected);
}

function select(rule, reset = false) {
  selected = rule.media;
  for (const row of document.querySelectorAll('#list .select')) {
    row.setAttribute('aria-pressed', row.dataset.media === selected);
  }
  $('#ruleTitle').textContent = $('.crumb span').textContent = rule.title;
  const type = posts.get(rule.media)?.type || (state.demo ? 'Reel' : '');
  $('.byline span').textContent = ['Instagram', type].filter(Boolean).join(' ') + ' · @' + state.username;
  $('.edit').setAttribute('aria-label', 'Edit ' + rule.title);
  $('.switch').setAttribute('aria-checked', rule.enabled);
  $('.switch').setAttribute('aria-label', 'Activate ' + rule.title);
  $('#status').textContent = rule.enabled ? 'Active' : 'Paused';
  $('#keyword').textContent = rule.keyword;
  $('#resource').href = rule.url;
  $('#resource').textContent = rule.url.replace(/^https:\/\//, '') + ' ↗';
  $('#stats').hidden = state.demo;
  $('#stats').textContent = rule.sent.toLocaleString() + (rule.sent === 1 ? ' DM sent · ' : ' DMs sent · ') + (rule.checked ? 'Checked ' + time(rule.checked) : 'First check pending');
  $('#ruleError').textContent = rule.error || '';
  if (reset) $('#comment').value = rule.keyword;
  renderChat(rule);
  loadStats(rule.media);
  $('.response').textContent = rule.reply;
  preview();
}

function filterRules() {
  const query = ruleSearch.value.trim().toLowerCase();
  let found = false;
  for (const row of $('#list').children) {
    row.hidden = !row.getAttribute('aria-label').toLowerCase().includes(query);
    if (!row.hidden) found = true;
  }
  $('#no-results').hidden = found || !query;
}

function renderRules() {
  const { rules, demo, username } = state;
  const count = rules.filter(rule => rule.enabled).length;
  $('#active').textContent = rules.length;
  $('#active').hidden = !rules.length;
  $('#add').hidden = !username;
  $('.directory .search-field').hidden = !rules.length;
  $('#detail').hidden = !rules.length;
  if (!rules.length) $('#workspace').classList.remove('browsing');
  $('#onboard').hidden = demo || !!username;
  $('#quickConnect .error').textContent = state.envConnectError ? 'INSTAGRAM_ACCESS_TOKEN secret: ' + state.envConnectError : '';
  $('#empty').hidden = !!rules.length || !$('#onboard').hidden;
  $('#empty h2').textContent = username ? 'Create your first automation' : 'Connect Instagram';
  $('#empty p').textContent = username ? 'Choose a post, set a keyword and add the resource to send.' :
    'Use your own Instagram professional account to start automating replies.';
  $('#empty button').textContent = username ? 'New automation' : 'Connect Instagram';
  $('#empty button').onclick = () => username ? browsePosts() : settings();
  $('[data-view=library]').hidden = !username;
  $('#hint span').textContent = demo ? 'Local demo · No messages sent' : 'Preview only · No messages sent';
  $('#footnote').textContent = !demo && count ? `Checks one post per minute in rotation. ${state.subscribed ? 'Comment webhooks are also enabled.' : ''}` : '';
  $('#list').replaceChildren();
  for (const rule of rules) {
    const item = $('#row').content.firstElementChild.cloneNode(true);
    item.dataset.media = rule.media;
    const status = rule.error ? 'error' : rule.enabled ? 'active' : 'paused';
    item.querySelector('.state-icon').dataset.icon = status;
    icons(item);
    item.querySelector('strong').textContent = rule.title;
    item.querySelector('small').textContent =
      (rule.error ? 'Error · ' : rule.enabled ? '' : 'Paused · ') + rule.keyword;
    item.title = rule.title + ' · ' + status;
    item.setAttribute('aria-label', item.title + ' · ' + rule.keyword);
    item.onclick = () => {
      select(rule, true);
      showView('rules');
    };
    $('#list').append(item);
  }
  filterRules();
  if (rules.length) {
    const rule = currentRule() || rules[0];
    select(rule, rule.media !== selected);
  }
}

ruleSearch.oninput = filterRules;
$('.edit').onclick = () => edit(currentRule(), posts.get(selected));
$('.switch').onclick = () => submit($('.switch'), async () => {
  const rule = currentRule();
  await api('status', { media: rule.media, revision: rule.revision, enabled: !rule.enabled });
  await refreshAfter(rule.enabled ? 'Automation paused' : 'Automation activated');
});

const activitySearch = $('#activitySearch');
const historyList = $('#history');
const activityPage = { seq: 0 };

function activityRow(job) {
  const rule = state.rules.find(r => r.media === job.media);
  const row = el(rule ? 'button' : 'article', '');
  row.className = 'activity-row';
  const cover = el('span', '');
  cover.setAttribute('aria-hidden', 'true');
  const post = posts.get(job.media);
  renderCover(cover, post || { media: job.media, type: 'Reel' });
  const details = el('div', '');
  const when = el('small', time(job.created));
  when.append(el('span', ' · Comment ' + job.comment));
  const metrics = el('span', '');
  const step = job.status === 'reply' ? 'pending' : job.status;
  const label = job.status === 'sent' ? 'Sent' : (job.dmAt ? 'DM sent · Reply ' : 'DM ') + step;
  const status = el('span', ' · ' + label);
  status.className = 'status-inline';
  when.append(status);
  details.append(el('strong', job.title), when, metrics);
  renderCardMetrics(metrics, post || { media: job.media });
  if (job.error) details.append(el('p', job.error));
  row.append(cover, details, el('span', label));
  if (rule) {
    row.setAttribute('aria-label', `${job.title}, ${label}. Open automation`);
    const chevron = el('i', '');
    chevron.dataset.icon = 'right';
    row.append(chevron);
    icons(row);
    row.onclick = () => {
      select(rule, rule.media !== selected);
      showView('rules');
    };
  }
  return row;
}

// Only the latest 20 rows, newest first. Without a search they come with the state.
function showActivity(rows) {
  const query = activitySearch.value.trim();
  historyList.replaceChildren(...rows.map(activityRow));
  historyList.hidden = !historyList.childElementCount && !!query;
  if (!historyList.childElementCount && !query) {
    const empty = el('div', '');
    empty.className = 'empty-history';
    const icon = el('i', '');
    icon.dataset.icon = 'pulse';
    empty.append(icon, el('h2', 'No matches yet'),
      el('p', 'When a comment matches a keyword, you’ll see its delivery status here.'));
    icons(empty);
    historyList.append(empty);
  }
  const status = $('#activityStatus');
  status.className = '';
  status.textContent = query && !historyList.childElementCount ? `No activity matches “${query}”.` : '';
}

function renderActivity() {
  const { queued, matches } = state;
  $('#queue').textContent = `${queued} queued · ${matches} ${matches === 1 ? 'match' : 'matches'} in the past eight days`;
  activitySearch.closest('.library-tools').hidden = !matches;
  if (activitySearch.value.trim()) return loadActivity();
  activityPage.seq++;
  showActivity(state.activity);
}

async function loadActivity() {
  const seq = ++activityPage.seq;
  const params = new URLSearchParams();
  const query = activitySearch.value.trim();
  if (query) params.set('q', query);
  historyList.ariaBusy = 'true';
  try {
    const page = await api('activity?' + params);
    if (seq !== activityPage.seq) return;
    remember(page.posts);
    showActivity(page.activity);
  } catch (error) {
    if (seq !== activityPage.seq) return;
    $('#activityStatus').className = 'error';
    $('#activityStatus').textContent = error.message;
  } finally {
    if (seq === activityPage.seq) historyList.ariaBusy = 'false';
  }
}

let searchTimer;
activitySearch.oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => activitySearch.value.trim() ? loadActivity() : renderActivity(), 200);
};

// The account's Instagram profile picture, once it has loaded. Until then, or if its link
// has expired, the account button keeps the Instagram icon and avatars keep the initial.
let photo = null;
function showPhoto(url) {
  const account = $('#account');
  const img = account.querySelector('.account-photo');
  if (!url) {
    photo = null;
    img.hidden = true;
    img.removeAttribute('src');
    account.classList.remove('has-photo');
    paintAvatars();
    return;
  }
  if (url === photo) return;
  const probe = new Image();
  probe.referrerPolicy = 'no-referrer';
  probe.onload = () => {
    if (state.picture !== url) return;
    photo = url;
    img.src = url;
    img.hidden = false;
    account.classList.add('has-photo');
    paintAvatars();
  };
  probe.src = url;
}

async function load() {
  state = await api('state');
  remember(state.posts);
  showPhoto(state.picture);
  $('#workspace').hidden = false;
  $('#login').hidden = true;
  $('#account span').textContent = $('#account').dataset.tip = state.username ? '@' + state.username : 'Account';
  $('#account').setAttribute('aria-label', 'Account settings ' + $('#account span').textContent);
  const warnings = [
    state.authError || (state.refreshError && 'Token refresh failed. ' + state.refreshError),
    state.pausedUntil > Date.now() && 'Instagram rate limit reached. Retrying after ' + time(state.pausedUntil),
  ].filter(Boolean);
  $('#warning').hidden = !warnings.length;
  $('#warning').textContent = warnings.join(' ');
  renderRules();
  renderActivity();
  if (!history.state) history.replaceState({ view: 'rules', list: false, selected }, '');
  for (const card of grid.querySelectorAll('.post-card')) cardAction(card);
}

function showView(view, browsing = false, record = true) {
  stopReplay();
  const list = browsing && !!state.rules.length;
  for (const button of document.querySelectorAll('nav button')) {
    const current = button.dataset.view === view;
    $('#' + button.dataset.view).hidden = !current;
    button.setAttribute('aria-pressed', current);
  }
  $('#workspace').classList.toggle('browsing', list);
  if (record) {
    const page = { view, list, selected };
    const prev = history.state;
    if (prev?.view !== view || prev.list !== list || prev.selected !== selected) {
      history.pushState(page, '');
    }
  }
  window.scrollTo(0, 0);
}

function browseRules() {
  showView('rules', true);
  submit($('#refresh'), load);
}

// Desktop sidebar. The choice is remembered. Keyboard activation toggles it without animation.
const sidebarToggle = $('#sidebarToggle');
function setSidebar(open, animate = true) {
  const workspace = $('#workspace');
  workspace.classList.toggle('instant', !animate);
  workspace.classList.toggle('collapsed', !open);
  sidebarToggle.setAttribute('aria-expanded', open);
  sidebarToggle.ariaLabel = sidebarToggle.dataset.tip = open ? 'Hide sidebar' : 'Show sidebar';
  hideTip();
  try { localStorage.setItem('sidebar', open ? 'open' : 'closed'); } catch {}
  if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => workspace.classList.remove('instant')));
}
// Rail tooltips, in one fixed element so the sidebar's overflow can't clip them.
// The first one waits 300ms. Moving to a neighbour within 500ms shows it at once.
const tip = $('#tip');
let tipTimer, tipShownAt = 0;
function hideTip() {
  clearTimeout(tipTimer);
  if (!tip.hidden) tipShownAt = Date.now();
  tip.hidden = true;
}
function showTip(target) {
  const inRail = $('#workspace').classList.contains('collapsed') || target === sidebarToggle;
  if (!inRail || !matchMedia(desktop).matches) return;
  clearTimeout(tipTimer);
  const warm = !tip.hidden || Date.now() - tipShownAt < 500;
  tipTimer = setTimeout(() => {
    tip.replaceChildren(target.dataset.tip);
    const box = target.getBoundingClientRect();
    const below = target.dataset.tipSide === 'below';
    tip.classList.toggle('below', below);
    tip.style.left = (below ? box.left : box.right + 10) + 'px';
    tip.style.top = (below ? box.bottom + 8 : box.top + box.height / 2) + 'px';
    tip.classList.toggle('instant', warm);
    tip.hidden = false;
  }, warm ? 0 : 300);
}
for (const target of document.querySelectorAll('#workspace [data-tip]')) {
  target.addEventListener('pointerenter', event => event.pointerType === 'mouse' && showTip(target));
  target.addEventListener('pointerleave', hideTip);
  target.addEventListener('focus', () => target.matches(':focus-visible') && showTip(target));
  target.addEventListener('blur', hideTip);
  target.addEventListener('click', hideTip);
}

const desktop = '(width > 760px) and ((height > 500px) or (width > 960px) or (not (pointer: coarse)))';
let sidebarOpen = true;
try { sidebarOpen = localStorage.getItem('sidebar') !== 'closed'; } catch {}
setSidebar(sidebarOpen, false);
matchMedia(desktop).addEventListener('change', () => setSidebar(sidebarToggle.ariaExpanded === 'true', false));
sidebarToggle.onclick = event => setSidebar(sidebarToggle.ariaExpanded !== 'true', event.detail > 0);

for (const tab of document.querySelectorAll('nav button')) {
  tab.onclick = () => {
    if (tab.dataset.view === 'library') return browsePosts();
    if (tab.dataset.view === 'rules') return browseRules();
    showView('activity');
    submit($('#refresh'), load);
  };
}
$('#allRules').onclick = $('#back').onclick = browseRules;
function restoreView(page) {
  if ($('#workspace').hidden) return;
  const { view = 'rules', list, selected: id } = page || {};
  if (view === 'library' && state.username) {
    showView('library', false, false);
    if (!grid.querySelector('.post-card')) loadPosts();
    return;
  }
  const rule = state.rules.find(r => r.media === id);
  if (rule) select(rule, rule.media !== selected);
  showView(view === 'activity' ? view : 'rules', list, false);
}
window.addEventListener('popstate', event => restoreView(event.state));
function runTest(animate) {
  preview();
  $('#comment').blur();
  const sideBySide = matchMedia('(min-width: 1100px)').matches;
  const chat = $('.conversation');
  const center = !sideBySide && !$('#messages').hidden && chat.offsetHeight < innerHeight - 96;
  chat.scrollIntoView({ block: center ? 'center' : 'nearest' });
  if (animate && !reducedMotion.matches && !$('#messages').hidden) {
    replayChat();
  } else if (sideBySide) {
    notice($('#messages').hidden ? $('#no-match h3').textContent : 'Keyword matched · Nothing was sent');
  }
}
$('.sample button').onclick = event => {
  if (!event.detail) return;
  event.preventDefault();
  runTest(true);
};
$('.sample').onsubmit = event => {
  event.preventDefault();
  runTest(false);
};
$('#comment').oninput = preview;
$('#no-match button').onclick = () => {
  const rule = currentRule();
  $('#comment').value = rule.keyword;
  $('#comment').focus({ preventScroll: true });
  preview();
};
$('#refresh').onclick = () => submit($('#refresh'), load);
$('#add').onclick = browsePosts;
for (const close of document.querySelectorAll('.close')) close.onclick = () => close.closest('dialog').close();

const search = $('#postSearch');
const grid = $('#postGrid');
const libraryStatus = $('#libraryStatus');
const pager = $('#postsPager');
const library = { target: null, page: 1, pages: 1, total: 0, loading: false, seq: 0, indexing: false, indexed: 0 };
let indexTimer;

function renderCover(element, post) {
  element.className = 'cover';
  element.dataset.media = post.media;
  element.replaceChildren();
  const glyph = el('i', '');
  glyph.dataset.icon = post.type === 'Post' ? 'photo' : 'reel';
  element.append(glyph);
  // Type and date chips, for layouts that show them on the thumbnail.
  const chip = el('span', '');
  chip.className = 'cover-type';
  chip.dataset.icon = post.type === 'Post' ? 'photo' : 'reel';
  const date = el('span', day(post.date));
  date.className = 'cover-date';
  element.append(chip, date);
  icons(element);
  if (!post.thumbnail) return;
  const img = new Image();
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => {
    const failed = post.thumbnail;
    img.remove();
    freshThumbnail(post).then(thumbnail => {
      if (thumbnail && thumbnail !== failed && element.isConnected && element.dataset.media === post.media) {
        renderCover(element, { ...post, thumbnail });
      }
    });
  };
  img.src = post.thumbnail;
  element.append(img);
}

// Instagram's image links expire. Ask for a fresh one once per post.
const thumbnails = new Map();
function freshThumbnail(post) {
  if (!post.media || state.demo) return Promise.resolve(null);
  if (!thumbnails.has(post.media)) {
    thumbnails.set(post.media, api('thumbnail?media=' + encodeURIComponent(post.media)).then(({ thumbnail }) => {
      if (thumbnail && posts.has(post.media)) posts.get(post.media).thumbnail = thumbnail;
      return thumbnail;
    }, () => null));
  }
  return thumbnails.get(post.media);
}

function describe(post) {
  const date = new Date(post.date);
  return Number.isFinite(date.getTime())
    ? post.type + ' · ' + date.toLocaleDateString(undefined, { dateStyle: 'medium' })
    : post.type + ' · ' + post.media;
}

const cardMetrics = [['views', 'play', 'views'], ['likes', 'heart', 'likes'], ['comments', 'comment', 'comments']];

function fillCardMetrics(node, data) {
  node.className = 'post-metrics';
  node.replaceChildren();
  const spoken = [];
  // Always show all three. A metric Instagram doesn't return reads “—”.
  for (const [key, icon, label] of cardMetrics) {
    const value = data[key];
    const known = Number.isFinite(value);
    const item = el('span', known ? count.format(value) : '—');
    const glyph = el('i', '');
    glyph.dataset.icon = icon;
    item.prepend(glyph);
    item.title = known ? value.toLocaleString() + ' ' + label
      : key === 'views' ? 'Views need the insights permission' : 'Not available';
    node.append(item);
    spoken.push(known ? value.toLocaleString() + ' ' + label : label + ' not available');
  }
  icons(node);
  node.setAttribute('aria-label', spoken.join(', '));
}

// Likes and comments arrive with the post list. Views are fetched as each card
// scrolls into view, and not at all once Instagram says the token lacks the insights permission.
const cardObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    cardObserver.unobserve(entry.target);
    const node = entry.target;
    const post = posts.get(node.dataset.media) || { media: node.dataset.media };
    if (!insights && !stats.has(post.media)) { fillCardMetrics(node, post); continue; }
    fetchStats(post.media).then(data => {
      if (node.isConnected) fillCardMetrics(node, data.error ? post : { ...post, ...data,
        likes: data.likes ?? post.likes, comments: data.comments ?? post.comments });
    });
  }
}, { rootMargin: '200px 0px' });

function renderCardMetrics(node, post) {
  node.dataset.media = post.media;
  if (!insights && !stats.has(post.media) && Number.isFinite(post.likes)) return fillCardMetrics(node, post);
  node.className = 'post-metrics loading';
  node.replaceChildren(loader(true));
  cardObserver.observe(node);
}

function postCard(post) {
  const card = $('#postCard').content.firstElementChild.cloneNode(true);
  card.dataset.media = post.media;
  renderCover(card.querySelector('.cover'), post);
  card.querySelector('strong').textContent = post.title;
  card.querySelector('.post-type').textContent = post.type;
  card.querySelector('.post-date').textContent = day(post.date);
  renderCardMetrics(card.querySelector('.post-metrics'), post);
  card.onclick = () => edit(state.rules.find(r => r.media === post.media), posts.get(post.media));
  cardAction(card);
  return card;
}

function cardAction(card) {
  const rule = state.rules.find(r => r.media === card.dataset.media);
  card.querySelector('.post-action').textContent = rule
    ? `Edit “${rule.keyword}”${rule.enabled ? '' : ' · Paused'}` : '+ Add automation';
}

function libraryEnd(warning) {
  clearTimeout(indexTimer);
  const query = search.value.trim();
  libraryStatus.className = warning ? 'error' : '';
  libraryStatus.textContent = warning || (grid.childElementCount ? '' : query
    ? library.indexing ? `No match yet. Still indexing older posts (${library.indexed} so far)…` : `No posts match “${query}”.`
    : library.indexing ? 'Indexing your posts…' : 'No published posts found. Refresh after publishing a video.');
  // A search with no match yet checks again as older posts are indexed.
  if (!warning && !grid.childElementCount && library.indexing && !$('#library').hidden) {
    indexTimer = setTimeout(() => !$('#library').hidden && loadPosts({ page: library.page }), 3000);
  }
  renderPager();
}

// Page numbers with gaps: 1 … 4 5 6 … 12. While older posts are still being indexed,
// the last page isn't known yet, so the list ends in a gap and Next stays on.
function pageNumbers(page, pages, open) {
  const shown = new Set([1, pages, page - 1, page, page + 1].filter(n => n >= 1 && n <= pages));
  const list = [];
  let previous = 0;
  for (const n of [...shown].sort((a, b) => a - b)) {
    if (n - previous === 2) list.push(n - 1);
    else if (n - previous > 2) list.push(null);
    list.push(n);
    previous = n;
  }
  if (open) list.push(null);
  return list;
}

function renderPager() {
  const { page, pages, indexing, loading } = library;
  const open = indexing && !search.value.trim();
  pager.hidden = !grid.querySelector('.post-card') || (pages <= 1 && !open);
  if (pager.hidden) return pager.replaceChildren();
  const button = (label, target, attributes = {}) => {
    const node = el('button', label);
    node.type = 'button';
    node.disabled = loading;
    node.onclick = () => goToPage(target);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  const previous = button('', page - 1, { 'aria-label': 'Previous page', class: 'pager-step' });
  previous.disabled ||= page <= 1;
  previous.innerHTML = '<i data-icon="left"></i>';
  const next = button('', page + 1, { 'aria-label': open && page >= pages ? 'Next page, loads older posts' : 'Next page', class: 'pager-step' });
  next.disabled ||= page >= pages && !open;
  next.innerHTML = '<i data-icon="right"></i>';
  const numbers = pageNumbers(page, pages, open).map(n => {
    if (n === null) {
      const gap = el('span', '…');
      gap.className = 'pager-gap';
      gap.setAttribute('aria-hidden', 'true');
      return gap;
    }
    return button(String(n), n, n === page ? { 'aria-current': 'page', 'aria-label': `Page ${n}, current` } : { 'aria-label': `Page ${n}` });
  });
  pager.replaceChildren(previous, ...numbers, next);
  icons(pager);
  // The page being fetched swaps its label for the loader, at the same width.
  if (loading && library.target) {
    const busy = [...pager.querySelectorAll('button:not(.pager-step)')].find(node => node.textContent === String(library.target))
      || (library.target > page ? next : library.target < page ? previous : null);
    if (busy) {
      busy.setAttribute('aria-busy', 'true');
      busy.replaceChildren(loader(true));
    }
  }
}

function goToPage(page) {
  if (library.loading || page < 1 || page === library.page) return;
  loadPosts({ page }).then(() => {
    const top = $('#library .library-tools');
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}

// One page of 20 at a time, newest first. Search runs on the server across every indexed post.
// A page past the indexed posts makes the server fetch older ones from Instagram first.
async function loadPosts({ page = 1, refresh = false } = {}) {
  clearTimeout(indexTimer);
  const seq = ++library.seq;
  library.loading = true;
  const query = search.value.trim();
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (page > 1) params.set('page', page);
  if (refresh) params.set('refresh', '1');
  if (!grid.querySelector('.post-card')) {
    const block = el('div', '');
    block.className = 'grid-loading';
    block.append(loader());
    grid.replaceChildren(block);
    libraryStatus.className = 'visually-hidden';
    libraryStatus.textContent = 'Loading posts…';
  } else {
    // Keep the current page on screen and show progress in the pager.
    library.target = page;
    renderPager();
  }
  $('#reloadPosts').disabled = true;
  grid.ariaBusy = 'true';
  try {
    const result = await api('media?' + params);
    if (seq !== library.seq) return;
    remember(result.posts);
    cardObserver.disconnect();
    grid.replaceChildren(...result.posts.map(postCard));
    Object.assign(library, { page: result.page, pages: result.pages, total: result.total,
      indexing: result.indexing, indexed: result.indexed });
    library.loading = false;
    libraryEnd(result.warning);
  } catch (error) {
    if (seq !== library.seq) return;
    grid.querySelector('.grid-loading')?.remove();
    libraryStatus.className = 'error';
    libraryStatus.textContent = error.message;
  } finally {
    if (seq === library.seq) {
      library.loading = false;
      library.target = null;
      grid.ariaBusy = 'false';
      $('#reloadPosts').disabled = false;
      renderPager();
    }
  }
}

function browsePosts() {
  showView('library');
  search.value = '';
  loadPosts();
}

search.oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadPosts(), 200);
};
$('#reloadPosts').onclick = () => loadPosts({ page: library.page, refresh: true });
$('#manual').onclick = () => edit();

const form = $('#editForm');
const fields = form.elements;
const editorError = $('#editForm .error');
let editing;

function updateScope() {
  $('#recent').hidden = !!editing || !fields.enabled.checked;
  if ($('#recent').hidden) fields.includeRecent.checked = false;
  $('#save').textContent = editing ? 'Save changes'
    : fields.includeRecent.checked ? 'Create and include past matches' : 'Create automation';
}
fields.enabled.onchange = fields.includeRecent.onchange = updateScope;

function edit(rule, post) {
  editing = rule;
  form.reset();
  form.querySelector('.fields').scrollTop = 0;
  editorError.textContent = '';
  $('#editorTitle').textContent = rule ? 'Edit automation' : 'New automation';
  $('#delete').hidden = !rule;
  $('#pickedPost').hidden = !post;
  $('#idField').hidden = !!post;
  fields.media.readOnly = !!(rule || post);
  for (const name of ['title', 'keyword', 'message', 'url', 'reply', 'media']) fields[name].value = rule?.[name] || '';
  if (post) {
    renderCover($('#pickedPost .cover'), post);
    $('#pickedPost strong').textContent = post.title;
    $('#pickedPost small').textContent = describe(post) + ' · ID ' + post.media;
    $('#viewPost').hidden = !post.link?.startsWith('https://');
    if (!$('#viewPost').hidden) $('#viewPost').href = post.link;
    fields.media.value = post.media;
    if (!rule) fields.title.value = post.title;
  }
  fields.enabled.checked = rule?.enabled ?? true;
  if (!rule) {
    fields.message.value = 'Here’s the resource you asked for!';
    fields.reply.value = 'Sent! Check your DMs and message requests.';
  }
  updateScope();
  $('#editor').showModal();
}

form.onsubmit = event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.enabled = fields.enabled.checked;
  data.create = !editing;
  data.revision = editing?.revision;
  data.includeRecent = fields.includeRecent.checked;
  submit($('#save'), async () => {
    await api('rules', data);
    selected = data.media;
    $('#comment').value = data.keyword.trim();
    $('#editor').close();
    if (!await refreshAfter(state.demo ? 'Saved in this demo' : 'Automation saved')) return;
    showView('rules');
    ruleSearch.value = '';
    filterRules();
    $('#list [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }, editorError);
};
$('#delete').onclick = () => {
  if (!confirm('Delete this automation and cancel queued replies for this post?')) return;
  submit($('#delete'), async () => {
    await api('remove', { media: fields.media.value, revision: editing.revision });
    $('#editor').close();
    await refreshAfter('Automation deleted');
  }, editorError);
};

function settings() {
  $('#demoHelp').hidden = !state.demo;
  $('#connect').hidden = $('#logout').hidden = state.demo;
  $('#connect h3').textContent = state.username ? 'Reconnect @' + state.username : 'Connect your account';
  $('#connect button').textContent = state.username ? 'Update token' : 'Connect Instagram';
  $('#connect .error').textContent = state.envConnectError
    ? 'INSTAGRAM_ACCESS_TOKEN secret: ' + state.envConnectError : '';
  $('#subscription').hidden = !state.username || !state.webhooks;
  $('#subscription p').textContent = state.subscribed
    ? 'Subscribed. Last comment event received · ' + time(state.lastEvent)
    : 'Verify the callback in the Meta dashboard and select the comments field before subscribing.';
  $('#settings').showModal();
}

$('#account').onclick = settings;
$('#settings').onclose = () => $('#connect').reset();
$('#subscribe').onclick = () => submit($('#subscribe'), async () => {
  await api('subscribe', {});
  $('#settings').close();
  await refreshAfter('Account subscribed');
}, $('#subscription .error'));

for (const connection of [$('#connect'), $('#quickConnect')]) {
  connection.onsubmit = event => {
    event.preventDefault();
    submit(connection.querySelector('button'), async () => {
      const token = connection.querySelector('input').value.trim();
      connection.reset();
      const { username } = await api('connect', { token });
      $('#settings').close();
      stats.clear();
      insights = true;
      await refreshAfter('Connected @' + username);
    }, connection.querySelector('.error'));
  };
}
$('#logout').onclick = () => submit($('#logout'), async () => {
  await api('logout', {});
  location.reload();
}, $('#logoutError'));
$('#login').onsubmit = event => {
  event.preventDefault();
  submit($('#login button'), async () => {
    const key = $('#login input').value.trim();
    $('#login').reset();
    await api('login', { key });
    await load();
  }, $('#login .error'));
};

load().then(() => {
  $('#loading').hidden = true;
  restoreView(history.state);
}).catch(error => {
  $('#loading').hidden = !$('#login').hidden;
  $('#loading').textContent = error.message;
});
