import { icons, cover } from './icons.js';
import { matches } from './match.js';

const $ = selector => document.querySelector(selector);
const time = value => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : 'Never';
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
let state, selected, timer;

icons(document);
icons($('#row').content);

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
    $('#workspace').hidden = $('nav').hidden = $('#account').hidden = true;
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
  const rule = state.rules.find(r => r.media === selected);
  if (!rule) return;
  $('#testing').textContent = rule.title;
  const match = rule.enabled && matches(rule.keyword, $('#comment').value);
  $('#result').textContent = match ? '✓ Match' : rule.enabled ? 'No match' : 'Paused';
  $('#result').classList.toggle('match', match);
  $('#messages').hidden = !match;
  $('#no-match').hidden = match;
  $('#no-match').textContent = rule.enabled
    ? `Try “${rule.keyword}” on its own. Other comments won’t trigger a reply.`
    : 'This automation is paused. Turn it on to test a match.';
  $('.dm span').textContent = rule.message;
  $('.dm a').textContent = rule.url;
  $('.dm a').href = rule.url;
  $('#public').hidden = !rule.reply;
  $('.response strong').textContent = state.username;
  $('.response span').textContent = rule.reply;
}

function select(rule, reset = false) {
  selected = rule.media;
  for (const row of document.querySelectorAll('.item')) {
    const active = row.dataset.media === selected;
    row.classList.toggle('selected', active);
    row.querySelector('.select').setAttribute('aria-pressed', active);
  }
  if (reset) $('#comment').value = rule.keyword;
  preview();
}

function renderRules() {
  const { rules, demo, username } = state;
  const count = rules.filter(rule => rule.enabled).length;
  $('#active').textContent = `${count} active`;
  $('#active').hidden = !rules.length;
  $('#add').hidden = !rules.length;
  $('.columns').hidden = !rules.length;
  $('#onboard').hidden = demo || !!username;
  $('#quickConnect .error').textContent = state.envConnectError ? 'INSTAGRAM_ACCESS_TOKEN secret: ' + state.envConnectError : '';
  $('#empty').hidden = !!rules.length || !$('#onboard').hidden;
  $('#empty h2').textContent = username ? 'Create your first automation' : 'Connect Instagram';
  $('#empty p').textContent = username ? 'Choose a post, set a keyword and add the resource to send.' :
    'Use your own Instagram professional account to start automating replies.';
  $('#empty button').textContent = username ? 'New automation' : 'Connect Instagram';
  $('#empty button').onclick = () => username ? browsePosts() : settings();
  $('[data-view=library]').hidden = !username;
  $('#footnote').textContent = demo ? 'Local demo · Example posts and links only. Changes stay on this machine.' :
    count ? `Checks one post per minute in rotation. ${state.subscribed ? 'Comment webhooks are also enabled.' : ''}` : '';
  $('#list').replaceChildren();
  for (const rule of rules) {
    const item = $('#row').content.firstElementChild.cloneNode(true);
    item.dataset.media = rule.media;
    const find = selector => item.querySelector(selector);
    renderCover(find('.cover'), posts.get(rule.media) || rule);
    find('strong').textContent = rule.title;
    find('.resource span').textContent = rule.url.replace(/^https:\/\//, '');
    find('.keyword').textContent = rule.keyword;
    const details = find('small');
    if (rule.error) {
      details.className = 'error';
      details.textContent = rule.error;
    } else if (!demo) {
      const status = rule.checked ? 'Checked ' + time(rule.checked) : 'First check pending';
      details.textContent = `${rule.sent} DMs · ${rule.enabled ? status : 'Paused'}`;
    }
    const toggle = find('.switch');
    toggle.setAttribute('aria-checked', rule.enabled);
    toggle.setAttribute('aria-label', `Activate ${rule.title}`);
    toggle.onclick = () => submit(toggle, async () => {
      await api('rules', { ...rule, enabled: !rule.enabled });
      await load();
      notice(rule.enabled ? 'Automation paused' : 'Automation activated');
    });
    find('.select').onclick = () => {
      select(rule, true);
      if (matchMedia('(max-width: 840px)').matches) $('.preview').scrollIntoView({ block: 'nearest' });
    };
    find('.edit').setAttribute('aria-label', `Edit ${rule.title}`);
    find('.edit').onclick = () => edit(rule, posts.get(rule.media));
    $('#list').append(item);
  }
  if (rules.length) {
    const rule = rules.find(r => r.media === selected) || rules[0];
    select(rule, rule.media !== selected);
  }
}

function renderActivity() {
  const { activity, queued, demo } = state;
  $('#queue').textContent = `${queued} queued · Last 50 matches from the past eight days`;
  const history = $('#history');
  history.replaceChildren();
  if (!activity.length) history.append(el('p', demo ? 'Previewing comments in the demo never sends a message.' : 'New matches will appear here.'));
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
  $('#workspace').hidden = $('nav').hidden = $('#account').hidden = false;
  $('#login').hidden = true;
  $('#account span').textContent = state.username ? '@' + state.username : 'Account';
  $('#account').setAttribute('aria-label', 'Account settings ' + $('#account span').textContent);
  $('#demo').hidden = !state.demo;
  const warnings = [
    state.authError || (state.refreshError && 'Token refresh failed. ' + state.refreshError),
    state.pausedUntil > Date.now() && 'Instagram rate limit reached. Retrying after ' + time(state.pausedUntil),
  ].filter(Boolean);
  $('#warning').hidden = !warnings.length;
  $('#warning').textContent = warnings.join(' ');
  renderRules();
  renderActivity();
}

function showView(view) {
  for (const button of document.querySelectorAll('nav button')) {
    const current = button.dataset.view === view;
    $('#' + button.dataset.view).hidden = !current;
    button.setAttribute('aria-pressed', current);
  }
}

for (const tab of document.querySelectorAll('nav button')) {
  tab.onclick = () => {
    if (tab.dataset.view === 'library') return browsePosts();
    showView(tab.dataset.view);
    submit($('#refresh'), load);
  };
}
$('#comment').oninput = preview;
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
  cover(element, post.media, state.demo);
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
    $('.selected').scrollIntoView({ block: 'nearest' });
    notice(state.demo ? 'Saved in this demo' : 'Automation saved');
  }, editorError);
};
$('#delete').onclick = () => {
  if (!confirm('Delete this automation and cancel queued replies for this post?')) return;
  submit($('#delete'), async () => {
    await api('remove', { media: fields.media.value });
    $('#editor').close();
    await load();
    if (!$('#library').hidden) renderPosts();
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

load().then(() => $('#loading').hidden = true).catch(error => {
  $('#loading').hidden = !$('#login').hidden;
  $('#loading').textContent = error.message;
});
