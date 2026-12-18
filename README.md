# Comment to DM

When someone comments **checklist** on your Instagram Reel, send them your travel checklist in a direct message (DM). Pick a different link for each post, even if you use the same keyword.

This guide takes you from a ZIP download to a real test DM. Cloudflare runs the app, so you can close your laptop afterward. One dashboard handles one Instagram account.

[Set up your dashboard](#1-download-and-open-the-folder) · [Connect Instagram](#3-create-a-meta-app) · [Test a DM](#6-set-up-one-post) · [Get help](#troubleshooting)

## Before you start

Use a computer. Keep this guide open in one tab and open the links in new tabs.

- **Your main Instagram account** sends the DMs. It needs a published post or Reel and a **Business** or **Creator** profile. To switch, open Instagram on your phone and go to **Profile → ☰ → Account type and tools → Switch to professional account**.
- **A second Instagram account** leaves the test comment. The app ignores comments from your main account.
- **[Cloudflare](https://dash.cloudflare.com/sign-up)** hosts your dashboard. Create an account and verify your email. You can start on the [free plan](https://developers.cloudflare.com/workers/platform/pricing/).
- **[Meta for Developers](https://developers.facebook.com/)** gives your dashboard permission to use Instagram. Sign in with Facebook and complete registration if asked.

> **Already have a dashboard?** Use [sign-in and update instructions](docs/maintenance.md). Keep your original folder and private keys.

## 1. Download and open the folder

1. [Download Node.js](https://nodejs.org/en/download). Choose **LTS**, then **Windows Installer (.msi)** or **macOS Installer (.pkg)**. Open the installer and accept the defaults.
2. [Download Comment to DM as a ZIP](https://github.com/sanjay-deoram/comment-to-dm/archive/refs/heads/main.zip). On GitHub you can also click **Code → Download ZIP**. You don’t need Git.
3. In **Downloads**, double-click the ZIP on Mac or right-click it and choose **Extract All** on Windows. Move the extracted folder somewhere you’ll keep it, such as **Documents**.
4. Open the folder. You should see **package.json**, **public** and **src** together. If you see another folder named **comment-to-dm-main**, open that one.

Open a command window in that folder. You’ll paste one line into it.

| On a Mac | On Windows |
| --- | --- |
| In Finder, go back one level. Right-click the folder you just opened. Choose **Services → New Terminal at Folder**. It may also appear directly in the menu. | Stay inside the folder. Click the address bar at the top of File Explorer, type `cmd` and press **Enter**. A Command Prompt window opens. |

![On Mac, choose New Terminal at Folder. On Windows, type cmd in the address bar above the files.](docs/images/open-folder.svg)

## 2. Start your dashboard and sign in

Copy this whole line, paste it into that window and press **Enter**.

```sh
npm ci && npm run go-live
```

1. Let the text scroll. If Cloudflare opens in your browser, sign in and click **Allow**. Return to the command window.
2. If asked to register a **workers.dev** address, answer **yes**. Pick a short available name and confirm. It will be part of your public web address.
3. Wait for **Your dashboard**. Open the address printed there if it didn’t open automatically. Bookmark it.
4. Setup copied your **admin key** for you. Click **Admin key**, paste with **⌘ V** or **Ctrl V**, then click **Sign in**. If you copied something else, run `npm run copy-admin` in the same window.

<img src="docs/images/sign-in.png" width="400" alt="Click the Admin key field marked 1, paste, then click Sign in marked 2.">

**You should see “Connect your Instagram.”** Leave that tab open. Save a [private backup of your key file](SECURITY.md#back-up-or-restore-your-keys) in a password manager. Setup prints its location. Clear your clipboard and its history.

> Your **admin key** opens your dashboard. The **access token** you’ll get from Meta connects Instagram. Keep both private. Paste them only on your own dashboard, never into chat, screenshots or a support request.

## 3. Create a Meta app

1. Open [Create app](https://developers.facebook.com/apps/creation/). Give it a name such as **My travel links** and confirm your email.
2. Under **Use cases**, choose **Manage messaging & content on Instagram**.
3. If offered, choose **I don’t want to connect a business portfolio yet**. Follow the remaining prompts and open your new app.

## 4. Invite both Instagram accounts

In your Meta app, open **App roles → Roles → Add People**. Select **Instagram Tester** at the bottom. Enter your main Instagram username and click **Add**. Repeat for your second account.

<img src="docs/images/meta-instagram-tester.png" width="540" alt="The Instagram Tester option is under Additional roles, below the plain Tester option.">

**Accept both invitations.** On your computer, sign in to Instagram as your main account. Open [Apps and websites](https://www.instagram.com/accounts/manage_access/), click **Tester invites → Accept**, then switch accounts and repeat. Switch back to your **main account** before continuing.

## 5. Connect your main account

1. Return to [your Meta app](https://developers.facebook.com/apps/). Click **Use cases → Customize** beside the Instagram use case.
2. Click **API setup with Unified login**. Older apps may say **API setup with Instagram Login**.

   ![In Customize use case, select API setup with Unified login in the left column.](docs/images/meta-use-case.png)

3. Open **Generate access tokens**. For this test you can skip **Configure your app** if Meta lets you proceed.

   ![Open the second section, Generate access tokens, outlined in red.](docs/images/meta-unified-login.png)

4. Click **Add account** if needed. Check that the username belongs to the account **sending** DMs. Click **Generate token** beside it, approve access, tick **I understand** if shown, and copy the token.
5. Return to your dashboard. Paste into the last box and click **Connect**. Clear your clipboard.

<img src="docs/images/setup-checklist.png" width="620" alt="In the last step of Connect your Instagram, paste the Meta token in field 1 and click Connect at 2.">

**Check the username on your dashboard.** You should see your main account and **Create your first automation**. Nothing has been sent yet.

## 6. Set up one post

Click **Posts & Reels**, then choose a published post with **+ Add automation**. Search by caption or paste the Instagram post link if you can’t find it.

![Click Posts & Reels on the left, then the card for My travel checklist.](docs/images/choose-post.png)

| Field | What to enter for the test |
| --- | --- |
| Automation name | Keep the suggested name or type `My travel checklist`. |
| Keyword | Use `test1234` so a follower is unlikely to trigger it by accident. |
| Resource link | Paste your own link starting with `https://`. Open it in a private browser window to check that others can see it. |
| Private message | Try “Here’s your travel checklist.” The app adds your link underneath. |
| Public reply | Clear the suggested text to send just a DM. |

Leave **Active for new comments** checked. Leave **Also reply to matches from the past 7 days** **unchecked**. Turning it on can send real messages to earlier commenters.

Click **Create automation**. The example link in the picture is a placeholder.

<img src="docs/images/create-rule.png" width="500" alt="Enter the keyword at 1, paste your link at 2, leave past matches unchecked, then click Create automation at 3.">

## 7. Check a real DM

1. On Instagram, switch to your **second account**. Open the exact post you picked.
2. Leave a **new comment** containing only `test1234`. Start a fresh comment instead of replying to someone. The dashboard’s **Test a comment** box only shows a preview.
3. With one active post, give it a couple of minutes. Check the second account’s **Messages** and **Requests**. Open the link.
4. On your dashboard, click **Activity → Refresh**. **Sent** means Instagram accepted the message.

![Open Activity at 1, click Refresh at 2 and check the Sent status at 3.](docs/images/check-delivery.png)

## 8. Let followers use it

1. In your Meta app, click the **gear → App settings → Basic**. Complete the required fields, including category and icon if requested.
2. Open your bookmarked dashboard address and add `/privacy` at the end. Read the page and make sure it describes how you handle data. Copy the full address into **Privacy policy URL**.
3. Under **User data deletion**, choose **Data deletion instructions URL**. Paste the same address with `#deletion` added at the end, so it ends in `/privacy#deletion`. Click **Save changes**.
4. Click **Publish** in the left menu, or switch **App Mode** to **Live** on older apps. Complete any **Required actions** Meta shows.

<img src="docs/images/meta-sidebar.png" width="290" alt="The gear near the bottom opens App settings. The box with an upward arrow above it opens Publish.">

Ask someone outside your tester list to comment `test1234` and confirm they receive the DM. [Meta’s access rules](https://developers.facebook.com/documentation/instagram-platform/overview) can limit who receives replies even after publishing.

Once that works, open the automation and click **Edit**. Change the keyword to `checklist`, click **Save changes**, then invite followers to comment. Repeat [step 6](#6-set-up-one-post) for each post. To stop replies, click the **Active** switch.

## Troubleshooting

| What happened | What to do |
| --- | --- |
| The window says `npm` is missing | Finish installing Node.js LTS. Close the command window and reopen it from [step 1](#1-download-and-open-the-folder). |
| It can’t find `package.json` or the lock file | Open the extracted folder containing **package.json** and **package-lock.json**, then repeat step 2. |
| The admin key didn’t work | Run `npm run copy-admin` from your original folder, then paste into **Admin key**. |
| No tester invite | Check the username under **App roles**, switch to that account on Instagram’s website and refresh [Tester invites](https://www.instagram.com/accounts/manage_access/). |
| Token expired or permissions missing | Repeat [step 5](#5-connect-your-main-account). If connected, click your dashboard username, paste the new token and click **Update token**. |
| Activity is empty | Check **Active**, the post and the exact keyword. Leave a new comment from the second account. The app checks one page of comments per minute, rotating through active posts. |
| Activity says **unknown** | Check Instagram before replying manually. The send may already have worked. |
| Only testers get DMs | Check **Publish**, **Required actions** and your app’s permissions in Meta. |

[Updates, demo and advanced options](docs/maintenance.md) · [Key recovery and security](SECURITY.md) · [How delivery works](docs/system-design.md) · [MIT license](LICENSE)
