import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const key = () => randomBytes(32).toString('hex');
const secrets = { ADMIN_KEY: key(), TOKEN_KEY: key(), WEBHOOK_VERIFY_TOKEN: key() };

try {
  writeFileSync('.secrets.json', JSON.stringify(secrets, null, 2) + '\n', {
    flag: 'wx', mode: 0o600,
  });
  console.log('Created .secrets.json. Back it up privately. Use ADMIN_KEY to sign in after deployment.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Kept your existing .secrets.json. Use its ADMIN_KEY to sign in.');
}
