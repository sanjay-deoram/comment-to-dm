# Setup guide

Set up your own comment-to-dm, from cloning the code to your followers getting DMs. It takes about **20 minutes**, all of it free, and you only do it once.

**Before you start, you need:**

- A computer with [Node.js](https://nodejs.org/) 22.19 or newer
- A free [Cloudflare account](https://dash.cloudflare.com/sign-up)
- A [Meta for Developers](https://developers.facebook.com/) account (sign in with Facebook)
- **Two Instagram accounts:**

| Account | What it's for | Account type |
| --- | --- | --- |
| **Your creator account** | Posts the videos and sends the DMs | Must be **Business or Creator** |
| **A second account** | Leaves test comments, receives the test DM | Any type |

To make your creator account Business or Creator (it's free): Instagram app → **Settings → Account type and tools → Switch to professional account**.

---

## Step 1: Deploy your dashboard

In a terminal:

```sh
git clone https://github.com/sanjay-deoram/comment-to-dm.git
cd comment-to-dm
npm ci
npm run go-live
```

`go-live` does everything for you:

1. Creates your private keys **outside** the project folder and tells you where. Back that file up in a password manager.
2. Opens Cloudflare in your browser. Sign in and click **Allow**.
3. Deploys your dashboard to an address like `https://comment-to-dm.<you>.workers.dev`.
4. Copies your **admin key** to the clipboard and opens the dashboard.

**Paste the admin key** to sign in. It's the password for your dashboard. If you need it again later, run `npm run copy-admin`.

> If you already have a Cloudflare Worker called `comment-to-dm`, change `"name"` in `wrangler.jsonc` before running `go-live`.

Once you're signed in, the dashboard shows this checklist. The rest of this guide walks through it with pictures.

![The Connect your Instagram checklist](images/setup-checklist.png)

---

## Step 2: Create a Meta app

1. Go to **[Meta for Developers → Create app](https://developers.facebook.com/apps/creation/)**.
2. Give it any name, such as `comment-to-dm`.
3. For the use case, choose **Manage messaging & content on Instagram**.
4. When it asks **"Which business portfolio do you want to connect to this app?"**, choose:

   > ✅ **I don't want to connect a business portfolio yet.**

   You don't need one to automate your own account.
5. Finish creating the app.

---

## Step 3: Add both Instagram accounts as testers

Until your app is published in Step 7, Meta only lets it work with accounts you've added as testers.

1. In your app, go to **App roles → Roles** and click **Add People**.
2. Pick **Instagram Tester**, the last option. Don't pick the plain *Tester* role above it.

   ![Pick Instagram Tester](images/meta-instagram-tester.png)

3. Type your **creator account's** username and click **Add**.
4. Repeat for your **second account**.

**Accept the invites.** For each account:

1. On a **computer**, sign in to Instagram **as that account**. The invites don't appear in the phone app.
2. Go to **[instagram.com/accounts/manage_access](https://www.instagram.com/accounts/manage_access/)**.
3. Click the **Tester invites** tab, then **Accept**.

> Invite not showing? Wait a few minutes and refresh. Make sure you're signed in as the invited account, and that the username is spelled correctly under **App roles → Roles**.

---

## Step 4: Generate your access token

1. In your app, click **Use cases** (left menu), then **Customize** next to *Manage messaging & content on Instagram*.
2. Click **API setup with Unified login**. On older apps it's called *API setup with Instagram Login*. Don't use the *Facebook login* option.

   ![Click API setup with Unified login](images/meta-use-case.png)

3. **Skip "1. Configure your app".** You don't need it. Leave the redirect URL empty.
4. Open **2. Generate access tokens**.

   ![Skip step 1 and open Generate access tokens](images/meta-unified-login.png)

5. Click **Add account** and sign in as your **creator account**.
6. Click **Generate token** next to your account, approve the permissions, tick **I understand** and **copy the token**.

Your token starts with `EAA` (Unified login) or `IG` (older apps). Both work, and you never have to generate it again.

**Optional: views, saves and shares.** Each automation shows likes and comments for its post. To also see views, saves and shares, add the insights permission (`instagram_business_manage_insights`, or `instagram_manage_insights` for a Facebook Page token) before you generate the token. If you added it later, generate a new token and paste it in again. Without it, those three show “—”.

> 🔒 **Keep this token private.** Paste it only into your dashboard. Never put it in a chat, a GitHub issue, a screenshot or your code.

---

## Step 5: Connect

Go back to your dashboard, paste the token into the last step of the checklist and click **Connect**.

Your Instagram username appears in the top right. Connecting doesn't send any messages.

---

## Step 6: Create an automation and test it

1. Click **Posts & Reels** and pick a video. Older videos work too. Scroll down or search by caption or Instagram link to find them.
2. Fill in:

   | Field | What to enter |
   | --- | --- |
   | **Keyword** | For your first test, something unusual like `test1234`, so nobody triggers it by accident |
   | **Resource link** | The link to send, starting with `https://`. **Required.** |
   | **Private message** | The text before the link |
   | **Public reply** | Optional. A public reply to their comment, like "Sent! Check your DMs" |
   | **Also reply to matches from the past 7 days** | Leave **off** for now |

3. Click **Create automation**.
4. Sign in to Instagram as your **second account** and post `test1234` as a **new comment** on that video. Don't reply to another comment.
5. Wait **1–2 minutes**. The DM arrives in the second account's inbox or **Message requests**, and shows in the dashboard's **Activity** tab.

**Here's what the DM looks like:**

![Example DMs with one link and with several links](images/dm-preview.png)

**Want to send several links?** Put the main one in **Resource link** and type the others into **Private message**, as in the right-hand example.

When it works, change the keyword to the real one, such as `link`.

---

## Step 7: Publish so everyone gets DMs

**Right now only your two tester accounts can get DMs.** To make it work for all your followers:

1. In the left icon bar of your Meta app, click the **gear icon** (App settings) and choose **Basic**.

   ![Publish and App settings in the left icon bar](images/meta-sidebar.png)

2. Fill in these fields, using your own dashboard address:

   | Field | Value |
   | --- | --- |
   | **Privacy policy URL** | `https://comment-to-dm.<you>.workers.dev/privacy` |
   | **User data deletion** → *Data deletion instructions URL* | `https://comment-to-dm.<you>.workers.dev/privacy#deletion` |
   | **Category** | e.g. *Business and pages* |
   | **App icon** | Any 1024×1024 image, if it's marked required |

   Click **Save changes**. Your dashboard already includes the privacy policy page, so there's nothing to write.

3. Click the **Publish** icon (the box with an upward arrow) in the left icon bar. Once everything is ticked, click **Publish**. On older dashboards, flip the **App Mode** switch at the top from *Development* to **Live** instead.
4. Ask someone who **isn't** a tester to comment your keyword. If they get the DM, you're done 🎉

---

## Something not working?

| What you see | Fix |
| --- | --- |
| "Which business portfolio…?" when creating the app | Choose **I don't want to connect a business portfolio yet** |
| Can't find where to generate the token | **Use cases → Customize → API setup with Unified login → 2. Generate access tokens** |
| "Assign the Instagram Tester role" | Do [Step 3](#step-3-add-both-instagram-accounts-as-testers) first |
| Tester invite doesn't show | Use **instagram.com** on a computer, signed in as that account → [Tester invites](https://www.instagram.com/accounts/manage_access/) |
| "Check the account, post and permissions (code 100)" | You're running an old version. Run `git pull`, then `npm run go-live` |
| "…invalid or expired…" | Click **Generate token** again and paste the new one |
| "…isn't a Business or Creator account" | Switch the account type in Instagram, then generate a new token |
| "Copy only the token…" | Paste just the token, without `TOKEN=`, quotes or spaces |
| "Enter a full HTTPS resource link…" | **Resource link** is empty or doesn't start with `https://` |
| The test comment gets no DM | It must be a **new top-level comment**, posted **after** you created the automation, from your **second** account (not the creator account). Wait 2 minutes and check **Message requests** |
| Testers get DMs, but followers don't | You haven't published yet. Do [Step 7](#step-7-publish-so-everyone-gets-dms) |
| Still stuck after publishing | Check **Required actions** in Meta's top menu. Meta may ask for App Review or business verification |

**Updating later:** run `git pull` and then `npm run go-live` again. Your keys, account connection and automations are kept.
