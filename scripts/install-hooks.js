import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (...args) => spawnSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).stdout?.trim();
const root = git('rev-parse', '--show-toplevel');
if (!root || realpathSync(root) !== realpathSync('.')) {
  console.warn('No Git repository at this project root. After git init, run npm run protect.');
} else if (git('config', '--get', 'core.hooksPath')) {
  console.warn('Custom Git hooks preserved. Add the checks described in the README to your existing hooks.');
} else {
  const dir = git('rev-parse', '--git-path', 'hooks');
  mkdirSync(dir, { recursive: true });
  for (const hook of ['pre-commit', 'pre-push']) {
    const path = join(dir, hook);
    const script = `#!/bin/sh\nexec node scripts/check-secrets.js --${hook}\n`;
    if (!existsSync(path)) writeFileSync(path, script, { flag: 'wx', mode: 0o755 });
    if (readFileSync(path, 'utf8') !== script) {
      console.warn(`Existing ${hook} hook preserved. Add the secret check manually as described in the README.`);
    } else {
      console.log(`Git ${hook} secret check installed.`);
    }
  }
}
