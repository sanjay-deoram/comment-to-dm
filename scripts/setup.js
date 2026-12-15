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
  console.log('Use npm run copy-admin to sign in. Enter the Instagram token only in your deployed dashboard.');
} else if (command === 'copy-admin') {
  const { ADMIN_KEY } = keys();
  const clipboard = process.platform === 'darwin' ? ['pbcopy'] : process.platform === 'win32' ? ['clip.exe']
    : process.env.WAYLAND_DISPLAY ? ['wl-copy'] : ['xclip', '-selection', 'clipboard'];
  const result = spawnSync(clipboard[0], clipboard.slice(1), { input: ADMIN_KEY, stdio: ['pipe', 'ignore', 'ignore'] });
  if (result.status !== 0) stop('Clipboard unavailable. Copy ADMIN_KEY privately from ' + file);
  console.log('Admin key copied. Paste it into your dashboard, then clear your clipboard and any clipboard history.');
} else if (command === 'deploy') {
  keys();
  const result = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--secrets-file', file, ...args],
    { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} else {
  stop('Use npm run setup, npm run copy-admin or npm run deploy.');
}
