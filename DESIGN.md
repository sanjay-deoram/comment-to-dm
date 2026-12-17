# DESIGN.md

The design system for comment-to-dm. **Read this before you write or change any HTML, CSS or UI JavaScript.** If a decision isn't covered here, follow the closest rule and add it to this file in the same change.

The stack is plain HTML, CSS and JS served from `public/`, with no framework and no build step. Components are native HTML first, with [Web Awesome](#web-awesome) where the platform runs out.

---

## 1. The idea

The workspace takes its visual cues from [Linear’s homepage](https://linear.app/). A cool near-black page frames slightly lighter panels, a prominent Inter heading and a single pale primary action. Muted navigation and fine dividers keep the focus on the posts and their replies. The optional light theme retains the warm sand neutrals from [aiforui.dev](https://aiforui.dev/skills).

### Principles

1. **Quiet by default, loud on purpose.** Almost everything is neutral, and color is a signal. If everything is highlighted, nothing is.
2. **Color has a job.** Indigo marks focus, enabled switches and links. Aqua identifies the current section. Status colors (green, amber, red) only ever mean status.
3. **Hairlines, not boxes.** Separate things with 1px rings and dividers at 6–10% alpha. Never use a heavy 1px gray border on a card.
4. **Density with air.** Controls are compact (34–40px), and the space between sections is generous (40–64px).
5. **Motion is feedback, not decoration.** Every animation has a purpose, finishes in under 300ms, and never runs for keyboard actions.
6. **Every state is designed:** hover, active, focus-visible, disabled, loading, empty, error and worst-case content.

---

## 2. Tokens

The token definitions live at the top of `public/style.css`. Keep this reference in sync with them. Use tokens throughout the UI.

```css
:root {
  color-scheme: light;

  --font-sans: "Inter Variable", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "Berkeley Mono", ui-monospace, "SF Mono", Menlo, monospace;
  --font-features: "cv01", "ss03";

  --bg: #f9f9f8;
  --bg-subtle: #f1f0ef;
  --bg-muted: #e9e9e7;
  --surface: #ffffff;
  --workspace: var(--surface);
  --aqua: #147681;
  --surface-raised: #ffffff;
  --inverted: #21201c;
  --on-inverted: #ffffff;

  --text-primary: #21201c;
  --text-secondary: #43423d;
  --text-tertiary: #6b6a64;
  --text-quaternary: #8d8d86;

  --border: rgb(0 0 0 / 0.08);
  --border-strong: rgb(0 0 0 / 0.14);
  --divider: #ecebea;

  --accent: #5e6ad2;
  --accent-hover: #4e5ac4;
  --accent-text: #4f5bc4;
  --accent-tint: #f1f1ff;
  --on-accent: #ffffff;

  --success: #27a644; --success-text: #1f7a3a; --success-tint: #e9f6ec;
  --warning: #f0bf00; --warning-text: #7a5400; --warning-tint: #fdf5dc;
  --danger: #eb5757;  --danger-text: #c4302b;  --danger-tint: #fdeeee;
  --info: #4ea7fc;    --info-text: #1d6fc0;    --info-tint: #eaf4ff;

  --ring: 0 0 0 1px var(--border);
  --shadow-card: var(--ring), 0 2px 2px rgb(0 0 0 / 0.04);
  --shadow-hover: var(--ring), 0 2px 2px rgb(0 0 0 / 0.04), 0 8px 16px -4px rgb(0 0 0 / 0.06);
  --shadow-menu: var(--ring), 0 1px 1px rgb(0 0 0 / 0.02), 0 4px 8px -4px rgb(0 0 0 / 0.04), 0 16px 24px -8px rgb(0 0 0 / 0.06);
  --shadow-modal: var(--ring), 0 1px 1px rgb(0 0 0 / 0.02), 0 8px 16px -4px rgb(0 0 0 / 0.04), 0 24px 32px -8px rgb(0 0 0 / 0.08);
  --highlight: inset 0 1px 0 rgb(255 255 255 / 0.12);
  --backdrop: rgb(16 16 14 / 0.36);

  --radius-xs: 4px;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-xl: 16px;
  --radius-2xl: 20px;
  --radius-pill: 9999px;

  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px;
  --space-12: 48px; --space-16: 64px; --space-24: 96px;

  --page-max: 1160px;
  --nav-height: calc(64px + env(safe-area-inset-bottom, 0px));
  --prose-max: 680px;
  --gutter: clamp(24px, 4.5vw, 80px);

  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --dur-press: 160ms;
  --dur-fast: 150ms;
  --dur-base: 200ms;
  --dur-slow: 280ms;

  --chat-bg: #0b1014;
  --chat-text: #f9fafb;
  --chat-muted: #a2a8b0;
  --chat-bubble: #262a2f;
  --chat-composer: #1c2023;
  --chat-quote: #50555d;
  --chat-divider: rgb(255 255 255 / 0.08);
  --chat-camera: #5655f5;
  --chat-link: #87c7ff;
  --chat-avatar: linear-gradient(145deg, #bd77fc, #6b52de 55%, #3e3994);
  --chat-commenter: linear-gradient(145deg, #f2b192, #8c365d);

  --switch: #6268cf;
  --thumb: #fff;
  --field: #fff;
  --success-dot: #23985c;
  --check: #168053;
  --keyline: inset 0 0 0 1px var(--border);
  --dur-switch: 180ms;
  --dur-drawer: 400ms;
  --dur-sidebar: 300ms;
}

:root[data-theme="dark"] {
  color-scheme: dark;

  --bg: #08090a;
  --bg-subtle: rgb(255 255 255 / 0.04);
  --bg-muted: rgb(255 255 255 / 0.075);
  --surface: #111214;
  --workspace: linear-gradient(135deg, #18191b, #101113 68%);
  --aqua: #41b6c6;
  --surface-raised: #191a1d;
  --field: #0c0d0f;
  --inverted: #e5e5e6;
  --on-inverted: #08090a;

  --text-primary: #f7f8f8;
  --text-secondary: #c9cbd1;
  --text-tertiary: #9498a2;
  --text-quaternary: #777c87;

  --border: rgb(255 255 255 / 0.10);
  --border-strong: rgb(255 255 255 / 0.16);
  --divider: rgb(255 255 255 / 0.075);

  --accent: #858aff;
  --accent-hover: #9ca2ff;
  --accent-text: #adb2ff;
  --accent-tint: #232642;
  --switch: #616dcf;

  --success-dot: #56ce93;
  --success-text: #6ddba8;
  --success-tint: rgb(65 209 143 / 0.1);
  --check: var(--success-text);

  --warning-text: #f0bf00; --warning-tint: #2a2208;
  --danger-text: #ff7b7b;  --danger-tint: #2d1212;
  --info-text: #5eb0ff;    --info-tint: #0c1d30;

  --shadow-card: var(--ring), inset 0 1px 0 rgb(255 255 255 / 0.03);
  --shadow-hover: 0 0 0 1px var(--border-strong), inset 0 1px 0 rgb(255 255 255 / 0.04);
  --shadow-menu: var(--ring), 0 8px 24px rgb(0 0 0 / 0.4);
  --shadow-modal: var(--ring), 0 16px 48px rgb(0 0 0 / 0.55);
  --backdrop: rgb(0 0 0 / 0.6);
}
```

Dark mode is the default. A saved `light` or `dark` preference overrides it. A saved `system` preference follows the OS. Load `public/theme.js` as a blocking external script before the stylesheet to set `data-theme` and `wa-dark` before first paint. The CSP blocks inline scripts.

Never duplicate the dark values into a `prefers-color-scheme` block. Two copies will drift apart.

### Color rules

- **Text levels:** use primary for anything a person must read to act, secondary for supporting copy, tertiary for metadata and labels, and quaternary only for placeholders and disabled states. Never set body text in quaternary, because it fails contrast.
- **Use the accent sparingly** outside of switches, focus rings and links. Primary actions are **inverted neutral** (near-black in light, near-white in dark), as on both reference sites. Indigo is not the button color.
- **Status colors carry meaning only.** A green dot means live or active, amber means demo or warning, and red means destructive or error. Don't use them as decoration.
- **Tints over saturation.** Selected and highlighted states use `--accent-tint` or a `--*-tint` fill with `--*-text`. Never use a saturated fill behind body text.
- **Workbench.** Place public replies directly on the workspace surface. Use the dedicated dark chat palette inside the DM preview. The dark theme uses a subtle charcoal gradient behind the document.

---

## 3. Typography

Load **Inter Variable** by self-hosting `InterVariable.woff2` in `public/fonts/` with `font-display: swap` and a `<link rel="preload">`. Set it once:

```css
html {
  font-family: var(--font-sans);
  font-feature-settings: var(--font-features);
  font-optical-sizing: auto;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  color: var(--text-primary);
  background: var(--bg);
}
```

### Scale

| Token | Size / line-height | Tracking | Weight | Use |
| --- | --- | --- | --- | --- |
| `micro` | 12 / 1.4 | 0 | 510 | badges, kbd, timestamps, section labels |
| `mini` | 13 / 1.5 | -0.01em | 400–510 | labels, table meta, buttons (sm) |
| `small` | 14 / 1.5 | -0.013em | 400–510 | buttons, nav, inputs, dense body |
| `regular` | 15 / 1.6 | -0.011em | 400 | **default body** |
| `large` | 17 / 1.6 | 0 | 400 | lead paragraph, prose |
| `title-1` | 17 / 1.4 | -0.012em | 575 | card titles, list item titles |
| `title-2` | 21 / 1.33 | -0.012em | 575 | panel and section headings |
| `title-3` | 24 / 1.33 | -0.012em | 575 | compact heading |
| `title-4` | 32 / 1.125 | -0.022em | 575 | marketing section H2 |
| `title-5` | 40 / 1.1 | -0.022em | 575 | marketing page H1 |
| `workspace` | clamp(32px, 4vw, 44px) / 1.08 | -0.02em | 590 | workspace H1, 24–30px on phones |
| `display` | clamp(40px, 6vw, 64px) / 1.05 | -0.03em | 510 | marketing hero only |

### Weights

Use 400 for body text, 450 for navigation, 510 for controls and row titles, 550–575 for panel titles and 590 for the wordmark and page heading.

### Rules

- Titles get `text-wrap: balance` and paragraphs get `text-wrap: pretty`.
- Numbers that change or line up (counts, times, prices) get `font-variant-numeric: tabular-nums`.
- Mono (`--font-mono`, 12–13px) is for keywords, tokens, code, IDs, keyboard hints and numbered eyebrows. It is never for sentences.
- Use sentence case everywhere: buttons, titles, menu items. Title Case Looks Like A Template.
- Use real punctuation: curly quotes ’ “ ”, the ellipsis character …, and × for "times". Arrow links end in `→`, and external links end in `↗`.
- Body text is capped at about 70ch (`--prose-max`).

---

## 4. Layout and spacing

- **Grid:** everything sits on 4px, and most gaps are 8, 12, 16 or 24.
- Start at 375px. Use 16–20px side gutters and leave room for safe areas. Below 761px, the list and the document each get a full screen. Use the same layout for touch screens up to 960px wide and 500px high in landscape.
- Keep the three navigation tabs at the bottom on phones. Allow room for the bar, the home indicator and the toast. The account stays in the top bar.
- On larger screens, keep a 226–296px sidebar beside the inset document. Let the automation list scroll independently. Limit the single-column document to 816px including its padding. Allow up to 1040px when the chat sits alongside the automation.
- Use a bottom sheet for dialogs at 560px and below. Keep Save and Cancel visible while the fields scroll.

---

## 5. Components

Each component lists *what* to use, *how it looks*, and *how it behaves*. States are part of the spec, not extras.

### Button

```css
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; padding: 0 16px; border-radius: var(--radius-pill); border: 0;
  font: 510 14px/1 var(--font-sans); letter-spacing: -0.013em; white-space: nowrap;
  transition: transform var(--dur-press) var(--ease-out),
              background-color var(--dur-fast) ease, box-shadow var(--dur-fast) ease, color var(--dur-fast) ease;
}
.btn:active { transform: scale(0.97); }
.btn-primary   { background: var(--inverted); color: var(--on-inverted); box-shadow: var(--highlight), 0 1px 2px rgb(0 0 0 / 0.12); }
.btn-secondary { background: var(--surface); color: var(--text-primary); box-shadow: var(--shadow-card); }
.btn-ghost     { background: transparent; color: var(--text-secondary); }
.btn-danger    { background: transparent; color: var(--danger-text); }
@media (hover: hover) and (pointer: fine) {
  .btn-primary:hover   { background: color-mix(in oklab, var(--inverted) 86%, var(--bg)); }
  .btn-secondary:hover { box-shadow: 0 0 0 1px var(--border-strong), 0 2px 2px rgb(0 0 0 / 0.04); }
  .btn-ghost:hover     { background: var(--bg-subtle); color: var(--text-primary); }
}
```

- **Sizes:** sm is 28px tall at 13px, md is 36px at 14px (the default), and lg is 40px at 15px (page actions and empty states). Icon-only buttons are square, with an 18px icon.
- **One primary per view.** Everything else is secondary or ghost.
- **Loading:** keep the width, swap the label for a spinner, and set `aria-busy="true"`. Never let the button resize.
- **Disabled:** `opacity: .5; cursor: not-allowed`, and no hover.
- **Arrow link** (Linear's "Learn more →"): text plus a `→` in a `<span>` that moves `translateX(2px)` on hover over 150ms.

### Input, textarea, select

- 36px tall, 12px inline padding, `--radius-md`, `--surface` background with a `0 0 0 1px var(--border-strong)` ring, at 14px. Use 16px on touch screens and at widths up to 760px to avoid iOS zoom.
- **Focus:** `box-shadow: 0 0 0 1px var(--accent), 0 0 0 4px var(--accent-tint)`, which is aiforui's halo in Linear's color. Don't add an outline as well.
- The label sits above the field (13px, 510, `--text-secondary`), with 6px between them. Helper text goes below (12px, tertiary), and errors replace the helper text (12px, `--danger-text`, `role="alert"`).
- Placeholders use `--text-quaternary` and are never used as the label.
- Read-only fields use the `--bg-subtle` fill and `--text-tertiary` text.

### Card / panel

- `--surface`, `--radius-xl`, `--shadow-card`, with 16–24px padding.
- **Interactive card:** on hover, use `--shadow-hover` with a 200ms `--ease-out` transition on `box-shadow`. **No lift or translate.** The shadow is enough.
- **Card header/footer:** 16px × 24px padding, separated by a `--divider` hairline.
- Never nest a card inside a card. Use a `--bg-subtle` inset well with `--radius-lg` instead.

### Automation list

- Lead with a play, pause or alert icon. Include the state and keyword in the accessible label. Only show actual Instagram thumbnails in the post picker and editor. Use a photo or video icon when a thumbnail is unavailable.
- On phones, show the keyword below the title and a trailing chevron in a 68px row. Include error or paused text when relevant. Let people search by name or keyword.
- On desktop, use 35px sidebar rows with 13px titles and a muted selection background. Increase them to 44px on touch screens. Truncate long titles in the list and wrap them in the document.

### Activity

- Each row leads with the post's Instagram thumbnail, 56px wide and as tall as the row's text. Thumbnails come from the server's post index. Use the photo or Reel icon when the post isn't indexed or has no thumbnail.
- Show the date as “Dec 16, 6:35 PM”, adding the year only for earlier years. Use this format everywhere a timestamp appears. Hide the comment ID on phones and show the status after the date instead of on the right.
- A row whose automation still exists is a button that opens it, with a trailing chevron and a `--bg-subtle` hover. A row for a deleted automation isn't interactive.
- The subtitle counts every match: “3 queued · 46 matches in the past eight days”. A search field (the `.library-tools` row) searches every match on the server by post name, comment ID or status. It's hidden when there are no matches. A search with no results says “No activity matches “…”.” in place of the list.

### Paged lists

Posts & Reels and Activity never load everything. Search goes to the server, debounced by 200ms, so it covers every post and every match, not just the loaded pages. Keep the current results on screen until the new ones arrive.

**Posts & Reels** shows 20 posts a page with a `.pager` centred below the grid: a left chevron, page numbers, a right chevron. Numbers show the first and last page and the current one with its neighbours, with `…` (`--text-quaternary`) for the gaps: `‹ 1 … 4 5 6 … 12 ›`. Buttons are 36px square ghost buttons in `--text-secondary` with the `--bg-subtle` hover. The current page gets `--bg-muted`, `--text-primary` and `aria-current="page"`. While a page loads, its button swaps its label for the mini loader at the same width and every pager button is disabled. After a page change the view scrolls back to the search row if it's above the viewport. The pager is hidden when everything fits on one page.

**Activity** shows only the latest 20 rows, newest first, with no paging. A search shows the latest 20 matches.

The server keeps an index of every post (caption, type, date, link, thumbnail and counts) and fills it in the background. While it's still filling, the pager ends in `…` and the next button stays on even on the last indexed page: asking for a page past the indexed posts makes the server fetch older posts from Instagram before it answers. A search with no results yet says “No match yet. Still indexing older posts (340 so far)…” and checks again every 3 seconds. A thumbnail that fails to load asks the server for a fresh link once.

### Post stats

Under the attributes, show Views, Likes, Comments, Saves and Shares as five columns: a 17px tabular number in compact notation (“48.2K”) over a 12px tertiary label. Below 400px, space them to their content so labels don't wrap. Show “—” for a metric Instagram doesn't return. When the token lacks the insights permission, add one tertiary sentence explaining how to see views, saves and shares. The server caches stats for ten minutes.

Post cards in Posts & Reels show only views, likes and comments, in one 13px row of 14px icons (play, heart, comment) with compact numbers. Always show all three, and show “—” for a metric Instagram doesn't return. Activity rows show the same row under the date.

A post card lays out its text as a grid: the title, then the metrics, then the action on the left with “Reel · Dec 5” in 12px `--text-tertiary` at the bottom right. The thumbnail is 76px wide and stretches to the height of the text beside it, as do Activity thumbnails (56px wide). Likes and comments come with the post list. Fetch views only as a card scrolls into view, show the mini loader meanwhile, and stop fetching once the token turns out to lack the insights permission.

### Sidebar toggle

On desktop, one 32px icon button (`sidebar` icon, `--text-tertiary`) sits in the main surface's top-left corner, beside the breadcrumb, and rides the surface's edge in both states. The toolbar keeps 60px of left padding and Posts & Reels and Activity keep 56px at the top to make room for it. Closing collapses the sidebar to a 56px icon rail instead of hiding it:

- The logo stays top left. Every icon stays exactly where it was while the surface slides over the sidebar and the labels fade.
- The rail shows Posts & Reels, Activity, then Automations (the current section gets the `--bg-muted` selection), with the account at the bottom. The automation list and search fade out and become `visibility: hidden`.
- Rail buttons are 36px wide with the usual `--bg-subtle` hover. Hovering or focusing one shows a tooltip to its right: a single fixed `#tip` element on `--surface-raised` with `--shadow-menu` and 12px text. The first tooltip waits 300ms, and moving to a neighbour within 500ms shows it at once.
- The toggle stays outside the rail and never covers the logo. Its tooltip (“Hide sidebar” / “Show sidebar”) opens below it (`data-tip-side="below"`) so it doesn't cover the breadcrumb.
- Use one icon, never a swap between two. It is the layout in miniature: a window whose filled left pane is the sidebar. As the sidebar collapses, the pane scales to 62% from its left edge and the divider moves 2.5 units left, with the sidebar's own duration and easing. Reduced motion snaps it.

The choice is saved in `localStorage`. There's no keyboard shortcut. Activating the toggle with the keyboard switches instantly, without animation. Phones keep the top bar and bottom tabs, with no toggle.

### Account button

The sidebar's account button leads with the account's Instagram profile picture: a 20px circle with a 1px `--border` outline, in place of the 16px Instagram icon. The server fetches the picture when the account connects and again twice a day, because Instagram's image links expire. Show it only once it has loaded. Until then, or if it fails, keep the Instagram icon.

### Tooltip (rail)

Use `data-tip` on a control. Only the sidebar toggle and the collapsed rail show tooltips, and only with a mouse or keyboard focus, never on touch.

### Badge / tag / status

- **Badge:** pill, 20px tall, 8px inline padding, 12px 510, `--bg-subtle` fill with a `--ring`.
- **Status badge:** a tint fill with matching text, plus an optional 6px dot (`--success` = live, `--warning` = demo, `--danger` = error).
- **"New" pill** (Linear): a badge with the `--accent-text` color and a trailing `→`. Use it at most once per page.
- **Keyword chip:** mono 12px, `--radius-sm`, `--bg-subtle` fill with a `--ring`, max-width 100% with an ellipsis.

### Kbd

Mono 11px, 20px min-width and height, `--radius-xs`, `--surface` fill with `--ring` and a `0 1px 0 var(--border)` bottom edge. Show shortcuts in menus and tooltips, never in body text.

### Switch

Use a 36×22 track with a 16px thumb on phones and a 32×18 track with a 12px thumb on desktop. Use `--border-strong` for off and `--switch` for on. The thumb travels 14px over `--dur-switch`. Keep a 44px touch target, `role="switch"` and `aria-checked`.

### Live preview

Place the comment tester under Status, Keyword and Resource. Keep the match status inside the input. Explain mismatches and offer “Try keyword”. Explain when the automation is paused. A test never sends a message.

For a match, show a dark Instagram conversation from the commenter’s perspective. Quote the actual test comment above a left-aligned incoming bubble. Use the delivery formatter for the message and link. Preserve whitespace and wrap long URLs. Use the account's Instagram profile picture for every account avatar, or its initial on the `--chat-avatar` gradient until the picture loads or if its link has expired. The header and composer are decorative. Keep the optional public reply outside the chat.

Show the public reply as an Instagram comment thread on the workspace surface, between hairline dividers, in the system font Instagram uses. The test comment comes first, under the sample commenter `commenttodm` with the `--chat-commenter` avatar. The account's reply is nested 48px in with a smaller avatar and “now · Author”, then “Hide replies” below it. Don't add an `@mention`, because the API reply doesn't include one. Use theme tokens so the thread works in both themes. The hearts and Reply labels are decorative. During a replay, the nested reply rises in last.

On phones, place the chat immediately below the input and bring it into view on submit. Give the chat narrow outer margins on phones and use the full reading column on tablets. Show the profile above the thread beyond 560px. At 1100px and wider, move the chat beside the automation.

A tap or click on the test arrow replays a match. Bring the quote into the thread, show a brief typing indicator, then reveal the incoming DM and optional public reply. Keep the final layout reserved. Cancel on input or navigation. Keyboard submission and reduced motion show the result immediately.

### Dialog

Use the native `<dialog>` with `showModal()`.

- `width: min(520px, 100vw - 32px)`, `max-height: 90dvh`, `--radius-xl`, `--surface-raised`, `--shadow-modal`, and a `--backdrop` behind it.
- **Structure:** a header (title-2 plus a close button), a scrolling body, and a footer (actions right-aligned, destructive action far left).
- **Enter:** opacity 0 → 1 and `scale(0.96)` → 1 over `--dur-slow` with `--ease-out`. **Exit:** 150ms. Scale from the center, because dialogs aren't anchored to a trigger. Use `@starting-style` with `transition-behavior: allow-discrete` on `display` and `overlay`.
- Lock the body scroll while open with `body:has(dialog[open]) { overflow: hidden }`. Esc closes, focus returns to the trigger, and a click on the backdrop closes the dialog unless it contains unsaved input.
- **On phones (<560px):** it becomes a bottom sheet with full width, top radius only, and a slide-up with `--ease-drawer`.

### Popover / menu

Use the native `popover` attribute with CSS anchor positioning, or `wa-dropdown` when it needs a typeahead or submenus.

- `--radius-lg`, 4px padding, `--surface-raised`, `--shadow-menu`, and a min-width of 180px.
- Items are 32px tall with 8px inline padding, `--radius-md` (12 − 4), at 14px. The highlighted item gets `--bg-muted`. Destructive items use `--danger-text`, separated by a divider.
- **Enter:** opacity plus `scale(0.96)` → 1 over 150ms `--ease-out`, **from the trigger** (`transform-origin` at the anchor side). Exit 100ms or instantly.

### Tooltip

Use `wa-tooltip`. 12px text on `--inverted`, `--radius-sm`, 4px × 8px padding. A 500ms delay on the first tooltip, then **instant (no delay, no animation) while another is open**. It's never the only place information lives, and it's never used on touch.

### Toast

A bottom-center stack. `--inverted` background, `--radius-lg`, 14px 510 text, 12px × 16px padding, and `--shadow-menu`. It enters from the bottom (`translateY(8px)` plus opacity, `--dur-slow` `--ease-out`) and exits the same way it came. It auto-dismisses after 4s, pauses on hover, and carries at most one action. Announce it with `role="status"`.

### Empty state

Centered in its container. A 32px icon in `--text-quaternary` (or a [Screen](#signature-moves) thumbnail), a title-1 heading, one tertiary sentence about what goes here, and one action button. Never just "No data".

### Loading

- Under 300ms, show nothing. Every loader stays invisible for its first 300ms so quick loads never flash.
- There are no skeletons and no pulsing blocks. The one loader is `.loader`: three `--text-tertiary` dots that rise 4px in turn every 1.2s (0.15s apart), like a typing indicator. Build it with `loader()` in `app.js`. Under reduced motion the dots only fade.
- The page loader sits in the middle of the screen with 9px dots. Content areas such as the Posts & Reels grid center a 7px version in the space the content will fill. Inline values, such as post stats, card metrics and Activity thumbnails, use `loader(true)`, a 4px mini version.
- Keep the status text for screen readers with `.visually-hidden`.
- Inline actions use a spinner inside the button.

### Signature moves

Use these sparingly. One per screen, at most.

1. **The Screen** (aiforui): a dark "CRT" thumbnail for marketing illustrations.
   ```css
   .screen {
     border-radius: var(--radius-lg); overflow: hidden; position: relative;
     background: radial-gradient(120% 100% at 50% 0%, #2a2a26, #1b1b18 70%);
     box-shadow: inset 0 1px 8px rgb(0 0 0 / 0.7);
     color: #62cbff;
   }
   .screen::after { /* scanlines */
     content: ""; position: absolute; inset: 0; pointer-events: none;
     background: repeating-linear-gradient(to bottom, rgb(0 0 0 / 0.18) 0 1px, transparent 1px 3px);
   }
   .screen .glow { filter: drop-shadow(0 0 2px rgb(98 203 255 / 0.6)); }
   :root[data-theme="dark"] .screen {
     background: radial-gradient(120% 100% at 50% 0%, #1a1a17, #0b0b0a 70%);
     box-shadow: inset 0 1px 8px rgb(0 0 0 / 0.9), 0 0 0 1px rgb(255 255 255 / 0.07);
   }
   ```
2. **Numbered eyebrow** (Linear): a mono 12px tertiary label above a section title, like `1.0  Automations`. Use it on marketing and docs pages, never inside the app.
3. **Gradient headline** (Linear, dark marketing only): `background: linear-gradient(to right bottom, #fff 30%, rgb(255 255 255 / 0.4)); background-clip: text; color: transparent`.
4. **Hairline grid:** a 1px `--divider` grid behind a marketing hero, masked to fade out at the edges with a `mask-image` radial gradient.

---

## 6. Motion

Read `/emil-design-eng` for the full reasoning. These are the rules that are enforced:

| What | Duration | Easing | Properties |
| --- | --- | --- | --- |
| Button press | 160ms | `--ease-out` | `transform: scale(.97)` |
| Hover color or fill | 150ms | `ease` | `background-color`, `color`, `box-shadow` |
| Tooltip | 150ms (0 after the first) | `--ease-out` | `opacity`, `transform` |
| Popover / dropdown | 150–200ms | `--ease-out` | `opacity`, `transform` |
| Card hover | 200ms | `--ease-out` | `box-shadow` |
| Dialog / toast | 280ms in, 150ms out | `--ease-out` | `opacity`, `transform` |
| Drawer / sheet | 400ms | `--ease-drawer` | `transform` |
| Moving or reordering on screen | 250ms | `--ease-in-out` | `transform` |
| Desktop sidebar open/close | `--dur-sidebar` (300ms) | `--ease-drawer` | `grid-template-columns`, `transform`, `opacity` |

- **Never write `transition: all`.** Name the properties.
- **The one layout exception is the desktop sidebar.** The surface widens by transitioning the grid column. The sidebar itself keeps its width while the surface slides over it and its labels fade, so nothing inside it reflows.
- **Animate only `transform`, `opacity`, `filter` and `clip-path`.** Never animate `width`, `height`, `top` or `margin`.
- **Never use `ease-in` on UI.** It feels late.
- **Nothing appears from nothing:** start at `scale(0.96)` with `opacity: 0`, never at `scale(0)`.
- **No animation on keyboard-triggered actions** or anything used dozens of times an hour (command palette, tab switches, list navigation).
- **Interruptible:** use CSS transitions, not keyframes, for anything a user can toggle, so a second click reverses it smoothly.
- **No scroll-triggered fade-ins** in the app, and at most one entrance choreography on a marketing page.
- **Hover effects go behind `@media (hover: hover) and (pointer: fine)`**, so they don't stick on touch screens.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` removes transforms and movement and keeps short opacity fades.

---

## 7. Interaction and accessibility

- **Focus:** `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`. Inputs use the halo from §5 instead. Never remove focus styling without replacing it.
- **Hit targets:** at least 32px with a pointer and 44px on touch. Extend small controls with `::after` instead of making them bigger.
- **Keyboard:** everything clickable is a `<button>` or `<a>`, never a `<div>`. Menus support the arrow keys and Esc, and dialogs trap focus (native `<dialog>` does this for you).
- **Contrast:** body text meets 4.5:1 and large text and icons meet 3:1. Check both themes.
- **Selection:** `::selection { background: color-mix(in oklab, var(--accent) 28%, transparent); }`.
- **Icons:** 16px inline with text, 18px in buttons and 20px in headings, stroke 1.75 and `currentColor`. Decorative icons get `aria-hidden="true"`.
- **Mobile:** no tap highlight flash (`-webkit-tap-highlight-color: transparent`), use `100dvh` instead of `100vh`, respect safe areas with `env(safe-area-inset-*)`, and use 16px inputs.
- **Worst-case content:** long names, emoji, non-Latin text, empty lists and huge counts must never break the layout. Every text container gets `min-width: 0` and either truncates or wraps with `overflow-wrap: anywhere`. Test with `/break-ui`.

---

## 8. Web Awesome

Pinned to **3.15.0** and loaded from jsDelivr. **Cherry-pick components. Don't use the autoloader.**

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@3.15.0/dist-cdn/styles/webawesome.css">
<link rel="stylesheet" href="/style.css"> <!-- after, so our unlayered overrides win -->
<script type="module">
  import "https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@3.15.0/dist-cdn/components/select/select.js";
  import "https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@3.15.0/dist-cdn/components/tooltip/tooltip.js";
</script>
```

### Native or Web Awesome: one implementation per component

| Need | Use | Why |
| --- | --- | --- |
| Button, link, input, textarea, checkbox | **Native**, styled per §5 | Full control, zero JS |
| Dialog, sheet | **Native `<dialog>`** | Free focus trap, Esc and top layer |
| Simple popover / disclosure | **Native `popover`, `<details>`** | No JS needed |
| Switch | **Ours** (`role="switch"`) | Already built, matches the spec |
| Select with search, multi-select | `wa-select` | Hard to do accessibly by hand |
| Action menu with typeahead or submenus | `wa-dropdown` | Keyboard model is built in |
| Tooltip | `wa-tooltip` | Hover-intent and positioning |
| Tabs | `wa-tab-group` | Roving focus |
| Keyword entry (rule keywords) | `wa-tag-input` | Chips, paste and delete handling |
| Copy token / URL | `wa-copy-button` | Clipboard plus feedback |
| "3 min ago", counts, sizes | `wa-relative-time`, `wa-format-number`, `wa-format-bytes` | Locale-correct |
| Loading placeholders | **Ours** (`.loader`, three dots) | Matches the DM typing indicator |

Never use `wa-button`, `wa-card`, `wa-input` or `wa-dialog` next to the native versions. Two buttons that look almost the same is the fastest way to lose consistency.

### Theme bridge

Web Awesome themes live in a cascade layer, so these unlayered declarations in `style.css` override them. Map its tokens onto ours instead of styling its parts one by one:

```css
:root, .wa-light, .wa-dark {
  --wa-font-family-body: var(--font-sans);
  --wa-font-family-heading: var(--font-sans);
  --wa-font-family-code: var(--font-mono);
  --wa-font-weight-semibold: 510;
  --wa-font-weight-bold: 575;
  --wa-font-weight-action: 510;
  --wa-border-radius-scale: 1.3333;   /* s 4px · m 8px · l 16px, matching ours */

  --wa-color-surface-default: var(--surface);
  --wa-color-surface-raised: var(--surface-raised);
  --wa-color-surface-lowered: var(--bg-subtle);
  --wa-color-surface-border: var(--divider);
  --wa-color-text-normal: var(--text-primary);
  --wa-color-text-quiet: var(--text-tertiary);
  --wa-color-text-link: var(--accent-text);

  --wa-color-brand-fill-loud: var(--accent);
  --wa-color-brand-fill-normal: var(--accent-tint);
  --wa-color-brand-fill-quiet: var(--accent-tint);
  --wa-color-brand-on-loud: var(--on-accent);
  --wa-color-brand-on-normal: var(--accent-text);
  --wa-color-brand-on-quiet: var(--accent-text);
  --wa-color-brand-border-loud: var(--accent);
  --wa-color-focus: var(--accent);
  --wa-focus-ring-width: 2px;
  --wa-focus-ring-offset: 2px;

  --wa-form-control-background-color: var(--surface);
  --wa-form-control-border-color: var(--border-strong);
  --wa-form-control-border-radius: var(--radius-md);
  --wa-form-control-label-font-weight: 510;
  --wa-form-control-hint-color: var(--text-tertiary);

  --wa-transition-easing: var(--ease-out);
  --wa-transition-normal: var(--dur-fast);
}
```

- **CSP:** `public/_headers` only allows scripts and styles from `'self'`. Add `https://cdn.jsdelivr.net` to `script-src` and `style-src` in the same change that loads the first Web Awesome component, or self-host the files under `public/vendor/`.
- **Dark mode:** the theme script in §2 sets `wa-dark` alongside `data-theme`. Don't toggle either one anywhere else.
- **No flash of unstyled elements:** `wa-select:not(:defined), wa-tag-input:not(:defined) { visibility: hidden; }`, and give each one a fixed height so nothing shifts when it upgrades.
- If a Web Awesome default still looks off after the bridge, style its `::part()`, and if it can't be fixed, record the decision here.

---

## 9. Voice in the UI

- Write like Linear: short, plain and specific. Use "Save automation", not "Submit", and "Couldn’t reach Instagram. Try again.", not "Error 500".
- Buttons are verb + noun. Titles name the thing, not the action.
- Empty states say what will appear and how to make it appear.
- No exclamation marks, no "Oops", and no emoji in UI chrome.

---

## 10. Before you ship: the checklist

- [ ] Only tokens are used. Search the diff for `#`, `px` radii and `ms` values that aren't tokens.
- [ ] Hover, active, focus-visible, disabled, loading, empty and error states are all designed.
- [ ] It works at 375px with no sideways scroll, and in both light and dark mode.
- [ ] Long, empty and huge content doesn't break it (`/break-ui`).
- [ ] Motion follows §6: named properties, `--ease-out`, under 300ms, interruptible and reduced-motion safe (`/review-animations`).
- [ ] Nothing jumps while loading (`/fix-layout-shift`).
- [ ] There's one primary button per view, with color reserved for selection, controls, links and status.
- [ ] Every new pattern is added to this file.

## Agent skills to reach for

| Task | Skill |
| --- | --- |
| Not sure what it should look like | `/prototype` |
| One animation | `/animate` |
| Several things moving together | `/choreograph` |
| Polish and interaction details | `/emil-design-eng` |
| Phone-specific feel | `/mobile-native` |
| Ending a design session | `/learn-taste` (fold the rules into this file) |
