# How comment-to-dm works

A creator runs one Cloudflare Worker for one Instagram professional account. The dashboard ties each automation to a published post’s **media ID**. The **keyword** decides if a comment qualifies, and the **comment ID** makes duplicate notifications safe to process.

| Interactive guide | What to try |
| --- | --- |
| [Comment routing](comment-routing.html) | Keep `DESIGN!` in the input and switch between five Reels. Try a duplicate event or a rejected DM. |
| [Technical architecture](instagram-architecture.html) | Follow a poll or webhook through the Worker, inspect the SQLite tables, then trace a retry or timeout. |

Both HTML files work offline. If your repository viewer shows source code, open the local copies in a browser. The examples use simulated data and never send messages.

## Attaching an automation to a video

Open **Posts & Reels** in the [dashboard](../README.md#try-it-locally). Scroll down for an existing Reel, search for it, or click **Refresh** after publishing a new one. Search covers every post, not just the ones on screen. Selecting a card opens the editor with its media ID fixed. If the post already has an automation, the editor opens that rule.

1. The workspace keeps an index of the account’s posts in its SQLite database: caption, type, date, permalink, thumbnail, likes and comments. It walks Instagram’s media list 100 posts per request in the background (up to 20 pages after the picker opens, then 3 per minute from the cron) until it reaches the oldest post. It checks the newest page when the picker opens (at most once a minute), on **Refresh**, and every ten minutes. A full pass repeats weekly and removes deleted posts.
2. The dashboard calls `GET /api/media?q=…&after=…`. The Worker answers from the index, 24 posts at a time, newest first. `q` matches the caption, a pasted post or Reel URL, or a media ID. `after` is the last post’s date and ID. The response says whether indexing is still running, so the dashboard can say so and check again. Instagram image links expire. A thumbnail that fails to load calls `GET /api/thumbnail?media=…` once for a fresh link.
3. Activity works the same way: `GET /api/activity?q=…&before=…` returns 30 matches at a time, searchable by post name, comment ID or status.
4. Saving calls `POST /api/rules`. The workspace validates the keyword, HTTPS resource URL and message size. It stores the rule under the selected media ID. A second create for that ID returns HTTP 409.
5. Each new video needs its own rule after publication. A new post never inherits another post’s link. The gallery can be closed once the rule is saved.

### Example with a previously published Reel

The Figma starter kit Reel in the local demo has media ID `18007`. Pick it and enter `link` with `https://example.com/figma`. If a viewer comments `LINK!` today, the app looks up `18007`, matches `link`, and sends the starter kit link privately. After Instagram confirms the DM, the app can post “Sent! Check your DMs and message requests.”

**The comment’s age determines eligibility.** A Reel published years ago can still receive a qualifying comment today. [Meta allows one initial private reply per eligible comment within seven days](https://developers.facebook.com/documentation/instagram-platform/private-replies).

| When the viewer commented | Default rule | New active rule with **Also reply to matches from the past 7 days** |
| --- | --- | --- |
| After activation | Eligible | Eligible |
| Three days before activation | Skipped | Eligible while still inside the window |
| Seven or more days ago | Skipped | Skipped |

The optional first scan may span multiple pages. The app checks the deadline again before delivery, so a match near the cutoff can expire in the queue. Resuming a rule or changing its keyword starts from the time of that change. Loading older **posts** alone never sends messages.

### Example with five identical keywords

[![One keyword routes to five different playbooks according to the selected Reel](comment-routing.png)](comment-routing.html)

If the same viewer writes `design` on the typography Reel (`18001`) and the grids Reel (`18003`), the two distinct comments produce separate jobs for `/typography` and `/grids`. A second notification about the grids comment reuses its comment ID and adds no job. The [shared matcher](../public/match.js) accepts `DESIGN!` and `design 🙌` but skips `redesign` and `no design`.

## Technical architecture

[![Cloudflare Worker, account Durable Object, SQLite tables and Instagram API calls](instagram-architecture.png)](instagram-architecture.html)

The [Worker](../src/index.js) serves the dashboard and routes authenticated API requests, scheduled checks and optional signed webhooks to the same [Workspace Durable Object](../src/workspace.js). The object owns the SQLite database and the alarm that drives delivery. No separate database or queue service is required.

| Entry point | Responsibility |
| --- | --- |
| Dashboard `/api/*` | Check the signed session and validate the origin on writes. List media, save rules and return activity. |
| Cron trigger every minute | Fetch one page of up to 50 comments for the least recently attempted active rule. Continue a busy post from its saved cursor on its next turn. |
| Optional `POST /webhook` | Verify the raw body’s HMAC-SHA256 signature, check the account ID and pass comment events to the same matcher. Polling continues. |
| Durable Object alarm | Read the earliest due job, check the deadline and rule status, then attempt delivery. Schedule the next alarm if work remains. |

### What the database remembers

| SQLite table | Primary key | Data |
| --- | --- | --- |
| `settings` | `key` | Account identity, AES-GCM encrypted token, refresh times and account-wide rate limits |
| `rules` | `media` | Keyword, message, link, optional public reply, activation time, scan progress and sent count |
| `jobs` | `comment` | Message snapshot, media ID, expiry, delivery status, attempt count, next due time and confirmed DM time |

The [store](../src/store.js) uses `INSERT OR IGNORE` on the comment ID so polling and webhooks can overlap. An index on `jobs(due)` selects pending work. The job holds the link that matched at enqueue time, so editing a link affects subsequent matches. Daily cleanup removes finished jobs created more than eight days ago. The database does not keep a contact list or incoming comment text.

### From comment to delivery

1. [Eligibility checks](../src/rules.js) require an active rule, a matching top-level comment from another account, a valid author and a timestamp in range. Hidden comments are skipped.
2. The [delivery loop](../src/automation.js) records `sending` and calls `POST /{owner}/messages` with `recipient.comment_id` and the private message. It spaces private attempts at least five seconds apart.
3. The [Instagram client](../src/instagram.js) requires a `message_id` before the job can proceed. The workspace records `dmAt`. If the public reply is blank, the job is complete.
4. With a configured reply, the job moves to `posting` and calls `POST /{comment}/replies`. If this step fails transiently, only the public reply retries.

| Situation | Behavior |
| --- | --- |
| Explicit transient failure | Retry up to five times with increasing delays. A rate limit pauses polling and delivery for 15 minutes. |
| Timeout or interruption during a send | Mark the outcome `unknown`. Check Instagram before replying manually to avoid a duplicate. |
| Token revoked | Pause delivery until the creator reconnects the same account. |
| Rule paused or deleted | Cancel queued work for the video. Instagram requests already sent cannot be recalled. |

For deployment, permissions and service quotas, see the [setup guide](../README.md#go-live). Run `npm test` to exercise the [delivery rules](../test/automation.test.js) and [Workers integration tests](../test/integration.test.js) with mocked Instagram responses.
