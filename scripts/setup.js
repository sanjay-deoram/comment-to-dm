import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, sep, isAbsolute } from 'node:path';

// Separate deployments in different clones must never silently share encryption keys.
const project = realpathSync('.');
const id = createHash('sha256').update(project).digest('hex').slice(0, 16);
const directory = join(homedir(), '.config', 'comment-to-dm', id);
const file = join(directory, 'secrets.json');
const pending = join(directory, 'unverified');
const fields = ['ADMIN_KEY', 'TOKEN_KEY', 'WEBHOOK_VERIFY_TOKEN'];
const [command, ...args] = process.argv.slice(2);

function stop(reason) {
  console.error(reason);
  process.exit(1);
}

function keys() {
  try { return readKeys(); }
  catch {
    stop(`Could not access your private key file at ${file}. Check folder permissions and available disk space. Keep your original backup.`);
  }
}

function readKeys() {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = relative(project, realpathSync(directory));
  if (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)) {
    stop('The private configuration directory must be outside this checkout.');
  }
  if (existsSync('.secrets.json')) {
    stop(`Legacy .secrets.json found. Move it privately to ${file} and rerun setup. Never overwrite an existing key file.`);
  }
  if (!existsSync(file)) {
    if (command === 'go-live') checkNewWorker();
    else if (command !== 'setup') stop('For a new dashboard run npm run go-live. For an existing one, restore your original keys to ' + file);
    const secrets = Object.fromEntries(fields.map(name => [name, randomBytes(32).toString('hex')]));
    // Offline setup defers the existing-Worker check until the first actual deployment.
    if (command === 'setup') writeFileSync(pending, createHash('sha256').update(secrets.TOKEN_KEY).digest('hex'), { mode: 0o600 });
    writeFileSync(file, JSON.stringify(secrets, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log('Created new Worker keys. Back them up privately in your password manager.');
  }
  const stat = lstatSync(file);
  if (!stat.isFile() || (process.platform !== 'win32' && (stat.mode & 0o077))) {
    stop('Use a regular private key file with permissions 0600 at ' + file);
  }
  let values;
  try { values = JSON.parse(readFileSync(file, 'utf8')); }
  catch { stop('Cannot read the key file. Restore a valid private backup at ' + file); }
  if (!fields.every(name => typeof values?.[name] === 'string' && /^[a-f0-9]{64}$/i.test(values[name]))
      || Object.keys(values).length !== fields.length) {
    stop('Expected only the three generated Worker keys. Restore your private backup at ' + file);
  }
  if (existsSync(pending) && (command === 'go-live' || (command === 'deploy' && !args.includes('--dry-run')))) {
    if (readFileSync(pending, 'utf8') === createHash('sha256').update(values.TOKEN_KEY).digest('hex')) checkNewWorker();
    rmSync(pending);
  }
  return values;
}

if (command === 'setup') {
  keys();
  console.log('Private Worker key file:', file);
  console.log('Only use new keys for a new dashboard. Keep your original keys for updates.');
} else if (command === 'copy-admin') {
  copyAdmin(keys());
} else if (command === 'deploy') {
  keys();
  process.exitCode = wrangler(['deploy', '--secrets-file', file, ...args]).status ?? 1;
} else if (command === 'go-live') {
  goLive();
} else {
  stop('Use npm run go-live, or npm run setup, copy-admin or deploy.');
}

function wrangler(params, options = {}) {
  const cli = 'node_modules/wrangler/bin/wrangler.js';
  if (!existsSync(cli)) stop('Run npm ci in this folder first. Then try again.');
  return spawnSync(process.execPath, [cli, ...params], {
    stdio: 'inherit', ...options, env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', ...options.env },
  });
}

// Keep stdin and stdout attached so Wrangler can open login and prompt for an account.
// Only Wrangler's explicit missing-Worker response is safe to treat as a first install.
function checkNewWorker() {
  const result = wrangler(['secret', 'list'], { encoding: 'utf8', stdio: ['inherit', 'inherit', 'pipe'] });
  if (result.status === 0) stop(`A Worker with this name already exists. Nothing was changed. Use your original project folder or restore the original key file to ${file} before updating.`);
  if (!/Worker "[^"]+" not found\./.test(result.stderr)) {
    console.error(result.stderr);
    stop('Could not check for an existing dashboard. Check your Cloudflare sign-in and run npm run go-live again.');
  }
}

function copyAdmin({ ADMIN_KEY }) {
  const clipboard = process.platform === 'darwin' ? ['pbcopy'] : process.platform === 'win32' ? ['clip.exe']
    : process.env.WAYLAND_DISPLAY ? ['wl-copy'] : ['xclip', '-selection', 'clipboard'];
  const result = spawnSync(clipboard[0], clipboard.slice(1), { input: ADMIN_KEY, stdio: ['pipe', 'ignore', 'ignore'] });
  if (result.status !== 0) stop('Clipboard unavailable. Copy ADMIN_KEY privately from ' + file);
  console.log('Admin key copied. Paste it into your dashboard, then clear your clipboard and any clipboard history.');
}

// Use Wrangler's deployment record, never a URL in a prompt, warning or log line.
function goLive() {
  console.log('If Cloudflare opens, sign in and click Allow. Then return here to finish setup.');
  const values = keys();
  console.log('Back up this file privately in your password manager:', file);
  console.log('If asked to register a workers.dev address, choose a short public name.');
  const output = join(directory, `deploy-${randomBytes(8).toString('hex')}.jsonl`);
  const deploy = wrangler(['deploy', '--secrets-file', file], {
    env: { WRANGLER_OUTPUT_FILE_PATH: output },
  });
  if (deploy.status !== 0) {
    rmSync(output, { force: true });
    stop('Deployment did not finish. Check the message above and run npm run go-live again in this folder.');
  }
  let url;
  try {
    const records = readFileSync(output, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    const record = records.find(row => row.type === 'deploy' && row.version_id);
    url = record?.targets?.find(target => /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(target));
  } catch {
    // Missing output or a different Wrangler output format. Never guess where to paste a key.
  } finally {
    rmSync(output, { force: true });
  }
  if (!url) stop('Could not confirm a dashboard address. Check Workers & Pages in Cloudflare. Once you confirm your deployment, run npm run copy-admin to sign in.');

  console.log('Your dashboard:', url);
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  spawnSync(opener, [url], { stdio: 'ignore' });
  copyAdmin(values);
}
