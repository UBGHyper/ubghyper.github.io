# UBGHyper design: the "Library" look

This is the look the owner chose on 2026-12-12 for the site redesign: clean, minimal and easy to use. Read it before any UI work. Every new page, component or restyle should look like it belongs here.

**Status:** live on every page since the Library launch (December 2026). The old `redesign.css` and `style.css` are deleted.
- **Reference implementation: the site itself.** `assets/css/library.css` is the source of truth for every value below, `scripts/lib/shell.js` renders the sidebar and top bar, and `assets/js/cards.js` the game card and row. The mockup in `d:\UBGHyper\design-lab\library\` (outside this repo) is kept for trying ideas, not as the spec.
- **Why the build looks the way it does** (layout-shift traps, ad slots, self-hosted font): `d:\UBGHyper\design-lab\LIBRARY-READINESS.md` and `docs/superpowers/plans/2026-12-15-library-rollout.md`.

## The idea

UBGHyper should feel like a well-made app, not a games portal. The design has three parts:
- **A quiet frame.** One left sidebar holds every category with its count. A thin top bar holds search. The content area is neutral.
- **The game art supplies the colour.** Everything around it is neutral greys, so 700 thumbnails don't fight a loud frame.
- **Orange means "you are here".** It marks the current page, the focus ring, a favourite and chart bars. It is never used as decoration.

The owner rejected a playful "Pop" direction (chunky type, a colour per category) for looking like every other unblocked-games site. Don't drift back towards it.

## Rules

1. **One shell, identical on every page.** The same sidebar, the same icon sizes and the same top bar on the homepage, game pages, category pages and inner pages. Never shrink or swap the sidebar on one page type (the owner spotted that immediately). Pages only say which item is current.
2. **Neutral first.** Greys plus a single orange. No gradients, no tinted panels, no colour per category, and no brand colours other than the two partner marks below.
3. **Hover is a colour change only.** This is CLAUDE.md's motion rule. No lifts, drop shadows, zooms or entrance animations. Card hover is a 2px orange ring inside the thumbnail.
4. **Label what matters.** An important action gets a text label wherever there is room (Disguise, Focus, Fullscreen, Restart, Favorite). Icon-only buttons are for familiar things (theme, share, close) and for phones, and they always carry an `aria-label`.
5. **Hide what can't work.** Install appears only after the browser fires `beforeinstallprompt`. "Continue playing" appears only after someone has played. Never show a button that does nothing.
6. **Keep the live SEO copy word for word.** Page h1s, About text and FAQs keep their exact wording; only layout and type change. That copy was rewritten for the Nov 2026 core-update recovery.

## Tokens

Light is the default theme (CLAUDE.md). Dark is its own set of steps, not an automatic inversion. The theme lives in `html[data-theme]` and the `theme` localStorage key.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--bg` | `#ffffff` | `#161618` | page |
| `--side` | `#f8f8f9` | `#121214` | sidebar, announcement bar, code boxes |
| `--ink` | `#18181b` | `#ececef` | headings, primary text |
| `--ink-2` | `#52525b` | `#b4b4bd` | body text, sidebar items |
| `--ink-3` | `#71717a` | `#8b8b95` | counts, meta, placeholders (4.8:1 on white, the floor for small text) |
| `--line` | `#e8e8eb` | `#27272b` | every hairline and border |
| `--hover` | `#f0f0f2` | `#202024` | hover fill |
| `--press` | `#e6e6ea` | `#2a2a2f` | current or pressed fill |
| `--accent` | `#e8661c` | `#f37b32` | orange for bars, icons, focus ring, hearts |
| `--accent-ink` | `#c2410c` | `#f37b32` | orange text ("New"); `#e8661c` is too light for text on white |
| `--ok` | `#15803d` | `#4ade80` | "Fixed", saved |
| `--warn` | `#b45309` | `#fbbf24` | known-problem banner |
| `--discord` | `#5865f2` | `#7984f5` | Discord logo only |
| `--iso` / `--iso-ink` | `#0f7c8c` / `#0b6672` | `#1fa0b0` / `#3fbfce` | isotunnel mark / isotunnel text ("Out now", "Get isotunnel") |

The two partner links are the only exception to "neutral first". The owner asked for them on 2026-12-14:
- **Discord:** Discord's own logo in Discord blue.
- **isotunnel:** isotunnel's ring, line and stop mark in its own green, with the values taken from isotunnel.com's CSS.

**Radius:**
- 7px: sidebar rows and menu items
- 8px: buttons
- 9px: search box and segmented control
- 10px: thumbnails (`--r`)
- 12px: the player, popovers and panels

**Shadows:** only for layers that float above the page (search suggestions, menus): `0 12px 32px rgba(0,0,0,.12)`, or `.5` in dark mode. Cards, buttons and panels never get a shadow; a 1px `--line` border or nothing at all.

## Type

- **Geist** in weights 400, 500 and 600, with `system-ui` as the fallback. In production it must be self-hosted the way Inter is now: Google Fonts would add an outside host that school filters block and `qa-isolation.js` rejects. **Geist Mono** is only for raw data, such as save keys.
- **Sizes:**
  - Body text: 15px with 1.5 line height; long reading text gets 1.7 and at most 66ch.
  - Page h1: 30px, weight 600, letter-spacing −0.025em; 25px on phones, 34px from 2300px wide.
  - Game title: 28px. A suffix such as "Unblocked" goes in `--ink-3` at weight 500.
  - Write-up h2: 20px. Section titles ("All games", "Continue playing"): 16px, weight 600.
  - Sidebar rows and buttons: 14px. Card name: 14px, weight 500.
  - Meta and counts: 12.5px in `--ink-3`, with tabular figures for numbers.
- **Case:** sentence case everywhere in the interface. No all-caps labels, no small "eyebrow" labels above headings, no "→" on links, no emoji in the interface.

## Layout

- **Sidebar:** 244px wide, `--side` background, a hairline on its right, sticky and scrolling by itself. From top to bottom:
  - the logo
  - the main nav: Games, Favorites, Stats, Saves and About, with 16px line icons and counts on the right
  - "Categories": New, Recently fixed, then every tag with its count
  - at the bottom: Discord, isotunnel ("Out now") and the "Blocked at school?" backup link

  Rows are 32px tall (40px in the phone drawer). The current row gets the `--press` fill, `--ink` text at weight 500, and a 3px orange bar at the sidebar's left edge.
- **Top bar:** 60px, sticky, a 90% background with a 10px blur, and a hairline underneath. It holds:
  - search: up to 560px wide, 38px tall, a `/` key hint, and suggestions with a "Did you mean" fallback
  - Disguise: icon plus label from 1100px
  - the theme toggle
  - Install, only when the browser can install the site

  The isotunnel announcement bar sits directly below it on every page until it's closed.
- **Content area:** 28px side padding (16px on phones). The grid fills the width up to 2400px. Things that shouldn't stretch cap their own width: reading text (66ch), the stats charts and the saves editor (about 1500–1600px).
- **Game grid:** square thumbnails, columns at least 132px wide (104px in the small-tile view), gaps of 18px between rows and 12px between columns. Tiles grow to at least 148px from 1800px wide and 164px from 2300px. Phones show 3 columns (4 in the small-tile view). Made smaller on 2026-12-14 so more games fit on a screen; it was 158px with 22px gaps.
- **Game page:**
  - Breadcrumbs, then the player, then the control bar directly under it.
  - The player is 16:9 (4:3 on phones) and as large as fits the window with its controls still on screen: `max(720px, min(1760px, (100vh − 190px) × 16/9))`.
  - Below it, the title, description, tags, rating and "Your playtime" on the left. On the right, a 320px column with an ad, "More like this" and a second ad. The write-up follows on the left.
- **Breakpoints:**
  - 960px: the sidebar becomes a 280px drawer opened by the menu button.
  - 760px: phone layout (2-column grid, one-row toolbars).
  - 1100px: the homepage's right ad rail and the Disguise label appear.
  - 1340px and 1600px: the game page's right and left rails.
  - 1600px: the homepage's left rail.
- **Ads:** every slot reserves its exact box before it fills, so nothing moves. Ad boxes take no styling beyond that. The slots and sizes are in LIBRARY-READINESS.md, and `scripts/set-ad-units.js` stays their only owner.

## Components

- **Button** (`lb-btn`): 34px tall, 8px radius, 1px `--line` border, page background, 14px text at weight 500, with an optional 15px icon. The primary version (`solid`) uses `--ink` as the fill with page-coloured text, and only one per area (Fullscreen on the game page).
- **Icon button** (`lb-ibtn`): 36×36, no border; hover fills it with `--hover`.
- **Segmented control** (sorting, tile size): a bordered pill holding 28px buttons. The selected one gets the `--press` fill at weight 500. Pressed state uses `aria-pressed`.
- **Game card:**
  - The thumbnail with a 1px inner hairline (ink at 8%), then the name (one line, cut off with "…"), then the category in `--ink-3`.
  - "New" in orange text or "Fixed" in green text, not filled badges.
  - The favourite heart is a 30px white square in the thumbnail's top right. It shows on hover or focus or when already favourited, and always on touch screens.
- **Compact list row** ("Continue playing", "More like this", search suggestions): a rounded icon (42–46px, or 32px in suggestions), the name at weight 500 and one line of meta. Hover fills the row. "Continue playing" is a single row that scrolls sideways, with a fade on the right only while more is hidden.
- **Announcement bar:** full width under the top bar, `--side` background, a hairline underneath, the brand mark, one sentence, a link, and a close button.
- **Known-problem banner:** a warning triangle, then "Known problem." followed by the game's `statusnote`, with a `--warn` border and a light `--warn` tint. Closable.
- **FAQ:** `<details>` rows divided by hairlines, a 12px-padded summary that turns orange on hover, and a chevron that rotates.
- **Popover** (disguise menu, shortcuts): 12px radius and the floating shadow. Items are 34px rows. The selected item shows an orange check. Escape closes it and focus returns to the button that opened it.
- **Empty state:** a small icon, an h2 and one line of direction, then the next action as buttons ("Browse games", "Pick a random game"). It tells people what to do, never just "nothing here".
- **Undo instead of confirm** for cheap actions ("Removed Drive Mad from favorites. Undo"). A real confirm only for destructive ones (deleting a save).

## Charts (Stats, "Your playtime")

- **One hue:** orange `#e8661c` (`#ec7027` in dark mode).
- **Bars:** at most 24px wide, with 4px rounded tops, on a hairline baseline and a faint grid.
- **Hover:** one shared tooltip with `--ink` as its background.
- **Table view:** every chart has a "Show as table".
- **Sample data:** labelled "Sample data" whenever that's what it shows.
- **Heatmap:** one sequential orange ramp from light to dark.
- **Two measures:** never a dual-axis chart; use two charts instead.

## Words

- **Plain verbs**, and a button says exactly what happens: "Export all", "Import backup", "Play a random favorite".
- **Errors and empty results give direction:** "No game called 'slopr'. Did you mean Slope?"
- **Product names** keep their own spelling: "isotunnel" (lower case), "UBGHyper".
- **Copy pulled from the live pages** stays word for word (see rule 6).

## Accessibility floor

Every page must keep all of these:
- **Contrast:** 4.5:1 for text, 3:1 for large text and icons.
- **Tap targets:** at least 24px on phones.
- **Focus:** a visible 2px orange focus ring on every keyboard stop.
- **Navigation:** a "Skip to content" link first, exactly one h1, and no skipped heading levels.
- **Names:** every icon button has a name and decorative images have `alt=""`.
- **Phone menu:** focus moves into it, stays inside while it's open, and Escape closes it.
- **Reduced motion:** `prefers-reduced-motion` turns off the loading shimmer and the heart pop.

To check all of these at once on the real pages, run `node scripts/qa-layout.js all` (headless Chrome, no network): every page type at 1366x768, 1920x1080 and 390x844, light and dark, for contrast, tap targets, names, headings, the drawer's focus handling, layout shift and reserved ad heights. The lab's `d:\UBGHyper\design-lab\tools\` (`audit.js`, `tabwalk.js`, `shot.js`) still work on the mockup.

## Don't

- A colour per category, gradients, glassy or neon panels, or chunky display type: the rejected "Pop" look.
- Shadows or lifts on cards, image zoom on hover, or fade-in sections.
- All-caps labels, numbered "01 / 02" markers on things that aren't steps, or "→" on links.
- A second sidebar style or a compact icon-only sidebar on any page.
- Showing controls that do nothing, or sample data without a "Sample data" label.
