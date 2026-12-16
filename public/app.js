import { icons } from './icons.js';
import { matches } from './match.js';

const $ = selector => document.querySelector(selector);
const time = value => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : 'Never';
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
  const response = await fetch('/api/' + path, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  if (response.status === 401 && path !== 'login') {
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    $('#workspace').hidden = true;
    $('#login').hidden = false;
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Request failed. Please try again.');
  return result;
}

async function submit(button, action, errorNode) {
  button.disabled = true;
  if (errorNode) errorNode.textContent = '';
  try { await action(); }
  catch (error) {
    if (errorNode) {
      errorNode.textContent = error.message;
      errorNode.scrollIntoView({ block: 'nearest' });
    } else notice(error.message);
  } finally { button.disabled = false; }
}

function preview() {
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
  $('.dm span').textContent = rule.message;
  $('.dm a').textContent = rule.url.replace(/^https:\/\//, '') + ' ↗';
  $('.dm a').href = rule.url;
  $('#public').hidden = !rule.reply;
  $('.response').textContent = rule.reply;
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
  $('#stats').textContent = rule.sent + ' DMs sent · ' + (rule.checked ? 'Checked ' + time(rule.checked) : 'First check pending');
  $('#ruleError').textContent = rule.error || '';
  if (reset) $('#comment').value = rule.keyword;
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
  await api('rules', { ...rule, enabled: !rule.enabled });
  await load();
  notice(rule.enabled ? 'Automation paused' : 'Automation activated');
});

function renderActivity() {
  const { activity, queued, demo } = state;
  $('#queue').textContent = `${queued} queued · Last 50 matches from the past eight days`;
  const history = $('#history');
  history.replaceChildren();
  if (!activity.length) {
    const empty = el('div', '');
    empty.className = 'empty-history';
    const icon = el('i', '');
    icon.dataset.icon = 'pulse';
    empty.append(icon, el('h2', 'No matches yet'), el('p', demo
      ? 'Demo comments are previews and won’t appear in activity.'
      : 'When a comment matches a keyword, you’ll see its delivery status here.'));
    icons(empty);
    history.append(empty);
  }
  for (const job of activity) {
    const row = el('article', '');
    const details = el('div', '');
    details.append(el('strong', job.title), el('small', `${time(job.created)} · Comment ${job.comment}`));
    if (job.error) details.append(el('p', job.error));
    const label = job.status === 'sent' ? 'Sent' : (job.dmAt ? 'DM sent · Reply ' : 'DM ') + job.status;
    row.append(details, el('span', label));
    history.append(row);
  }
}

async function load() {
  state = await api('state');
  $('#workspace').hidden = false;
  $('#login').hidden = true;
  $('#account span').textContent = $('#account').title = state.username ? '@' + state.username : 'Account';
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
  if (!$('#library').hidden && posts.size) renderPosts();
}

function showView(view, browsing = false, record = true) {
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
    if (posts.size) renderPosts();
    else loadPosts();
    return;
  }
  const rule = state.rules.find(r => r.media === id);
  if (rule) select(rule, rule.media !== selected);
  showView(view === 'activity' ? view : 'rules', list, false);
}
window.addEventListener('popstate', event => restoreView(event.state));
$('.sample').onsubmit = event => {
  event.preventDefault();
  preview();
  $('#comment').blur();
  notice($('#messages').hidden ? $('#no-match h3').textContent : 'Keyword matched · Nothing was sent');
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

const posts = new Map();
const search = $('#postSearch');
const grid = $('#postGrid');
const libraryStatus = $('#libraryStatus');
let after;

function renderCover(element, post) {
  element.className = 'cover';
  element.replaceChildren();
  const glyph = el('i', '');
  glyph.dataset.icon = post.type === 'Post' ? 'photo' : 'reel';
  element.append(glyph);
  icons(element);
  if (!post.thumbnail) return;
  const img = new Image();
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => img.remove();
  img.src = post.thumbnail;
  element.append(img);
}

function describe(post) {
  const date = new Date(post.date);
  return Number.isFinite(date.getTime())
    ? post.type + ' · ' + date.toLocaleDateString(undefined, { dateStyle: 'medium' })
    : post.type + ' · ' + post.media;
}

function shortcode(url) {
  return url?.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:reels?|p|tv)\/([\w-]+)/i)?.[1];
}

function renderPosts() {
  const code = shortcode(search.value.trim());
  const query = search.value.trim().toLowerCase();
  const rules = new Map(state.rules.map(rule => [rule.media, rule]));
  grid.replaceChildren();
  for (const post of posts.values()) {
    const match = code ? shortcode(post.link) === code
      : [post.caption, post.title, post.link, post.media].some(value => value?.toLowerCase().includes(query));
    if (!match) continue;
    const rule = rules.get(post.media);
    const card = $('#postCard').content.firstElementChild.cloneNode(true);
    card.dataset.media = post.media;
    renderCover(card.querySelector('.cover'), post);
    card.querySelector('strong').textContent = post.title;
    card.querySelector('small').textContent = describe(post);
    card.querySelector('.post-action').textContent = rule
      ? `Edit “${rule.keyword}”${rule.enabled ? '' : ' · Paused'}` : '+ Add automation';
    card.onclick = () => edit(rule, post);
    grid.append(card);
  }
  libraryStatus.className = '';
  libraryStatus.textContent = grid.childElementCount ? '' : posts.size
    ? 'No match in the posts loaded so far.' : 'No published posts found. Refresh after publishing a video.';
}

function browsePosts() {
  showView('library');
  search.value = '';
  loadPosts();
}

async function loadPosts(older = false) {
  if ($('#reloadPosts').disabled) return;
  $('#reloadPosts').disabled = $('#more').disabled = true;
  if (!older) {
    posts.clear();
    grid.replaceChildren();
    after = null;
    $('#more').hidden = true;
  }
  libraryStatus.className = '';
  libraryStatus.textContent = older ? 'Loading older posts…' : 'Loading posts…';
  try {
    const page = await api('media' + (after ? '?after=' + encodeURIComponent(after) : ''));
    for (const post of page.posts) posts.set(post.media, post);
    after = page.next;
    renderPosts();
  } catch (error) {
    libraryStatus.className = 'error';
    libraryStatus.textContent = error.message;
  } finally {
    $('#more').hidden = !after;
    $('#reloadPosts').disabled = $('#more').disabled = false;
  }
}

search.oninput = renderPosts;
$('#more').onclick = () => loadPosts(true);
$('#reloadPosts').onclick = () => loadPosts();
$('#manual').onclick = () => edit();

const form = $('#editForm');
const fields = form.elements;
const editorError = $('#editForm .error');
let creating;

function updateScope() {
  $('#recent').hidden = !creating || !fields.enabled.checked;
  if ($('#recent').hidden) fields.includeRecent.checked = false;
  $('#save').textContent = !creating ? 'Save changes'
    : fields.includeRecent.checked ? 'Create and include past matches' : 'Create automation';
}
fields.enabled.onchange = fields.includeRecent.onchange = updateScope;

function edit(rule, post) {
  creating = !rule;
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
  data.create = creating;
  data.includeRecent = fields.includeRecent.checked;
  submit($('#save'), async () => {
    await api('rules', data);
    selected = data.media;
    $('#comment').value = data.keyword.trim();
    $('#editor').close();
    await load();
    showView('rules');
    ruleSearch.value = '';
    filterRules();
    $('#list [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    notice(state.demo ? 'Saved in this demo' : 'Automation saved');
  }, editorError);
};
$('#delete').onclick = () => {
  if (!confirm('Delete this automation and cancel queued replies for this post?')) return;
  submit($('#delete'), async () => {
    await api('remove', { media: fields.media.value });
    $('#editor').close();
    await load();
    notice('Automation deleted');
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
  await load();
  notice('Account subscribed');
}, $('#subscription .error'));

$('#connect').onsubmit = event => {
  event.preventDefault();
  submit($('#connect button'), async () => {
    const token = $('#connect input').value.trim();
    $('#connect').reset();
    await api('connect', { token });
    $('#settings').close();
    await load();
    notice('Instagram connected');
  }, $('#connect .error'));
};
$('#quickConnect').onsubmit = event => {
  event.preventDefault();
  submit($('#quickConnect button'), async () => {
    const input = $('#quickConnect input');
    const token = input.value.trim();
    input.value = '';
    const { username } = await api('connect', { token });
    await load();
    notice('Connected @' + username + '. Now pick a post to automate.');
  }, $('#quickConnect .error'));
};
$('#logout').onclick = () => submit($('#logout'), async () => {
  await api('logout', {});
  location.reload();
});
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
