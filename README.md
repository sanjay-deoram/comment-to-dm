# comment-to-dm

Send a different resource for each Instagram Reel or post, even when every caption says **“Comment DESIGN and I’ll DM you the playbook.”**

Each creator runs a private copy for one Instagram Business or Creator account. A matching top-level comment triggers one DM containing the resource link. Once Instagram accepts the DM, the app can reply publicly with “Sent! Check your DMs and message requests.”

| Reel | Comment | Resource sent privately |
| --- | --- | --- |
| Typography essentials | design | Typography playbook |
| Building a color palette | design | Color playbook |
| Layout & grids | design | Grid templates |
| Brand identity basics | design | Brand workbook |
| Designing with motion | design | Motion guide |

The Instagram media ID selects the automation. The keyword then determines whether to send. A person can request all five resources. One deployment handles multiple posts, and you can change the rules without redeploying.

**Already published a video asking people to comment “link”?** Pick it in **Posts & Reels** and add the automation. You can use the same process for each new video after publishing.

[System design guide](docs/system-design.md) · [Interactive architecture](docs/instagram-architecture.html) · [Five-Reel routing demo](docs/comment-routing.html). Open the HTML files locally in a browser to use the interactive controls.

![A live automation for a Reel with its stats, a matched test comment, the Instagram DM preview and the public reply](docs/dashboard.png)

## Try it locally

Install Node.js 22.19+ (Node 24 LTS recommended) and npm. Clone this repository or unzip the source, open the project directory and start the demo.

```sh
npm ci
npm run dev
```

Open the local address Wrangler prints, usually <http://127.0.0.1:8787>. Click through the five example automations and try `DESIGN!`, `design 🙌` and `redesign`.

To try an existing video, open **Posts & Reels** and choose **Comment “link” for my Figma starter kit**, enter `link` as the keyword and `https://example.com/figma` as the resource. Click **Create automation** and try `LINK!` in the preview.

**The demo cannot send messages or connect an Instagram account.** Its links are placeholders. Edits stay in local Wrangler storage. A live deployment starts empty.

## Go live

**👉 Follow the [step-by-step setup guide](docs/setup-guide.md).** It has screenshots of every Meta screen and fixes for the common snags. It takes about 20 minutes and is free.

The short version:

```sh
npm ci
npm run go-live      # creates keys, signs in to Cloudflare, deploys, opens your dashboard
```

1. Sign in to the dashboard with the admin key, which `go-live` copies to your clipboard.
2. Create a Meta app with the **Manage messaging & content on Instagram** use case. Skip the business portfolio.
3. Add your creator account and a test account as **Instagram Testers**, then accept the invites on instagram.com.
4. Open **Use cases → Customize → API setup with Unified login → Generate access tokens**, generate a token and paste it into the dashboard.
5. Pick a Reel, add a keyword and link, and comment from your test account.
6. Add `https://<your-worker>.workers.dev/privacy` as your privacy policy URL in Meta, then **Publish** the app so all followers get DMs.

Meta documents Standard Access for professional accounts you manage and add to your app. App mode, permissions and review status can affect access to real commenters. Each creator should use their own app and deployment. Serving unrelated accounts from a shared app requires [Advanced Access and review](https://developers.facebook.com/documentation/instagram-platform/overview).

<details>
<summary><strong>Advanced: Facebook Page tokens, or keeping the token out of the browser</strong></summary>

If you already have a Meta app that uses **Facebook Login**, with your Instagram account linked to a Facebook Page, you can use a Page access token instead. It starts with `EAA` and needs `instagram_basic`, `instagram_manage_comments`, `instagram_manage_messages`, `pages_show_list` and `pages_read_engagement`. Grant only these. A Page token made from a long-lived user token does not expire.

Either token type can be stored as a Cloudflare secret instead of being pasted into the dashboard:

```sh
npx wrangler secret put INSTAGRAM_ACCESS_TOKEN   # paste at the hidden prompt
```

Within a minute, the scheduled check connects the account and encrypts the token into the workspace. The app works out the Page ID and Instagram account ID from the token. Subscribing to webhooks from the dashboard needs an Instagram Login token. Scheduled checks work with both.

</details>

### Adding automations to existing or new videos

![Posts and Reels: a searchable grid of Reels with thumbnails, views, likes and comments, three with automations and the rest ready for one](docs/posts-and-reels.png)

1. Open **Posts & Reels** or **New automation**. Posts show 20 to a page, newest first. Use the page numbers below the grid to go back in time, or **Refresh** after publishing. Search covers every post by caption, Instagram URL or numeric media ID. If you know the media ID, **Enter media ID** also works.
2. Click a video. The editor opens with that post selected. A video with an automation opens its existing rule for editing.
3. Enter the keyword, such as `link`, and an HTTPS resource link. Test the link in a signed-out window first. The app appends it to the private message. Leave the public reply blank for DM-only delivery.
4. Leave **Active for new comments** checked. By default, only comments from activation onward qualify. To include earlier requests, check **Also reply to matches from the past 7 days** when creating the rule. This can send real DMs and public replies to past commenters on that post. [Instagram’s seven-day window](https://developers.facebook.com/documentation/instagram-platform/private-replies) starts with each comment, regardless of the age of the video.
5. Save and check the preview. From a second Instagram account, leave a new top-level comment. Check the DM or message requests, the public reply and **Activity**. The connected account’s own comments are ignored.
6. Repeat for each video with its own resource. Test a second Reel using the same keyword and an account outside the app’s tester roles to verify routing and production permissions.

**Activity** lists the 20 latest matched comments with each one's DM and public reply status. Search it by post name, comment ID or status, such as `failed`.

![Activity: the latest matched comments on a Reel with post stats and their delivery status](docs/activity.png)

**Timing.** The default schedule reads one page of comments per minute, rotating across active posts. Five quiet posts get checked about once every five minutes. Additional pages, usage limits and delivery queues can add time. [Instagram returns at most 50 comments per page](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-media/comments). For a high-volume launch, use webhooks if your app qualifies.

## Optional faster delivery with webhooks

Meta’s [webhook setup guide](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup) requires a live app, Advanced Access for comment notifications, and business verification for production. Scheduled checks work independently of webhook setup.

1. Run `npx wrangler secret put META_APP_SECRET` and enter the Meta App Secret used to sign webhook requests. Keep it separate from your access token and admin key.
2. In the Instagram webhook settings, use `https://<your-worker-host>/webhook` as the callback and `WEBHOOK_VERIFY_TOKEN` from your private Worker key file as the verify token. Choose the **comments** field with values included.
3. Reload the deployed dashboard. Open your account menu and click **Subscribe account**. This enables notifications for the connected Instagram account using `/subscribed_apps`.
4. Leave a new matching comment and check the last event time in the account menu. Meta’s sample events may have a different account ID and will be ignored.

The Worker verifies the raw request’s SHA-256 signature. Polling continues as a fallback. Both paths share the same durable comment ID record.

## Costs and limits

There is **no monthly contact limit in this app**, subscription to a chatbot service or AI inference bill. This is a focused keyword responder. [Manychat’s pricing](https://manychat.com/pricing) counts active contacts. Here you use your own Meta and Cloudflare quotas.

- [Meta’s private reply rules](https://developers.facebook.com/documentation/instagram-platform/private-replies) allow one initial private reply per eligible comment within seven days for posts and Reels. Non-followers may receive it in Requests. No further automated messages are sent.
- [Meta’s published rate limits](https://developers.facebook.com/docs/graph-api/overview/rate-limiting) list 750 private replies per hour per professional account for posts and Reels. The queue spaces DM attempts at least five seconds apart. Other API, account and anti-spam limits can reduce throughput.
- Cloudflare’s Free plan is enough for one Instagram account with normal comment volume. See the next section.

### Cloudflare Free plan

The every-minute schedule runs on [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects Free](https://developers.cloudflare.com/durable-objects/platform/pricing/). The Durable Object uses SQLite storage, which the Free plan requires. Limits change, so check the linked pricing pages.

| Free limit | This app’s typical use |
| --- | --- |
| 5 Cron Triggers per account | 1 |
| 100,000 Worker requests per day | About 1,440 from the schedule, plus dashboard and webhook requests |
| 10 ms CPU per invocation | A few SQLite queries, token decryption and up to 50 comments per check. Time spent waiting on Instagram does not count. |
| 50 subrequests per invocation | About 1 Instagram call per check and up to 2 per delivery (DM and optional public reply) |
| 100,000 Durable Object requests per day | About 1,440 checks plus one alarm per delivery. DMs are spaced at least five seconds apart, so at most about 720 per hour. |
| 13,000 GB-s Durable Object duration per day | A few hundred GB-s at one check per minute |
| 5 million rows read and 100,000 rows written per day | A few thousand writes for checks, plus several per matched comment |
| 5 GB storage | Small. Finished jobs are deleted after eight days. |

When a daily allowance runs out, requests fail until it resets at 00:00 UTC. Comments stay on Instagram and polling resumes from its saved cursor, so later DMs are delayed rather than lost, within Meta’s seven-day reply window. A check that exceeds its CPU limit fails alone, and the next one retries. Cron runs are best effort and can start a few seconds late.

Watch usage under **Workers & Pages → comment-to-dm → Metrics** in the Cloudflare dashboard, or stream runs with `npx wrangler tail`. If you see CPU limit errors, approach a daily allowance or plan a high-volume launch, upgrade to [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) at $5 per month.

## Delivery and privacy

- Each post has one keyword or phrase. Matching ignores case, surrounding punctuation, emoji and repeated whitespace. Extra words do not match. Choose a distinct opt-in phrase. For example, `design` matches `Design!` and skips `redesign` and `no design`.
- A new active rule can optionally include recent matches in its first scan. Resuming a paused rule or changing its keyword starts fresh. The app skips nested replies, self-comments, missing author IDs and comments marked hidden. It uses the Instagram timestamp when available and the notification time for webhooks without a comment timestamp.
- Each distinct matching comment can trigger a reply. Replayed events for the same comment are ignored. Pausing or deleting a rule cancels queued work for that post. Requests already sent to Instagram cannot be recalled. Editing a link leaves previously queued messages unchanged.
- A successful send means Meta accepted the request. It does not confirm that the recipient read it. The app retries explicit transient errors up to five times and pauses on rate limits. A public reply retry never repeats a confirmed DM. If Activity says **unknown**, check Instagram manually before replying.
- The Worker stores the Instagram token encrypted with AES-GCM using `TOKEN_KEY`. The dashboard uses a signed, seven-day HttpOnly session cookie. The Worker keeps rules, counters, comment IDs, delivery state and outgoing message snapshots. It does not save commenters’ handles, their comment text or a contact list. Daily cleanup removes completed jobs older than eight days.
- Dashboard tokens normally last 60 days. The Worker attempts [token renewal](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) after two days and then every 30 days. If Instagram revokes the token, reconnect the same account from the account menu. Keep `TOKEN_KEY` unchanged on updates.
- Never set `DEMO=true` on a public deployment. When retiring a deployment, pause rules, revoke the token in Meta, remove any webhook subscription and remove the Worker and its stored data in Cloudflare.

## Protecting your keys

- **Storage.** The generated file lives under `~/.config/comment-to-dm/<checkout-id>/secrets.json`. It contains plaintext Worker keys with owner-only permissions on macOS and Linux. Setup derives the ID from the checkout’s absolute path. Running setup again in the same place preserves the keys. Your Instagram token belongs only in the dashboard or the `INSTAGRAM_ACCESS_TOKEN` Worker secret. Never share the private file, Wrangler state, clipboard contents or a signed-in session.
- **Moving or upgrading.** Preserve the original `TOKEN_KEY` to decrypt the stored Instagram token. If you move the project, run `npm run deploy -- --dry-run` to locate the expected file and restore your private backup before deploying. If you have a legacy `.secrets.json`, setup stops and prints the destination. Move the file there privately, keep permissions at `0600` on macOS/Linux and run setup again.
- **Git.** Run `npm run protect` in each clone, or run `npm run setup` to install the same checks. The pre-commit hook scans the index. The pre-push hook checks outgoing commits and their ancestors, including earlier versions of deleted files. Run `npm run check:secrets` to scan the index and all local refs yourself. Custom hooks are preserved. If you have them, integrate `node scripts/check-secrets.js --pre-commit` and `node scripts/check-secrets.js --pre-push` into the respective hooks, passing Git’s original stdin to the pre-push check.
- **Limits.** These local checks look for sensitive filenames, generated keys and common credential patterns. They can miss secrets or be bypassed. Review staged changes privately and enable [GitHub push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/work-with-leak-prevention/push-protection-on-the-command-line) where available. Share a clean `git archive` after checking the committed files. The dashboard’s [asset allowlist](public/.assetsignore) limits what Wrangler serves publicly.
- **If a credential is exposed**, [revoke or rotate it immediately](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Deleting it in a later commit leaves it in history. For an exposed Instagram token, revoke it in Meta and reconnect with a fresh token. For an exposed Worker key file, replace the affected keys, redeploy and reconnect Instagram if the encryption key changed.

## Maintenance

Run `npm ci`, `npm test` and `npm run check` after pulling changes. The tests use local SQLite and the Workers runtime with mocked Instagram requests. The check bundles a deployment without publishing. Deploy updates with `npm run deploy` and the **original** secret file. If moving machines, restore the file before deploying.

| Symptom | What to check |
| --- | --- |
| No new matches | Check the rule’s last check time, the media ID, activation time and keyword. Try a new comment from another account. |
| No posts or permissions error | Check Instagram Login, the account’s tester role, granted permissions, app mode and token type. |
| DM sent, reply failed | Inspect Activity. Check comment visibility and moderation permissions before replying manually. |
| No webhook events | Verify the callback, signing secret, Advanced Access, field subscription and account subscription. Scheduled checks continue. |
| Lost admin key | Restore your private backup or generate a new random `ADMIN_KEY` in the file and redeploy. Preserve `TOKEN_KEY`. |

The project targets Instagram Graph API `v27.0`. The version and schedule are in [wrangler.jsonc](wrangler.jsonc). The frontend is plain JavaScript and CSS. There are no production npm dependencies.

[MIT license](LICENSE)
