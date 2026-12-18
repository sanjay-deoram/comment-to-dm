# Running your dashboard

[First installation](../README.md) · [Key recovery](../SECURITY.md#back-up-or-restore-your-keys) · [How messages are delivered](system-design.md)

## Sign in again

Open the dashboard you bookmarked. In the [original project folder](../README.md#1-download-and-open-the-folder), run `npm run copy-admin`. Paste into **Admin key → Sign in** and clear your clipboard history. Sessions last seven days.

If you lost the bookmark, open [Cloudflare](https://dash.cloudflare.com/) and select **Workers & Pages → comment-to-dm**. Use your Worker’s HTTPS address.

## Update an existing dashboard

Keep the original folder in place. **Back up the original key file before updating.** Your rules and delivery history live in Cloudflare. The keys on your computer let you sign in and unlock the stored Instagram token.

1. If you downloaded a ZIP, extract the new version separately. Copy its contents into the original folder, replacing the old project files. Keep any customized Worker name or settings in [wrangler.jsonc](../wrangler.jsonc). If you used Git, review local edits and run `git pull --ff-only`.
2. Open a command window in the original folder and run each line in order. Stop if one fails.

   ```sh
   npm ci
   npm run check
   npm run deploy
   ```

3. Refresh your bookmark. Confirm the account, automations and latest check times. If your keys are missing, [restore them](../SECURITY.md#back-up-or-restore-your-keys) before deploying.

The check builds the Worker locally. The last command publishes it. For development, run `npm test` with Git installed to check SQLite, simulated Instagram requests, setup and Git hooks. The dashboard uses plain JavaScript and CSS. The Worker has no production npm dependencies.

## Try it locally

Install [Node.js](https://nodejs.org/en/download) 22.19 or newer and open the project folder. Run `npm ci`, then `npm run dev`. Open the local address printed in the terminal, usually <http://127.0.0.1:8787>. Stop the demo with **Ctrl C**.

The demo uses sample posts, stores edits locally and can’t connect to Instagram or send a DM. Try `DESIGN!` and `redesign` in **Test a comment**. A deployed dashboard starts empty.

[Dashboard example](dashboard.png) · [Posts & Reels example](posts-and-reels.png) · [Activity example](activity.png) · [DM examples](images/dm-preview.png)

## Day-to-day use

- Each post has one automation. The whole comment must match, ignoring case, surrounding punctuation, emoji and repeated spaces. For `link`, **LINK!** qualifies and **send link** does not. Add extra links in **Private message** if you want to include more than one.
- **Posts & Reels** shows 20 posts per page. Search by caption, Instagram URL or media ID. **Refresh** checks for new posts. Older ones load in the background. You can also use **Enter media ID** with a numeric ID.
- **Activity** shows the newest 20 matching comments. Search by automation name, comment ID or status, such as `failed`. If a DM succeeded but the public reply failed, only the public reply needs attention. For **unknown**, check Instagram before responding manually.
- Pausing or deleting cancels queued work. A request already sent to Instagram can still finish. Changing the resource affects future matches. Resuming or changing the keyword starts fresh.
- The app checks one page of comments per minute, rotating across active posts. Five quiet posts take about five minutes per round. Backlogs and provider limits can delay delivery. [Meta allows one initial private reply within seven days of each eligible comment](https://developers.facebook.com/documentation/instagram-platform/private-replies). The app spaces DM attempts at least five seconds apart.
- Watch **Workers & Pages → your Worker → Metrics**. Check [Workers limits and pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects limits and pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) before a high-volume launch. The [configuration](../wrangler.jsonc) sets the schedule and Graph API version.

## Instagram access and optional settings

To replace a revoked or expired token, [generate another one](../README.md#5-connect-your-main-account) for the **same account**. Click your username on the dashboard, paste it, then choose **Update token**. Pending deliveries can resume immediately. The app attempts renewal for Instagram Login tokens after two days and every 30 days thereafter. Other token types may need manual replacement.

- **Unified Login.** Follow [Meta’s token instructions](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started). Grant access to one Instagram account. Check `instagram_basic`, `instagram_manage_comments` and `instagram_manage_messages`.
- **Instagram Login.** For apps with this option, check the corresponding `instagram_business_basic`, `instagram_business_manage_comments` and messaging permissions in Meta. See [private reply permissions by login type](https://developers.facebook.com/documentation/instagram-platform/private-replies).
- **Facebook Login.** If you already use a linked Facebook Page, a Page access token also works for scheduled checks. Check Instagram access, Page read access and the applicable messaging permissions. The dashboard can’t subscribe a Page token to Instagram webhooks.
- **Optional statistics.** For views, saves and shares, add the applicable insights permission (`instagram_manage_insights` or `instagram_business_manage_insights`) and generate a new token. A dash means the metric is unavailable. Statistics can be cached for ten minutes.
- **First connection via Cloudflare.** Run `npx wrangler secret put INSTAGRAM_ACCESS_TOKEN` and paste the token at the hidden prompt. The next scheduled check tries to connect an empty workspace. After a successful connection the encrypted, stored token takes precedence. Changing this secret alone won’t reconnect an existing account.

## Optional comment webhooks

Scheduled checks work on their own. If you need faster delivery, check [Meta’s webhook requirements](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup), including the access level, app mode and verification required for comment notifications.

1. In the original folder run `npx wrangler secret put META_APP_SECRET`. Enter the app secret at the hidden prompt.
2. In Meta’s webhook setup, use your dashboard address followed by `/webhook`. For the verify token, use the value of `WEBHOOK_VERIFY_TOKEN` in your [private key file](../SECURITY.md#back-up-or-restore-your-keys). Subscribe to **comments** with values included.
3. Reload the dashboard. Click your username and **Subscribe account**. Leave a matching test comment and check the last event time in the account menu. Sample events for other accounts are ignored.

Webhook signatures are verified before processing. Scheduled checks continue and share the same comment IDs to prevent duplicates.

## Retire a deployment

Pause all automations, remove any webhook subscription and revoke the Instagram token in Meta. When you’re ready to permanently delete the workspace, remove the Worker and its stored data from Cloudflare.
