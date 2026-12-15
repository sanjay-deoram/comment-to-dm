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
    if (errorNode) errorNode.textContent = error.message;
    else notice(error.message);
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
  $('#empty').hidden = !!rules.length;
  $('#empty h2').textContent = username ? 'Create your first automation' : 'Connect Instagram';
  $('#empty p').textContent = username ? 'Choose a post, set a keyword and add the resource to send.' :
    'Use your own Instagram professional account to start automating replies.';
  $('#empty button').textContent = username ? 'New automation' : 'Connect Instagram';
  $('#empty button').onclick = () => username ? edit() : settings();
  $('#footnote').textContent = demo ? 'Local demo · Example posts and links only. Changes stay on this machine.' :
    count ? `Checks one post per minute in rotation. ${state.subscribed ? 'Comment webhooks are also enabled.' : ''}` : '';
  $('#list').replaceChildren();
  for (const rule of rules) {
    const item = $('#row').content.firstElementChild.cloneNode(true);
    item.dataset.media = rule.media;
    const find = selector => item.querySelector(selector);
    cover(find('.cover'), rule.media, demo);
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
    find('.edit').onclick = () => edit(rule);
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

for (const tab of document.querySelectorAll('nav button')) {
  tab.onclick = () => {
    for (const button of document.querySelectorAll('nav button')) {
      $('#' + button.dataset.view).hidden = tab !== button;
      button.setAttribute('aria-pressed', tab === button);
    }
    submit($('#refresh'), load);
  };
}
$('#comment').oninput = preview;
$('#refresh').onclick = () => submit($('#refresh'), load);
$('#add').onclick = () => edit();
for (const close of document.querySelectorAll('.close')) close.onclick = () => close.closest('dialog').close();

const form = $('#editForm');
const fields = form.elements;
const choices = $('#choices');
const editorError = $('#editForm .error');
let posts, after, pickerId = 0;

async function loadPosts() {
  const instance = pickerId;
  $('#more').hidden = true;
  choices.disabled = true;
  try {
    const page = await api('media' + (after ? '?after=' + encodeURIComponent(after) : ''));
    if (instance !== pickerId) return;
    posts.push(...page.posts);
    for (const post of page.posts) {
      const date = post.date ? ' · ' + new Date(post.date).toLocaleDateString() : '';
      const option = new Option(`${post.type}${date} · ${post.title}`, post.media);
      option.disabled = state.rules.some(r => r.media === post.media);
      choices.add(option);
    }
    after = page.next;
    $('#more').hidden = !after;
  } catch (error) {
    if (instance === pickerId) editorError.textContent = error.message;
  } finally { if (instance === pickerId) choices.disabled = false; }
}

function edit(rule) {
  pickerId++;
  form.reset();
  editorError.textContent = '';
  $('#editorTitle').textContent = rule ? 'Edit automation' : 'New automation';
  $('#save').textContent = rule ? 'Save changes' : 'Create automation';
  $('#delete').hidden = !rule;
  $('#picker').hidden = !!rule;
  $('#viewPost').hidden = true;
  $('#idField').hidden = !rule;
  fields.media.readOnly = !!rule;
  fields.media.required = !!rule;
  choices.required = !rule;
  $('#manual').textContent = 'Enter media ID';
  for (const name of ['title', 'keyword', 'message', 'url', 'reply', 'media']) fields[name].value = rule?.[name] || '';
  fields.enabled.checked = rule?.enabled ?? true;
  if (!rule) {
    fields.message.value = 'Here’s the resource you asked for!';
    fields.reply.value = 'Sent! Check your DMs and message requests.';
    choices.replaceChildren(new Option('Choose a post…', ''));
    posts = [];
    after = null;
    loadPosts();
  }
  $('#editor').showModal();
}
choices.onchange = () => {
  const post = posts.find(p => p.media === choices.value);
  fields.media.value = post?.media || '';
  fields.title.value = post?.title || '';
  $('#viewPost').hidden = !post?.link?.startsWith('https://');
  if (!$('#viewPost').hidden) $('#viewPost').href = post.link;
};
$('#more').onclick = loadPosts;
$('#manual').onclick = () => {
  const manual = $('#idField').hidden;
  $('#idField').hidden = !manual;
  fields.media.required = manual;
  choices.required = !manual;
  choices.parentElement.hidden = manual;
  $('#more').hidden = manual || !after;
  $('#viewPost').hidden = true;
  $('#manual').textContent = manual ? 'Choose from posts' : 'Enter media ID';
  choices.value = fields.media.value = '';
};
$('#editor').onclose = () => {
  pickerId++;
  choices.parentElement.hidden = false;
};

form.onsubmit = event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.enabled = fields.enabled.checked;
  data.create = !fields.media.readOnly;
  submit($('#save'), async () => {
    await api('rules', data);
    selected = data.media;
    $('#comment').value = data.keyword.trim();
    $('#editor').close();
    await load();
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
    await api('connect', { token: $('#connect input').value });
    $('#settings').close();
    await load();
    notice('Instagram connected');
  }, $('#connect .error'));
};
$('#logout').onclick = () => submit($('#logout'), async () => {
  await api('logout', {});
  location.reload();
});
$('#login').onsubmit = event => {
  event.preventDefault();
  submit($('#login button'), async () => {
    await api('login', { key: $('#login input').value.trim() });
    $('#login').reset();
    await load();
  }, $('#login .error'));
};

load().then(() => $('#loading').hidden = true).catch(error => {
  $('#loading').hidden = !$('#login').hidden;
  $('#loading').textContent = error.message;
});
