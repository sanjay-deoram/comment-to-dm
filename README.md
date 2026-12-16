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

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up), a free [Meta developer account](https://developers.facebook.com/) and an Instagram **Business or Creator** account. Switching to one is free: in Instagram, open Settings → Account type and tools → Switch to professional account.

### 1. Deploy with one command

```sh
npm ci
npm run go-live
```

This takes about two minutes and:

1. Creates your private keys **outside the repository** and prints where they are. Back that file up in your password manager.
2. Opens Cloudflare in your browser to sign in, if you aren't signed in already.
3. Deploys your copy and uploads the keys as [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/).
4. Copies your **admin key** to the clipboard and opens your dashboard.

Paste the admin key to sign in, then clear your clipboard. The admin key is the password for your dashboard, which lives on a public `workers.dev` address. If you sign out later, run `npm run copy-admin` to copy it again.

If your Cloudflare account already has a Worker called `comment-to-dm`, change `name` in [wrangler.jsonc](wrangler.jsonc) first. Run `npm run go-live` again any time to deploy updates. It reuses your existing keys.

### 2. Connect Instagram

Until Instagram is connected, the dashboard shows this checklist. The walkthrough below follows the same steps, with the Meta screens you'll see along the way.

![Connect your Instagram checklist in the dashboard](docs/images/setup-checklist.png)

You'll use two Instagram accounts:

| Account | Role | Account type |
| --- | --- | --- |
| **Your creator account**, the one posting the videos | Gets connected to the dashboard and sends the DMs | Must be **Business or Creator** |
| **A second account** for testing | Leaves test comments and receives the DM | Any type: personal, Creator or Business |

#### Step 1: Create a Meta app

1. Open [Meta for Developers → Create app](https://developers.facebook.com/apps/creation/).
2. Choose the **Manage messaging & content on Instagram** use case.
3. When asked **"Which business portfolio do you want to connect to this app?"**, choose **I don't want to connect a business portfolio yet**. You only need a verified portfolio to access other people's accounts, publish the app widely, or use webhooks. A single creator managing their own account doesn't need one.

#### Step 2: Make both accounts Instagram Testers

While your app is in development mode, Meta only lets it work with accounts that have a role on the app.

1. In your app, go to **App roles → Roles → Add People**.
2. Choose **Instagram Tester**, the last option under *Additional roles for this app*. Don't pick the plain *Tester* role.

   ![Add people dialog listing roles, with Instagram Tester at the bottom](docs/images/meta-instagram-tester.png)

3. Enter your creator account's Instagram username and click **Add**. Repeat for your second test account.
4. Accept each invite while signed in to **that** account on the Instagram **website**. The invites don't appear in the mobile app. Go to **[instagram.com/accounts/manage_access](https://www.instagram.com/accounts/manage_access/)**, open the **Tester invites** tab and click **Accept**. If nothing is listed, wait a few minutes, refresh, and check under **App roles → Roles** that the username is spelled correctly and shows as *Pending*.

#### Step 3: Generate a token

1. In your app, open **Use cases**, then **Customize** next to *Manage messaging & content on Instagram*.
2. In the left column, open **API setup with Unified login**. Older apps call it *API setup with Instagram Login*. Don't use *API setup with Facebook login*.

   ![Customize use case page with the API setup options in the left column](docs/images/meta-use-case.png)

3. **Skip "1. Configure your app".** It sets up a login page this project doesn't use. Leave the redirect URL empty and don't create a configuration.
4. Open **2. Generate access tokens**, click **Add account** and sign in as your **creator** account.
5. Click **Generate token**, approve the permissions, tick **I understand** and copy the token. Meta shows it only once. If you lose it, click **Generate token** again.

   ![Unified login page: skip step 1 and use step 2, Generate access tokens](docs/images/meta-unified-login.png)

Unified login issues a **system-user token** that starts with `EAA` and never expires. Older Instagram Login apps issue a token starting with `IG`, which the Worker renews automatically. Both work.

#### Step 4: Connect

Paste the token into the last step of the checklist and click **Connect**. Your username appears in the top right. The token is encrypted before it's stored and never shown again, and connecting sends nothing.

Never paste the token into chats, issues, screenshots, the terminal or the repository.

Meta documents Standard Access for professional accounts you manage and add to your app. App mode, permissions and review status can affect access to real commenters. Follow any live-mode or review requirements shown in your Meta dashboard. Each creator should use their own app and deployment. Serving unrelated accounts from a shared app requires [Advanced Access and review](https://developers.facebook.com/documentation/instagram-platform/overview).

<details>
<summary><strong>Advanced: Facebook Page tokens, or keeping the token out of the browser</strong></summary>

If you already have a Meta app that uses **Facebook Login**, with your Instagram account linked to a Facebook Page, you can use a Page access token instead. It starts with `EAA` and needs `instagram_basic`, `instagram_manage_comments`, `instagram_manage_messages`, `pages_show_list` and `pages_read_engagement`. Grant only these. A Page token made from a long-lived user token does not expire.

Either token type can be stored as a Cloudflare secret instead of being pasted into the dashboard:

```sh
npx wrangler secret put INSTAGRAM_ACCESS_TOKEN   # paste at the hidden prompt
```

Within a minute, the scheduled check connects the account and encrypts the token into the workspace. The app works out the Page ID and Instagram account ID from the token. Subscribing to webhooks from the dashboard needs an Instagram Login token. Scheduled checks work with both.

</details>

#### What the DM looks like

The DM is your **Private message**, followed by the **Resource link** on its own line. Resource link is required. Saving without one shows *"Enter a full HTTPS resource link without spaces."*

To send **several links**, put the main one in **Resource link** and write the others into **Private message**. The DM is limited to about 1,000 characters. Instagram may show a preview card for a link, but that's up to Instagram. For lots of resources, a single page that lists them all, such as Notion or a link-in-bio page, keeps the DM short.

![Two example DMs: one with a single resource link, one with several links in the message](docs/images/dm-preview.png)

#### Run a controlled first test

1. In **Posts & Reels**, select an existing video. Use a temporary keyword such as `link-test-8472` and a safe HTTPS link you control. For a private first test, clear **Public reply**. Leave **Also reply to matches from the past 7 days** off.
2. Keep the rule active and save. The preview checks the keyword locally. An active rule will respond to anyone who actually posts that keyword.
3. From another Instagram account, post the temporary keyword as a **new top-level comment**. Use an account with an accepted tester role if your app is in development. The connected creator’s own comments are ignored.
4. Allow a couple of minutes for one active video, then refresh **Activity**. Check the other account’s inbox and message requests. On a new deployment, [Cloudflare can take up to 15 minutes to activate the schedule](https://developers.cloudflare.com/workers/configuration/cron-triggers/). The preview alone cannot verify delivery.
5. To test public confirmation, add the reply and post a fresh test comment. That reply will be public. Once satisfied, change the keyword to `link` and verify the final resource, or pause the rule. Webhooks are optional for this test.

#### Troubleshooting

| What you see | What to do |
| --- | --- |
| *"Which business portfolio do you want to connect?"* when creating the app | Choose **I don't want to connect a business portfolio yet**. |
| You can't find where to generate a token | **Use cases → Customize → API setup with Unified login** (or *Instagram Login*), then **2. Generate access tokens**. Skip step 1. |
| Step 2 asks for the Instagram Tester role | **App roles → Roles → Add People → Instagram Tester**, then accept on the Instagram website. |
| A tester invite doesn't show in Instagram | Use the **website**, signed in as the invited account: [instagram.com/accounts/manage_access](https://www.instagram.com/accounts/manage_access/) → **Tester invites** tab. |
| *"Check the account, post and permissions (code 100)"* when connecting | Update to the latest version (`git pull`, then `npm run go-live`). Older versions didn't recognise Unified login tokens. |
| *"…invalid or expired…"* | Click **Generate token** again and paste the new token. |
| *"…isn't a Business or Creator account"* | In Instagram: Settings → Account type and tools → Switch to professional account. Then generate a new token. |
| *"Copy only the token…"* | Paste just the token, without a label like `TOKEN=` and without quotes or spaces. |
| The test comment gets no DM | Use a **new top-level comment**, not a reply, posted after you created the automation. It must come from a tester account (while in development mode), not from the creator account. Wait 1–2 minutes, check **Message requests**, and look at **Activity**. |
| Real followers get no DM | Your Meta app is probably still in **development mode**. See below. |

#### Going live for your real followers

In development mode, DMs only reach accounts with a role on your app. That's why the test account works. When your test works:

1. In the Meta app dashboard, open **App settings → Basic** and fill in:
   - **Privacy policy URL:** `https://<your-worker>.workers.dev/privacy`. Every deployment includes this page. Edit [public/privacy.html](public/privacy.html) if you want to change the wording.
   - **User data deletion:** choose *Data deletion instructions URL* and use `https://<your-worker>.workers.dev/privacy#deletion`.
   - **Category** and **App icon** (1024×1024), if Meta marks them as required.

   Click **Save changes**.
2. Switch **App mode** from *Development* to **Live** at the top of the dashboard. If Meta lists anything still missing, complete it and try again.
3. Comment the keyword from an account **without** a role on the app to confirm it works for everyone. If it doesn't, check your app's **Required actions** for App Review or Advanced Access requests and follow the prompt.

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
2. In the Instagram webhook settings, use `https://<your-worker-host>/webhook` as the callback and `WEBHOOK_VERIFY_TOKEN` from your private Worker key file as the verify token. Choose the **comments** field with values included.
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
