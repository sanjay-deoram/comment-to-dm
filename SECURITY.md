# Security

Please report vulnerabilities through **Security → Report a vulnerability** on the [GitHub repository](https://github.com/sanjay-deoram/comment-to-dm/security/advisories/new). Include the affected revision, expected behavior, actual behavior, and a minimal reproduction with fake data. Keep credentials, real comments, personal data, and raw request logs out of reports and public issues.

## Running a private deployment

- Use one Cloudflare deployment and one Meta app for the professional account you manage. Anyone with the admin key can configure automations. Treat the Worker account, deployment tooling and people with deployment access as trusted.
- Use the HTTPS address printed by your own deployment. Sign in with the admin key and enter the Instagram user token only in **Connect Instagram**. The dashboard HTML is public. The production API requires a signed session except for sign-in, sign-out and the separately authenticated optional webhook.
- Back up the generated Worker keys privately. The local key file contains plaintext secrets. The deployed Worker needs the encryption key to read the stored Instagram token. Avoid logging request bodies, cookies, authorization headers or full URLs, including token refresh requests and webhook verification URLs.
- Run `npm run protect` in each clone. Review changes before running scripts or deploying, especially contributions touching the dashboard, deployment scripts, dependencies and Git hooks. Keep production credentials away from untrusted builds.
- Keep the demo on loopback. Never deploy with `DEMO=true`. Use a private test keyword and leave historical matching disabled for a first test.

## If a secret is exposed

Revoke exposed Instagram or Cloudflare credentials with the provider immediately. Rotate an exposed admin key and redeploy to invalidate existing signed sessions. If the token encryption key was compromised, revoke the Instagram token, replace the affected keys, redeploy and reconnect the same account with a fresh token. Update webhook secrets on both sides if applicable. Removing a file from Git alone does not revoke leaked credentials.

## Back up or restore your keys

The private file is stored at `~/.config/comment-to-dm/<checkout-id>/secrets.json` under your home folder. The ID comes from the full project path. Setup prints the exact location. In Finder, use **Go → Go to Folder**. On Windows paste the folder path into File Explorer. Back up the file privately in a password manager. It contains three plaintext values.

| Key | What it does |
| --- | --- |
| `ADMIN_KEY` | Opens the dashboard and signs sessions |
| `TOKEN_KEY` | Encrypts the stored Instagram token using AES-GCM |
| `WEBHOOK_VERIFY_TOKEN` | Verifies optional webhook setup |

If you move the folder or change computers, run `npm run deploy -- --dry-run` in the new location. If the file is missing, the message gives the expected path. Restore your original backup there before deploying. On macOS and Linux, keep permissions at `0600`. If you find a legacy `.secrets.json`, move it privately to the printed destination. Never overwrite an existing backup.

For a new installation, `npm run go-live` checks for an existing Worker before creating keys. If it detects one, return to the original folder. For a separate account, choose a different Worker name in [wrangler.jsonc](wrangler.jsonc) and a separate project folder. Never use newly generated keys as a shortcut for an update.

If the admin key alone is lost, restore your backup or replace only `ADMIN_KEY` with a fresh random 32-byte value encoded as 64 hexadecimal characters and redeploy. If the encryption key is lost, the old token cannot be decrypted. Revoke it and reconnect the same account after restoring access.

## Logging and source control

Keep [query string redaction](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) enabled. Webhook verification uses a URL parameter, and searches may include private information. Keep raw logs private even with redaction enabled.

The local hooks scan staged files before committing and outgoing history before pushing. `npm run check:secrets` scans the index and local refs. If you use custom hooks, add `node scripts/check-secrets.js --pre-commit` and `node scripts/check-secrets.js --pre-push` to the matching hooks, passing Git’s original standard input to the pre-push check. ZIP downloads don’t use Git hooks.

These checks cover known names and patterns and can miss credentials. Review changes, enable [GitHub push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/work-with-leak-prevention/push-protection-on-the-command-line) where available and keep private files outside [public assets](public/.assetsignore). Share only a reviewed archive of committed files.
