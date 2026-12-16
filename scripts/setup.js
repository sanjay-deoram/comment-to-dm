import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, sep, isAbsolute } from 'node:path';

// Separate deployments in different clones must never silently share encryption keys.
const project = realpathSync('.');
const id = createHash('sha256').update(project).digest('hex').slice(0, 16);
const directory = join(homedir(), '.config', 'comment-to-dm', id);
const file = join(directory, 'secrets.json');
const fields = ['ADMIN_KEY', 'TOKEN_KEY', 'WEBHOOK_VERIFY_TOKEN'];
const [command, ...args] = process.argv.slice(2);

function stop(reason) {
  console.error(reason);
  process.exit(1);
}

function keys() {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = relative(project, realpathSync(directory));
  if (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)) {
    stop('The private configuration directory must be outside this checkout.');
  }
  if (existsSync('.secrets.json')) {
    stop(`Legacy .secrets.json found. Move it privately to ${file} and rerun setup. Never overwrite an existing key file.`);
  }
  if (!existsSync(file)) {
    if (command !== 'setup') stop('Run npm run setup first. For an existing deployment, restore the original keys to ' + file);
    const secrets = Object.fromEntries(fields.map(name => [name, randomBytes(32).toString('hex')]));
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
  return values;
}

if (command === 'setup') {
  keys();
  console.log('Private Worker key file:', file);
  console.log('Next: npm run go-live');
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

function wrangler(params, options = { stdio: 'inherit' }) {
  return spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...params], options);
}

function copyAdmin({ ADMIN_KEY }) {
  const clipboard = process.platform === 'darwin' ? ['pbcopy'] : process.platform === 'win32' ? ['clip.exe']
    : process.env.WAYLAND_DISPLAY ? ['wl-copy'] : ['xclip', '-selection', 'clipboard'];
  const result = spawnSync(clipboard[0], clipboard.slice(1), { input: ADMIN_KEY, stdio: ['pipe', 'ignore', 'ignore'] });
  if (result.status !== 0) stop('Clipboard unavailable. Copy ADMIN_KEY privately from ' + file);
  console.log('Admin key copied. Paste it into your dashboard, then clear your clipboard and any clipboard history.');
}

// One command from a fresh clone: keys, Cloudflare sign-in, deploy, admin key on the clipboard, dashboard open.
function goLive() {
  const step = text => console.log('\n\x1b[1m→ ' + text + '\x1b[0m');
  if (!existsSync('node_modules/wrangler/bin/wrangler.js')) stop('Run npm ci first.');
  step('1/4 Private keys');
  const values = keys();
  console.log('Stored outside this folder at', file, '— back it up in your password manager.');

  step('2/4 Cloudflare account');
  const whoami = wrangler(['whoami'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (whoami.status !== 0 || /not authenticated/i.test(whoami.stdout + whoami.stderr)) {
    console.log('A browser window will open. Sign in to Cloudflare (a free account is fine) and allow access.');
    if (wrangler(['login']).status !== 0) stop('Cloudflare sign-in did not finish. Run npm run go-live again.');
  } else console.log('Already signed in.');

  step('3/4 Deploy');
  const deploy = wrangler(['deploy', '--secrets-file', file], { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
  process.stdout.write(deploy.stdout || '');
  if (deploy.status !== 0) stop('Deploy failed. Read the message above, fix it and run npm run go-live again.');
  const url = deploy.stdout.match(/https:\/\/\S+\.workers\.dev/)?.[0];

  step('4/4 Sign in');
  copyAdmin(values);
  if (!url) return console.log('Open the workers.dev address printed above and paste the admin key.');
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  spawnSync(opener, [url], { stdio: 'ignore' });
  console.log(`\nYour dashboard: ${url}\nPaste the admin key to sign in, then follow the setup checklist there to connect Instagram.`);
}
