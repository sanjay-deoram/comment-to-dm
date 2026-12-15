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

![The demo with five automations using design and the preview for the typography Reel](docs/dashboard.png)

## Try it locally

Install Node.js 22.19+ (Node 24 LTS recommended) and npm. Clone this repository or unzip the source, open the project directory and start the demo.

```sh
npm ci
npm run dev
```

Open the local address Wrangler prints, usually <http://127.0.0.1:8787>. Click through the five example automations and try `DESIGN!`, `design 🙌` and `redesign`.

To try an existing video, open **Posts & Reels** and click **Load older posts**. Choose **Comment “link” for my Figma starter kit**, enter `link` as the keyword and `https://example.com/figma` as the resource. Click **Create automation** and try `LINK!` in the preview.

**The demo cannot send messages or connect an Instagram account.** Its links are placeholders. Edits stay in local Wrangler storage. A live deployment starts empty.

## Go live

You need a Cloudflare account, a Meta developer account, and a public Instagram professional account you own or manage. This setup uses [Instagram Login](https://developers.facebook.com/documentation/instagram-platform/overview). You can use it without linking a Facebook Page.

### 1. Deploy your own copy

After `npm ci`, run the following in the project directory.

```sh
npm run setup
npx wrangler login
npm run deploy
```

1. Setup generates a private, Git-ignored `.secrets.json`. Save a backup in your password manager. Re-running setup preserves the file.
2. Sign in to Cloudflare when prompted and allow Wrangler to deploy. If you already have a Worker called `comment-to-dm`, give this copy a unique `name` in [wrangler.jsonc](wrangler.jsonc) first.
3. Open the HTTPS `workers.dev` address printed by Wrangler. Sign in with `ADMIN_KEY` from your local file. Keep the keys private. The deploy command uploads them as encrypted Worker secrets.

The Worker includes the dashboard, a scheduled check and a SQLite-backed Durable Object for storage and delivery. Cloudflare creates the storage on deployment. Your computer can go offline.

### 2. Connect Instagram

1. In [Meta for Developers](https://developers.facebook.com/apps/), create a business app with the Instagram use case for managing messages and content. Choose **API setup with Instagram Login**. Follow [Meta’s app creation guide](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app) if the dashboard labels differ.
2. Enable `instagram_business_basic` and `instagram_business_manage_comments`. Meta currently lists these for [comment moderation](https://developers.facebook.com/documentation/instagram-platform/comment-moderation) and [comment-triggered private replies](https://developers.facebook.com/documentation/instagram-platform/private-replies) with Instagram Login. This app does not read your inbox or send follow-up campaigns.
3. Under **Generate access tokens**, add your public Business or Creator account. Accept the tester invite in Instagram if prompted. Click **Generate token**, sign in and copy the [long-lived Instagram user token](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started). Use a freshly generated token.
4. In your deployed dashboard, select **Connect Instagram** and paste the token. The Worker looks up your username and account ID. Confirm the username before enabling any automations.

Meta documents Standard Access for professional accounts you manage and add to your app. App mode, permissions and review status can affect access to real commenters. Follow any live-mode or review requirements shown in your Meta dashboard. Each creator should use their own app and deployment. Serving unrelated accounts from a shared app requires [Advanced Access and review](https://developers.facebook.com/documentation/instagram-platform/overview).

### 3. Choose an existing or newly published video

![Posts and Reels gallery with five configured videos and one ready for a new automation](docs/posts-and-reels.png)

1. Open **Posts & Reels** or **New automation**. Use **Load older posts** to browse back, or **Refresh** after publishing. Search loaded posts by caption, Instagram URL or numeric media ID. If you know the media ID, **Enter media ID** also works.
2. Click a video. The editor opens with that post selected. A video with an automation opens its existing rule for editing.
3. Enter the keyword, such as `link`, and an HTTPS resource link. Test the link in a signed-out window first. The app appends it to the private message. Leave the public reply blank for DM-only delivery.
4. Leave **Active for new comments** checked. By default, only comments from activation onward qualify. To include earlier requests, check **Also reply to matches from the past 7 days** when creating the rule. This can send real DMs and public replies to past commenters on that post. [Instagram’s seven-day window](https://developers.facebook.com/documentation/instagram-platform/private-replies) starts with each comment, regardless of the age of the video.
5. Save and check the preview. From a second Instagram account, leave a new top-level comment. Check the DM or message requests, the public reply and **Activity**. The connected account’s own comments are ignored.
6. Repeat for each video with its own resource. Test a second Reel using the same keyword and an account outside the app’s tester roles to verify routing and production permissions.

**Timing.** The default schedule reads one page of comments per minute, rotating across active posts. Five quiet posts get checked about once every five minutes. Additional pages, usage limits and delivery queues can add time. [Instagram returns at most 50 comments per page](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-media/comments). For a high-volume launch, use webhooks if your app qualifies.

## Optional faster delivery with webhooks

Meta’s [webhook setup guide](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup) requires a live app, Advanced Access for comment notifications, and business verification for production. Scheduled checks work independently of webhook setup.

1. Run `npx wrangler secret put META_APP_SECRET` and enter the Meta App Secret used to sign webhook requests. Keep it separate from your access token and admin key.
2. In the Instagram webhook settings, use `https://<your-worker-host>/webhook` as the callback and `WEBHOOK_VERIFY_TOKEN` from `.secrets.json` as the verify token. Choose the **comments** field with values included.
3. Reload the deployed dashboard. Open your account menu and click **Subscribe account**. This enables notifications for the connected Instagram account using `/subscribed_apps`.
4. Leave a new matching comment and check the last event time in the account menu. Meta’s sample events may have a different account ID and will be ignored.

The Worker verifies the raw request’s SHA-256 signature. Polling continues as a fallback. Both paths share the same durable comment ID record.

## Costs and limits

There is **no monthly contact limit in this app**, subscription to a chatbot service or AI inference bill. This is a focused keyword responder. [Manychat’s pricing](https://manychat.com/pricing) counts active contacts. Here you use your own Meta and Cloudflare quotas.

- [Meta’s private reply rules](https://developers.facebook.com/documentation/instagram-platform/private-replies) allow one initial private reply per eligible comment within seven days for posts and Reels. Non-followers may receive it in Requests. No further automated messages are sent.
- [Meta’s published rate limits](https://developers.facebook.com/docs/graph-api/overview/rate-limiting) list 750 private replies per hour per professional account for posts and Reels. The queue spaces DM attempts at least five seconds apart. Other API, account and anti-spam limits can reduce throughput.
- [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) currently includes 100,000 Worker requests per day. [Durable Objects Free](https://developers.cloudflare.com/durable-objects/platform/pricing/) has separate limits including 100,000 requests, 5 million rows read and 100,000 rows written per day. A single match uses several operations. Exceeding a free allowance can interrupt processing. Check actual usage before large campaigns.

## Delivery and privacy

- Each post has one keyword or phrase. Matching ignores case, surrounding punctuation, emoji and repeated whitespace. Extra words do not match. Choose a distinct opt-in phrase. For example, `design` matches `Design!` and skips `redesign` and `no design`.
- A new active rule can optionally include recent matches in its first scan. Resuming a paused rule or changing its keyword starts fresh. The app skips nested replies, self-comments, missing author IDs and comments marked hidden. It uses the Instagram timestamp when available and the notification time for webhooks without a comment timestamp.
- Each distinct matching comment can trigger a reply. Replayed events for the same comment are ignored. Pausing or deleting a rule cancels queued work for that post. Requests already sent to Instagram cannot be recalled. Editing a link leaves previously queued messages unchanged.
- A successful send means Meta accepted the request. It does not confirm that the recipient read it. The app retries explicit transient errors up to five times and pauses on rate limits. A public reply retry never repeats a confirmed DM. If Activity says **unknown**, check Instagram manually before replying.
- The Worker stores the Instagram token encrypted with AES-GCM using `TOKEN_KEY`. The dashboard uses a signed, seven-day HttpOnly session cookie. The Worker keeps rules, counters, comment IDs, delivery state and outgoing message snapshots. It does not save commenters’ handles, their comment text or a contact list. Daily cleanup removes completed jobs older than eight days.
- Dashboard tokens normally last 60 days. The Worker attempts [token renewal](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) after two days and then every 30 days. If Instagram revokes the token, reconnect the same account from the account menu. Keep `TOKEN_KEY` unchanged on updates.
- Do not share `.secrets.json`, local Wrangler data, tokens or an authenticated session. Never set `DEMO=true` on a public deployment. When retiring a deployment, pause rules, revoke the token in Meta, remove any webhook subscription and remove the Worker and its stored data in Cloudflare.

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
