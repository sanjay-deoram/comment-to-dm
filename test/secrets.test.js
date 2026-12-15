import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'comment-to-dm-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'repo');
  const home = join(root, 'home');
  mkdirSync(home);
  mkdirSync(cwd);
  cpSync('scripts', join(cwd, 'scripts'), { recursive: true });
  cpSync('.gitignore', join(cwd, '.gitignore'));
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1' };
  // An outer Git hook must never redirect a test to the user's index or worktree.
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_CONFIG_GLOBAL']) delete env[name];
  const run = (program, args) => {
    const result = spawnSync(program, args, { cwd, env, encoding: 'utf8' });
    assert.ifError(result.error);
    return { code: result.status, output: result.stdout + result.stderr };
  };
  const node = (...args) => run(process.execPath, args);
  const git = (...args) => run('git', args);
  return { cwd, home, node, git };
}

test('setup keeps Worker keys private, outside the project and stable on repeated runs', t => {
  const { cwd, home, node } = sandbox(t);
  const first = node('scripts/setup.js', 'setup');
  assert.equal(first.code, 0);
  assert.ok(!existsSync(join(cwd, '.secrets.json')));
  const [path] = globSync('.config/comment-to-dm/*/secrets.json', { cwd: home });
  const file = join(home, path);
  const keys = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(keys), ['ADMIN_KEY', 'TOKEN_KEY', 'WEBHOOK_VERIFY_TOKEN']);
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  const again = node('scripts/setup.js', 'setup');
  assert.equal(again.code, 0);
  for (const key of Object.values(keys)) {
    assert.ok(/^[a-f0-9]{64}$/.test(key));
    assert.ok(!first.output.includes(key) && !again.output.includes(key));
  }
  assert.ok(readFileSync(file, 'utf8') === JSON.stringify(keys, null, 2) + '\n');
  writeFileSync(file, 'malformed ' + keys.ADMIN_KEY);
  const bad = node('scripts/setup.js', 'setup');
  assert.notEqual(bad.code, 0);
  assert.ok(!bad.output.includes(keys.ADMIN_KEY));
});

test('legacy setup never silently replaces an existing encryption key', t => {
  const { cwd, home, node } = sandbox(t);
  const legacy = join(cwd, '.secrets.json');
  writeFileSync(legacy, '{}');
  assert.notEqual(node('scripts/setup.js', 'setup').code, 0);
  assert.equal(readFileSync(legacy, 'utf8'), '{}');
  assert.deepEqual(globSync('.config/comment-to-dm/*/secrets.json', { cwd: home }), []);
});

test('Git hooks block forced secret files, staged tokens and deleted credentials in outgoing commits', t => {
  const { cwd, node, git } = sandbox(t);
  const ok = (...args) => assert.equal(git(...args).code, 0, 'git ' + args[0]);
  ok('init', '-q');
  ok('config', 'user.name', 'Local test');
  ok('config', 'user.email', 'test@example.invalid');
  ok('init', '--bare', '-q', '../remote.git');
  assert.equal(node('scripts/install-hooks.js').code, 0);
  for (const name of ['.env.local', '.dev.vars', '.secrets.json', '.secrets.json.bak', 'secrets.json', 'private.key']) {
    ok('check-ignore', '-q', name);
  }
  ok('add', 'scripts', '.gitignore');
  ok('commit', '-qm', 'clean');
  ok('push', '-q', '../remote.git', 'HEAD:refs/heads/main');

  writeFileSync(join(cwd, '.secrets.json'), '{}');
  ok('add', '-f', '.secrets.json');
  assert.match(git('commit', '-qm', 'forced file').output, /private file name/);
  ok('reset', '-q', '--', '.secrets.json');
  const file = join(cwd, 'notes.md');
  const token = 'IGAA' + randomBytes(32).toString('base64url');
  writeFileSync(file, token);
  ok('add', 'notes.md');
  writeFileSync(file, 'already removed from working copy');
  const staged = git('commit', '-qm', 'staged credential');
  assert.notEqual(staged.code, 0);
  assert.match(staged.output, /possible credential/);
  assert.ok(!staged.output.includes(token));

  // Simulate a commit imported from another computer without the local hooks.
  ok('commit', '--no-verify', '-qm', 'imported');
  ok('add', 'notes.md');
  ok('commit', '-qm', 'clean tip');
  const push = git('push', '-q', '../remote.git', 'HEAD:refs/heads/main');
  assert.notEqual(push.code, 0);
  assert.match(push.output, /Secret check blocked commit/);
  assert.ok(!push.output.includes(token));
});
