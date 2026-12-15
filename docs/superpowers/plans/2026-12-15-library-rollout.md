# Library Redesign Rollout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the live look (`redesign.css` + `style.css`) on every page with the approved "Library" design, without changing any URL, title, h1, About text, FAQ or structured data, and ship it in one push during the US school break.

**Architecture:** The mockup in `d:\UBGHyper\design-lab\library\` is rebuilt as plain HTML: one stylesheet (`assets/css/library.css`), one shell partial (`scripts/lib/shell.js`) rendered into every page at build time, and one shared card template (`assets/js/cards.js`) used by both the Node generators and the browser. Three guard scripts are written first so the rebuild cannot quietly lose search copy, break layout, or move ads: `qa-seo-parity.js`, `qa-layout.js`, and the existing QA harnesses.

**Tech Stack:** Static GitHub Pages site, vanilla ES6 in the browser, Node scripts in `scripts/` (no build step for the site), headless Chrome over CDP for layout checks, Python + Pillow only for thumbnails (already done).

**Spec:**
- `DESIGN.md` (repo root): tokens, type, layout, components, the don'ts.
- `d:\UBGHyper\design-lab\LIBRARY-READINESS.md`: what the real build must respect, the layout-shift traps, and the Dec 15 ad layout ("Ad layout for revenue, Dec 15").
- Reference implementation: `d:\UBGHyper\design-lab\library\*.html`, `library.css`, `shell.js`, icon symbols in `d:\UBGHyper\design-lab\shared\lab.js`.

**Schedule:** US schools finish around Fri Dec 18, 2026 and return Mon Jan 4 / Tue Jan 5, 2027. Merge and push by Dec 23 if possible, Dec 28 at the latest, so Google has a week or more to recrawl. Saves v2 and Mods are **separate plans** written after launch (spec: `docs/superpowers/specs/2026-12-14-saves-and-mods-design.md`); they must not delay this one. The sidebar gets no Mods item until Mods ships.

**Where to work:** a git worktree on branch `library` at `d:\UBGHyper\UBGHyper.github.io-library`. It must sit next to `GameList.github.io` and `GamesLists(Active)`, because the generators find the shard clones at `path.resolve(SITE, '..')`. `main` stays checked out in the original folder for hotfixes and receives the bots' commits (hourly ads.txt, daily ratings).

## Global Constraints

- One shell, identical on every page: 244px sidebar, 60px top bar. "Never shrink or swap the sidebar on one page type." Pages only say which item is current.
- "Neutral first. Greys plus a single orange. No gradients, no tinted panels, no colour per category." Orange `#e8661c` (`#c2410c` for text) marks only "you are here", the focus ring, favourites and chart bars. Partner marks: Discord `#5865f2`, isotunnel `#0f7c8c` (`#1fa0b0` dark).
- "Hover is a colour change only." No lifts, shadows, zooms or entrance animations.
- "Keep the live SEO copy word for word": page h1s, About text, FAQs, titles, meta descriptions, canonicals, robots and JSON-LD. Only layout and type change.
- Accessibility floor: 4.5:1 text contrast, 24px tap targets on phones, a visible 2px orange focus ring, "Skip to content" first, exactly one h1, no skipped heading levels, phone menu traps focus and closes on Escape, `prefers-reduced-motion` respected.
- Geist (400/500/600) and Geist Mono are self-hosted. No new external host anywhere (`qa-isolation.js` must pass unchanged).
- No framework, no build step, no npm for the site. Vanilla ES6.
- Never hand-edit generated output (`games/*.html`, `all-games.html`, `unblocked-games-*.html` and the other generated landing pages, `sitemap.xml`). Change `play.html` or the generator, then regenerate.
- No URL changes. New URLs are allowed only where this plan names them (`/games/cat-new.html`, `/games/cat-fixed.html`, `/assets/css/library.css`, `/assets/js/shell.js`, `/assets/js/cards.js`, `/assets/js/search-core.js`, `/assets/fonts/geist-*.woff2`).
- `scripts/set-ad-units.js` stays the only owner of ad units. Every slot reserves its exact box before it fills. No ad above the player. Game-page CLS stays 0. Each unit appears at most once per page. Pubfuture's own div is never touched (IO clause 2(d)); only our `.ad-aads` wrapper may change.
- `analytics.js` stays synchronous in `<head>` straight after the gtag loader, before `camo.js` and `play-new.js`. No GTM.
- Keep these hooks: `#gamesGrid`, `#recentShelf`/`#recentTrack`, `#plyRecList`/`.ply-rec-list`, `.all-games-list`, `meta[name="ubg-page-type"]`, game cards as `<a href="/games/{slug}.html">`, `#navHamburger` (one click handler: `bindNavHamburger()` in camo.js), `data-nav="isotunnel"`, the Discord link `https://discord.gg/HAzcYC52Vt`, every `<!-- UBG-AD:… -->` marker, the `.ad-aads` wrapper class, and every element ID `play-new.js` reads (listed in Task 12).
- Storage keys keep their names and formats: `theme`, `ubg_fav` (legacy `favorites` read-only), `ubg_recent` (JSON array of slugs, newest first, max 50), `ubg_pt`, `ubg_focus`, `ubg_theater`, `ubg_camo` (a preset object, looked up by `id`), `ubg_camo_seen`, `ubg_iso_alert_1`, `ubg_ratings`, `ubg_rated`, and the analytics session keys (`ubg_s_*`, `ubg_session_count`). New keys start with `ubg_`.
- Every automated check routes requests through `scripts/lib/net-guard.js` and fails closed. Test mode is never switchable by URL.

## Review Focus

1. **A returning visitor's saved state.** Someone with `theme=dark`, favourites in `ubg_fav` (or only the legacy `favorites` key), a disguise on, the isotunnel bar closed and playtime in `ubg_pt` must land on the new pages with all of it intact: dark from the first paint, their favourites listed, the disguised title, no announcement bar. Pinned by the seeded-state run in `qa-layout.js` (Task 2), asserted by Tasks 8, 11 and 12.
2. **HTML without JavaScript.** Googlebot's first pass and filters that strip scripts see only the raw HTML. The sidebar's 22 list links, the h1, FAQ text and every game link must be in the HTML, never drawn by script. Pinned by `qa-seo-parity.js` reading raw files (Task 1) and the shell test "no script needed" (Task 4).
3. **Phones (390×844).** The drawer must take focus, keep Tab inside, close on Escape and outside tap, and give focus back to `#navHamburger`. On the game page the ads and "More like this" come before the long write-up. Pinned in `qa-layout.js` at 390×844 (Task 2), asserted for game pages in Task 12.
4. **The Render mirror.** `sync-render.js` runs `set-ad-units.js --clear` and the generators inside `d:\UBGHyper\UBGHyper`. With ads cleared, no empty reserved ad box may remain. The "Blocked at school?" line must stay hidden on the mirror itself. Pinned in Task 15.
5. **Unusual games.** A `buggy` game (`Minecraft-1.21`: baked banner with its `statusnote`), a game with no `/g/` shell (loads from github.io), the longest game name, and a game with no `image`. Each must render without overflow or a broken card. Pinned as fixed cases in `qa-layout.js game` (Task 12) and in `cards.test.js` (Task 6).

---

### Task 1: SEO parity guard and the baseline snapshot

**Files:**
- Create: `scripts/lib/seo-extract.js`, `scripts/lib/seo-extract.test.js`
- Create: `scripts/qa-seo-parity.js`
- Create: `scripts/seo-baseline.json` (generated by the script, committed on the branch only)

**Interfaces:**
- Produces: `extractSeo(html: string) -> { title, description, canonical, robots, h1: string[], jsonld: object[], words: number, gameLinks: string[] }`
  - `jsonld`: every `<script type="application/ld+json">`, parsed, whitespace inside strings collapsed.
  - `words` and `gameLinks` come from the body **minus** `nav`, `header`, `footer`, `[data-shell]`, `.lb-side`, `.lb-top`, `script`, `style`, `noscript`, so the old nav and the new sidebar are both excluded.
  - `gameLinks`: sorted unique `/games/{slug}.html` paths (relative hrefs resolved against the page path).
- Produces CLI: `node scripts/qa-seo-parity.js --snapshot` writes `scripts/seo-baseline.json` keyed by repo-relative file; `node scripts/qa-seo-parity.js [--only <glob>]` compares and exits 1 on any difference.
- Pages covered: every `<loc>` in `sitemap.xml` (757 today, `all-games.html` included), plus the 12 noindexed rival landing pages in `scripts/noindex-landing.js` (a `Set` of slugs).

- [ ] **Step 1: Create the worktree.** `git worktree add ../UBGHyper.github.io-library -b library` from the Pages repo. Copy in the untracked scripts the pipeline needs (`scripts/check-before-push.js`, `scripts/sync-render.js`). Expected: `node scripts/qa-links.js` passes in the worktree.
- [ ] **Step 2: Write the failing tests** in `seo-extract.test.js`:
  - `extracts title, description, canonical, robots` from a fixture with all four.
  - `ignores text and links inside nav, header, footer and [data-shell]`: a fixture with 10 words and one game link in `<nav>` and 5 words in `<main>` gives `words === 5` and no nav link.
  - `parses JSON-LD and normalises whitespace`: `"a  \n b"` becomes `"a b"`.
  - `resolves relative game links`: `games/Slope.html` on `/unblocked-games-66.html` and `../games/Slope.html` on `/games/cat-x.html` both give `/games/Slope.html`.
  - `returns every h1`: two h1s give a two-item array.
- [ ] **Step 3: Run** `node --test scripts/lib/seo-extract.test.js`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement `extractSeo`** with regex and a small tag-aware text stripper (no dependencies). Remove excluded elements by matching their open and close tags with nesting depth, not with a non-greedy regex.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Implement the CLI.** Comparison rules:
  - `title`, `description`, `canonical`, `robots`, `h1` and `jsonld` must be deep-equal.
  - `words` may not fall below 97% of the baseline.
  - `gameLinks` must be a superset of the baseline's.
  - Print one line per difference: `file: field: before -> after`.
- [ ] **Step 7: Snapshot and self-check.** Run `--snapshot`, then the compare. Expected: `PASS 769 pages` (757 sitemap URLs + 12 noindexed landing pages) and exit 0.
- [ ] **Step 8: Commit** the four files: `test: SEO parity guard and pre-redesign baseline`.

### Task 2: Layout and accessibility check in headless Chrome

**Files:**
- Create: `scripts/lib/static-server.js`, `scripts/lib/cdp.js`, `scripts/qa-layout.js`
- Reference: `d:\UBGHyper\design-lab\tools\audit.js` (port its probe), `tabwalk.js`

**Interfaces:**
- Produces: `startServer(root: string) -> Promise<{ origin: string, close(): Promise<void> }>`: serves `root` on 127.0.0.1 with an ephemeral port, correct MIME types for html, css, js, json, webp, png, woff2 and svg.
- Produces: `openPage({ width, height, origin, seed? }) -> Promise<{ send(method, params), goto(path), evaluate(expr), close() }>`:
  - Launches `C:/Program Files/Google/Chrome/Application/chrome.exe` headless with a temp profile.
  - Intercepts every request with `Fetch.enable`. Only `origin` continues; everything else fails with `BlockedByClient` and is recorded as `{ host, classified: net-guard classify(host) }`.
  - `seed` is an object written to localStorage on `origin` before the first navigation. `ubg_test` is always set to `'1'`.
- Produces CLI: `node scripts/qa-layout.js [home|game|cat|landing|inner|all] [--sizes 1366x768,1920x1080,390x844] [--themes light,dark]`. Exits 1 on any failure.

**Checks** (per page × size × theme, ported from `audit.js`):
- no console error or uncaught exception
- no horizontal overflow
- exactly one h1, no skipped heading level
- the first focusable element is a link "Skip to content" to `#main`
- `.lb-side` is 244px wide at ≥960px and a closed drawer below that
- `.lb-side` holds the 5 main links and 22 list links
- exactly one `[aria-current]` inside `.lb-side`, matching the page's expected item
- `.lb-top` is 60px tall
- every `img` has an `alt` attribute, and every button and link has an accessible name
- text contrast is at least 4.5:1, using `audit.js`'s method
- every tap target is at least 24px at 390px
- CLS ≤ 0.01 for 5s after load, and 0 for game pages
- every visible `.ad-aads` wrapper has its reserved min-height before any fill
- at 390px: open the drawer with `#navHamburger`, then check focus is inside `.lb-side`; Tab past the last link wraps to the first; Escape closes it and focus is back on `#navHamburger`

**Seeded-state run** (Review Focus 1). For each page, seed:

```js
{ theme: 'dark', ubg_fav: '["Drive-Mad","Slope"]', ubg_iso_alert_1: '1',
  ubg_camo: JSON.stringify({ id: 'classroom' }), ubg_recent: '["Slope"]' }
  // camo.js looks the preset up by id, so the id alone is enough
```

Then assert:
- `html[data-theme="dark"]` already at `DOMContentLoaded`, recorded by a script added with `Page.addScriptToEvaluateOnNewDocument`
- no visible `#isoAlert`
- `document.title === 'Classroom'` (the `classroom` preset's `title`). Its favicon is on `ssl.gstatic.com` and is blocked like any outside request; `qa-layout.js` fails only on blocked hosts that `net-guard.js` doesn't classify.

The `favorites` and `home` assertions on this seed belong to Tasks 8 and 11.

- [ ] **Step 1: Write `static-server.js` and `cdp.js`,** then a smoke test `scripts/lib/cdp.test.js`:
  - `serves index.html with text/html`
  - `blocks a non-local request`: a page that fetches `https://example.com/x` records host `example.com`, and no network request leaves the machine
- [ ] **Step 2: Run** `node --test scripts/lib/cdp.test.js`. Expected: FAIL, then implement until PASS.
- [ ] **Step 3: Write `qa-layout.js`** with page lists per type:
  - `home`: `/`
  - `game`: `/games/Drive-Mad.html`, `/games/Minecraft-1.21.html`, plus the three Review Focus 5 cases chosen from games.json at run time (first listed game not in `PLAY_SHELLS`, longest `name`, first without `image`)
  - `cat`: `/games/cat-horror.html`, `/games/cat-new.html`
  - `landing`: `/unblocked-games-66.html`, `/minecraft-unblocked.html`, `/cool-ubg-games.html`, `/all-games.html`
  - `inner`: `/about.html`, `/contact.html`, `/privacy.html`, `/favorites.html`, `/stats.html`, `/saves.html`, `/404.html`
- [ ] **Step 4: Run** `node scripts/qa-layout.js all` on the unchanged site. Expected: the generic checks run, and the Library checks fail (no `.lb-side`, no skip link). Save the output as the "before" record in the commit message.
- [ ] **Step 5: Commit:** `test: headless layout and accessibility check (fails until the Library shell lands)`.

### Task 3: Stylesheet, self-hosted Geist, icon set

**Files:**
- Create: `assets/css/library.css`, ported from `design-lab/library/library.css`. Drop every `.lab-*` and `[data-lab-*]` rule; `.lab-ad` becomes `.ad-aads`. Keep the Dec 15 ad rules: `.lb-infeed`, sticky `.lb-side-col > .ad-aads.is-filled`.
- Create: `assets/fonts/geist-latin.woff2`, `assets/fonts/geist-mono-latin.woff2` (variable, latin subset, downloaded once from the Google Fonts CSS for `Geist:wght@400..600` and `Geist+Mono:wght@400`), `assets/fonts/OFL-Geist.txt`.
- Create: `scripts/lib/library-css.test.js`
- Modify: `assets/js/icons.js`. Add the Library symbols from `design-lab/shared/lab.js` as `i-*` ids. Keep the old `icon-*` symbols until Task 14.

**Interfaces:**
- Produces: CSS classes used by every later task. These are the mockup's names, unchanged: `lb-side`, `lb-top`, `lb-item`, `lb-n`, `lb-grid`, `lb-card`, `lb-thumb`, `lb-name`, `lb-meta`, `lb-btn`, `lb-ibtn`, `lb-seg`, `lb-notice`, `lb-skip`, `lb-infeed`, `lb-side-col`, `lb-player`.
- Produces: `@font-face` families `Geist` and `Geist Mono`, `font-display: optional`, same-origin `src`. Pages preload `geist-latin.woff2` with `<link rel="preload" as="font" type="font/woff2" crossorigin>`. `optional` instead of `swap` means a late font never moves text (readiness doc, layout-shift trap 1).

- [ ] **Step 1: Write the failing test** `library-css.test.js`:
  - `every DESIGN.md token has its light and dark value`: assert `--bg #ffffff/#161618`, `--side #f8f8f9/#121214`, `--ink #18181b/#ececef`, `--ink-2 #52525b/#b4b4bd`, `--ink-3 #71717a/#8b8b95`, `--line #e8e8eb/#27272b`, `--hover #f0f0f2/#202024`, `--press #e6e6ea/#2a2a2f`, `--accent #e8661c/#f37b32`, `--accent-ink #c2410c/#f37b32`, `--ok #15803d/#4ade80`, `--warn #b45309/#fbbf24`, `--discord #5865f2/#7984f5`, `--iso #0f7c8c/#1fa0b0`, `--iso-ink #0b6672/#3fbfce`
  - `no external url()`: no `url(http`, and no `fonts.googleapis`
  - `Geist faces are optional and same-origin`
  - `no hover transform or box-shadow on cards`: no `transform` inside any `:hover` rule, and no `box-shadow` on `.lb-card`
- [ ] **Step 2: Run** `node --test scripts/lib/library-css.test.js`. Expected: FAIL, file missing.
- [ ] **Step 3: Port the CSS, add the fonts and the icons.**
- [ ] **Step 4: Run the test, then `node scripts/qa-isolation.js`.** Expected: PASS and "ALL ISOLATION CHECKS PASSED".
- [ ] **Step 5: Commit:** `feat(library): stylesheet, self-hosted Geist, icon set`.

### Task 4: Shell partial and the script that applies it

**Files:**
- Create: `scripts/lib/shell.js`, `scripts/lib/shell.test.js`, `scripts/apply-shell.js`
- Modify: `scripts/gen-cat-pages.js`, `scripts/gen-landing-pages.js` (call `renderShell`), `scripts/gen-game-pages.js` (mark the game's category current)
- Modify (by running `apply-shell.js`): `index.html`, `play.html`, `favorites.html`, `stats.html`, `saves.html`, `about.html`, `contact.html`, `privacy.html`, `404.html`, `cool-ubg-games.html`, `free-online-games.html`

**Interfaces:**
- Produces: `renderShell({ current, currentKind = 'page', games }) -> { boot, skip, side, top, notice }`:
  - `current` is one of `'home'`, `'favorites'`, `'stats'`, `'saves'`, `'about'`, `'cat:<tag>'`, `'cat:new'`, `'cat:fixed'` or `''`.
  - `games` is the parsed games.json array. Listed means `status !== 'broken'`.
  - `boot`: an inline `<script>` for `<head>`. Before first paint it sets `data-theme` from `theme` (light by default), adds `html.iso-closed` when `ubg_iso_alert_1` is set, and adds `html.lb-focus` when `ubg_focus === '1'`.
  - `side`: logo; the main nav Games `/` (count = listed), Favorites `/favorites.html` (count filled by `shell.js`), Stats, Saves, About; "Categories": New `/games/cat-new.html`, Recently fixed `/games/cat-fixed.html` (both counts from `scripts/lib/lists.js`, below), then the 20 tags alphabetically as `/games/cat-{tag}.html` with gen-cat-pages' labels; the footer with Discord, isotunnel with "Out now", and the backup line as live (`<p class="ubg-backup" hidden>` plus its inline show-on-github.io script, copied from `index.html:93`).
  - `top`: `#navHamburger` (`aria-label="Open menu"`, `aria-expanded="false"`); the search form `action="/"` with `#q`, `placeholder="Search {floor(listed/10)*10}+ games"`, the `/` hint and an empty `#lbAc` listbox; Disguise `#camoBtn` with `#camoMenu`; the theme button; `#installBtn hidden`.
  - `notice`: the isotunnel bar `#isoAlert`, with camo.js's exact sentence and link. It is hidden by CSS under `html.iso-closed`, so it never shifts the page.
- Produces: `isRecentlyFixed(g, now = new Date()) -> boolean` in `assets/js/cards.js`, created here holding only this function and its UMD wrapper (`window.UBGCards` / `module.exports`); Task 6 adds the templates. The rule is `app.js:258`'s, unchanged (`fixed` within 30 days, never for `buggy` or `broken`). `app.js` deletes its copy and calls `UBGCards.isRecentlyFixed`.
- Produces: `listCounts(games) -> { new: number, fixed: number }` in `scripts/lib/lists.js`, which requires `isRecentlyFixed` from `assets/js/cards.js`, so the rule exists once.
- Produces: markers `<!-- UBG-SHELL:boot -->…<!-- /UBG-SHELL:boot -->` (in `<head>`), and `:skip`, `:side`, `:top`, `:notice` (in `<body>`). `apply-shell.js` replaces what sits between each pair and is idempotent.
- Produces: `node scripts/apply-shell.js [--check]`. `--check` exits 1 if any page's shell is stale, for example after a games.json change.
- Game pages: `play.html` gets `current: ''`. `gen-game-pages.js` adds `aria-current="true"` to the `href="/games/cat-{firstTag}.html"` sidebar link with `rep()`, so a missing link fails the build loudly.

- [ ] **Step 1: Write the failing tests** in `shell.test.js` (fixture: a 6-game array covering 3 tags, one `new`, one `fixed` 5 days ago, one `fixed` 40 days ago, one `broken`):
  - `main nav hrefs and labels`
  - `lists: New and Recently fixed first, then tags alphabetically, each with its count`: Recently fixed counts 1, not 2
  - `exactly one aria-current, with kind true for a game page`
  - `partner links`: exact Discord and isotunnel hrefs, `data-nav="isotunnel"`, "Out now"
  - `menu button contract`: `id="navHamburger"`, `aria-expanded="false"`
  - `search placeholder rounds down to tens`: 726 listed gives "Search 720+ games"
  - `no script needed`: `side` and `top` contain no `<script`, except the backup line's existing inline script
  - `apply is idempotent`: applying to a fixture page twice gives the same bytes
- [ ] **Step 2: Run** `node --test scripts/lib/shell.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `shell.js`, `lists.js` and `apply-shell.js`. Place the markers in the 11 hand pages: `boot` right after the `analytics.js` tag, the rest at the top of `<body>`. Wire up the generators.
- [ ] **Step 4: Run the tests, then `node scripts/apply-shell.js && node scripts/apply-shell.js --check`.** Expected: PASS, then "shell up to date (11 pages)".
- [ ] **Step 5: Commit:** `feat(library): one shell partial for every page`.

### Task 5: Shell behaviour (search, menu, disguise, theme, install)

**Files:**
- Create: `assets/js/search-core.js` (UMD: `window.UBGSearch` in the browser, `module.exports` in Node), `scripts/lib/search-core.test.js`
- Create: `assets/js/shell.js`
- Modify: `assets/js/camo.js` (`initCamo`, `bindNavHamburger`, `showIsoAlert`)

**Interfaces:**
- Produces: `levenshtein(a: string, b: string) -> number`; `suggest(q: string, games: Game[], n = 6) -> Game[]`, ranked: name starts with q, then a word starts with q, then contains q, then tag match, ties by name; `didYouMean(q: string, games: Game[]) -> Game | null`, the closest name within distance `max(2, floor(q.length / 3))`.
- `shell.js` (deferred, every page):
  - Fetches `/assets/games.json` once, on the first focus of or input to `#q`.
  - Suggestions: arrow keys, Enter opens `/games/{slug}.html`, and "No game called 'x'. Did you mean Y?" when there's no match.
  - `/` focuses search unless typing.
  - The theme button toggles `data-theme` and saves `theme`.
  - `#installBtn` appears only after `beforeinstallprompt`.
  - The Favorites count comes from `ubg_fav`, falling back to `favorites`.
  - Closing `#isoAlert` sets `ubg_iso_alert_1` and adds `html.iso-closed`.
- `camo.js`:
  - `initCamo(origTitle)` builds the `#camoMenu` popover from `PRESETS`, grouped "School" and "Microsoft" as in the mockup. Selected items get an orange check, "Turn off" shows only while a disguise is on, Escape closes the popover and focus returns to `#camoBtn`, and the backtick shortcut still works.
  - `bindNavHamburger()` stays the only menu handler. It toggles `html.lb-drawer`, moves focus into `.lb-side`, traps Tab, closes on Escape or an outside tap, and returns focus to `#navHamburger`.
  - `showIsoAlert()` no longer builds DOM. It only removes a static `#isoAlert` when the key is set, for pages cached before launch.

- [ ] **Step 1: Write the failing tests** in `search-core.test.js` (fixture: Slope, Slope 2, Drive Mad, Drift Boss, Granny):
  - `levenshtein('kitten', 'sitting') === 3`
  - `suggest('slo')` gives `['Slope', 'Slope 2']` first
  - `suggest('mad')` includes Drive Mad
  - `didYouMean('slopr').name === 'Slope'`
  - `didYouMean('zzzzzz') === null`
- [ ] **Step 2: Run** `node --test scripts/lib/search-core.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `search-core.js`, then `shell.js`, then the camo.js changes.
- [ ] **Step 4: Run the tests, then `node scripts/qa-layout.js inner --sizes 390x844`.** Expected: the unit tests PASS, and the drawer checks pass on pages already carrying the shell (the inner pages' content checks may still fail until Task 7).
- [ ] **Step 5: Commit:** `feat(library): search suggestions, phone menu, disguise menu, theme, install`.

### Task 6: One card template for generators and browser

**Files:**
- Modify: `assets/js/cards.js` (created in Task 4 with `isRecentlyFixed`)
- Create: `scripts/lib/cards.test.js`

**Interfaces:**
- Produces: `cardHtml(g: Game, { thumb: string, fav?: boolean, eager?: boolean, now?: Date }) -> string`. Markup: `<a class="lb-card" href="/games/{encodeURIComponent(url)}.html">`, then the thumbnail `<img alt="" width="200" height="200" loading="lazy|eager" decoding="async">` with the inner hairline, `.lb-name` (escaped), `.lb-meta` (the first tag's label), "New" (`.lb-new`, orange text) when `g.new`, "Fixed" (`.lb-fixed`, green text) when `isRecentlyFixed(g, now)`, and the heart button `data-fav="{url}"` with `aria-label="Add {name} to favorites"`, `aria-pressed` set from `fav`.
- Produces: `rowHtml(g, { thumb, meta }) -> string`, the compact row for "Continue playing", "More like this" and search suggestions: `<a class="lb-row" href="/games/{url}.html">`, a 44px icon, the name, and one meta line.
- The thumbnail comes from the caller: `gameThumb(g)` in the browser, `gameThumbView(g)` in the generators. With no image, render the `.lb-thumb` box empty (no `<img>`).

- [ ] **Step 1: Write the failing tests** in `cards.test.js`:
  - `href is the canonical game page and the name is escaped`: name `A<b>&"c` comes out escaped
  - `New and Fixed labels`: `fixed` 5 days ago shows Fixed, 40 days ago doesn't; `buggy` never shows Fixed
  - `no image gives an empty thumbnail box, not a broken img`
  - `heart button has a name and the pressed state`
  - `rowHtml carries the meta line`
- [ ] **Step 2: Run** `node --test scripts/lib/cards.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `cards.js`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(library): shared card and row templates`.

### Task 7: About, Contact, Privacy and 404

**Files:**
- Modify: `about.html` (layout from `design-lab/library/about.html`, with "On this page"), `contact.html` and `privacy.html` (layout from `doc.html`), `404.html` (from `library/404.html`; its did-you-mean uses `search-core.js` and suggestions use `cards.js`). Each loads `library.css` instead of `redesign.css`.

**Interfaces:**
- Consumes: the shell markers from Task 4, `cardHtml`/`rowHtml` from Task 6, `UBGSearch.didYouMean` from Task 5.

- [ ] **Step 1: Run** `node scripts/qa-layout.js inner` and `node scripts/qa-seo-parity.js --only about.html,contact.html,privacy.html`. Expected: layout FAIL for these four, parity PASS (nothing has changed yet).
- [ ] **Step 2: Rebuild the four pages.** Move every paragraph, heading and list of the live text into the new layout unchanged.
- [ ] **Step 3: Run both again.** Expected: both PASS for these pages. A parity failure on `words` or `h1` means text was lost: restore it, never update the baseline.
- [ ] **Step 4: Commit:** `feat(library): about, contact, privacy and 404 pages`.

### Task 8: Favorites, Stats and Saves

**Files:**
- Modify: `favorites.html`, `assets/js/favorites.js`. Cards via `cardHtml`. Removing a favourite shows "Removed {name} from favorites. Undo" (undo restores the position). Empty state as in the mockup ("Browse games", "Pick a random game").
- Modify: `stats.html`. Charts as in `library/stats.html`: one orange hue, bars up to 24px, a shared tooltip, "Show as table", the heatmap ramp. **Remove the Chart.js `<script>` from cdn.jsdelivr.net**, and the inline helper copies that duplicate utils.js; load `utils.js` instead, so thumbnails use `gameThumb()` with its `?v=` hash.
- Modify: `saves.html`. The Library look of the **current** features, from `library/saves-v1.html`. Keep `SYSTEM_KEYS`/`isSiteKey()`, the v1 export format, the Cookie Clicker editor and the 25 MB import cap exactly. Saves v2 is a later plan.

**Interfaces:**
- Consumes: Tasks 4–6.

- [ ] **Step 1: Add the page-specific seeded assertions** to `qa-layout.js`:
  - favorites lists exactly Drive Mad and Slope
  - a second seed with only legacy `favorites: '["Granny"]'` lists Granny
  - stats with a seeded `ubg_pt` (two games, 3 days) shows 3 bars and a working "Show as table"
  - saves lists the seeded `ubg_fav` key as a site key, not a game save

  Run `node scripts/qa-layout.js inner`. Expected: FAIL.
- [ ] **Step 2: Rebuild the three pages.**
- [ ] **Step 3: Run** `node scripts/qa-layout.js inner`, `node scripts/qa-isolation.js` and `node scripts/qa-analytics.js`. Expected: all PASS. Isolation now shows one host fewer in use (Chart.js gone).
- [ ] **Step 4: Commit:** `feat(library): favorites, stats and saves pages`.

### Task 9: Category pages, the New and Recently fixed lists, category ads

**Files:**
- Modify: `scripts/gen-cat-pages.js`. Template from `library/cat.html`; cards via `cardHtml`; shell `current: 'cat:<tag>'`; keep each page's title, meta, h1, intro, ItemList/CollectionPage/FAQ JSON-LD and FAQ text exactly.
- Create: `scripts/lib/ad-blocks.js`, `scripts/lib/ad-blocks.test.js`
- Generated: `games/cat-*.html` (20), plus new `games/cat-new.html` and `games/cat-fixed.html`

**Interfaces:**
- Produces: `readAdBlock(file: 'index.html'|'play.html', placement: string) -> string`: the text between `<!-- UBG-AD:{placement} -->` and `<!-- /UBG-AD:{placement} -->` in that file, or `''` when the placement is empty or cleared. Category pages copy their ads from there, so `set-ad-units.js` stays the only owner, and `--clear` on the mirror clears them too.
- Category ads:
  - `rail-left` and `rail-right` from `play.html`, shown from 1600px and 1100px.
  - The homepage unit (`top` from `index.html`) as an in-grid row (`.lb-infeed`, `grid-row: 3`, min-height 250px, ≥760px only), and only on lists with more than 12 games.
- `cat-new.html` (games with `new`) and `cat-fixed.html` (the 30-day rule): `<meta name="robots" content="noindex,follow">`, not in the sitemap (`gen-game-pages.js` builds the sitemap's category list from tags only; confirm it stays that way). Titles: "New Unblocked Games | UBGHyper" and "Recently Fixed Games | UBGHyper".

- [ ] **Step 1: Write the failing tests** in `ad-blocks.test.js`:
  - `returns the block between markers`
  - `returns '' for an empty or missing placement`
  - `never returns the markers themselves`
- [ ] **Step 2: Run.** Expected: FAIL. Implement `readAdBlock`. Run again. Expected: PASS.
- [ ] **Step 3: Rebuild the generator,** then run `node scripts/gen-cat-pages.js`.
- [ ] **Step 4: Run** `node scripts/qa-seo-parity.js --only games/cat-*`, `node scripts/qa-layout.js cat` and `node scripts/qa-links.js`. Expected:
  - parity PASS for all 20 category pages
  - layout PASS: card count equals the tag's listed games; rails at their breakpoints; in-grid row present on horror (57 games) and absent on rpg (11 games)
  - links PASS, with the sitemap still at 757 URLs
- [ ] **Step 5: Commit** the generator, the lib and the generated pages: `feat(library): category pages, New and Recently fixed lists`.

### Task 10: Landing pages and the A–Z list

**Files:**
- Modify: `scripts/gen-landing-pages.js` (template from `library/landing.html`: intro, "Most popular" and "Recently added" grids, then the long text beside the FAQ, then the link rows; cards via `cardHtml`)
- Modify: `cool-ubg-games.html`, `free-online-games.html` (hand-made; same layout, same text)
- Modify: `scripts/gen-game-pages.js`, the `all-games.html` section (A–Z by letter with a sticky letter bar; keep the `.all-games-list` class)
- Generated: the 16 landing pages and `all-games.html`

**Interfaces:**
- Consumes: Tasks 4 and 6.

- [ ] **Step 1: Run** `node scripts/qa-layout.js landing`. Expected: FAIL.
- [ ] **Step 2: Rebuild** the generator sections and the two hand pages, then regenerate with `node scripts/gen-landing-pages.js && node scripts/gen-game-pages.js`.
- [ ] **Step 3: Run** `node scripts/qa-seo-parity.js --only "*.html"`, `node scripts/qa-layout.js landing` and `node scripts/qa-links.js`. Expected: all PASS, including the 12 noindexed rival pages, which keep `noindex,follow`.
- [ ] **Step 4: Commit:** `feat(library): landing pages and A–Z list`.

### Task 11: Homepage

**Files:**
- Modify: `index.html`:
  - the live h1 and subtitle word for word
  - "Continue playing" (`#recentShelf` > `#recentTrack`), filled by an inline script straight after its markup from `ubg_recent`, so it is drawn before first paint (readiness trap 2), and hidden when empty
  - "All games": the `.lb-seg` sort control (Default, A–Z, Most played, Newest, as live) and the tile-size control (desktop only); `#gamesGrid` holding one static child, the in-grid ad wrapper `.lb-infeed`, which sits **last** in the DOM
  - "Most popular right now", `p.hub-also`, About and the 15 FAQs (verbatim)
  - `noscript` list (the four retired slugs stay removed)
- Modify: `assets/js/app.js`:
  - render with `cardHtml`
  - search through `UBGSearch` (delete its own `levenshtein`/`fuzzyMatch`)
  - keep `?q=` filtering
  - `?cat=<tag>` does `location.replace('/games/cat-<tag>.html')`
  - delete `buildChips`/`chipBtn` (the sidebar replaces the chips)
- Modify: `scripts/set-ad-units.js`, the `index.html` override for `top`: a box inside `.lb-infeed`, min-height 250px, wrapper hidden below 760px. `mobile` (Adsterra 320x50) goes above the grid, below 760px only.

**Interfaces:**
- `app.js` grid redraws must never move or recreate the ad wrapper. Remove only `.lb-card` children, then `grid.insertBefore(fragment, infeed)`. CSS places `.lb-infeed` at `grid-row: 3`. When fewer than two full rows are shown, `app.js` adds `.lb-few` to the grid, and `.lb-few .lb-infeed { grid-row: auto }` lets it fall after the cards.

- [ ] **Step 1: Add the home assertions** to `qa-layout.js`:
  - the first card's top is at most 450px at 1366×768 (measured 419px in the mockup)
  - `#gamesGrid` holds at least 24 game links
  - **ad identity:** tag `.lb-infeed` with `el.__probe = 1`, observe `#gamesGrid` for removals, type "slope" into `#q` then clear it, and assert the same element is still connected, `__probe` is still set, and it was never removed
  - the seeded Continue playing row shows Slope

  Run `node scripts/qa-layout.js home`. Expected: FAIL.
- [ ] **Step 2: Rebuild** `index.html` and `app.js`, then run `node scripts/set-ad-units.js`.
- [ ] **Step 3: Run** `node scripts/qa-layout.js home`, `node scripts/qa-seo-parity.js --only index.html`, `node scripts/sync-game-count.js` (expected: no change), `node scripts/qa-links.js` and `node scripts/qa-analytics.js`. Expected: all PASS.
- [ ] **Step 4: Commit:** `feat(library): homepage`.

### Task 12: Game pages

**Files:**
- Modify: `play.html` (structure from `library/game.html`)
- Modify: `assets/js/play-new.js` (selectors only where markup moved; recs via `rowHtml`)
- Modify: `scripts/gen-game-pages.js` (update every `rep()` anchor in lockstep with play.html; bake the h1 "{name} Unblocked", with "Unblocked" in `--ink-3`, under the player; bake the buggy banner, recs and current category)
- Modify: `scripts/set-ad-units.js` (`play.html` placements)
- Generated: all 726 `games/*.html`

**Interfaces:**
- Keep every ID `play-new.js` reads: `canonicalTag plyAboutCard plyActiveTime plyBuggyBanner plyBuggyDismiss plyBuggyText plyChartSection plyCrumbGame plyCtrlBar plyCtrlTag plyCtrlTitle plyDetails plyFavBtn plyFocusBtn plyFullscreen plyIframe plyInfoLink plyLayout plyLoadBg plyLoadHint plyLoadName plyLoading plyOpenTime plyPopout plyRecCard plyRecList plyRestart plyShareBtn plyShortcutBtn plyShortcutPop`, and `window.gameUrl` before the deferred scripts.
- Player box: `width: max(720px, min(1760px, (100vh - 190px) * 16 / 9))` with a 16:9 aspect ratio (4:3 on phones). The control bar sits directly under it.
- Below the player: on the left the title, description, tags, rating and "Your playtime" (both with a fixed min-height, readiness trap 5), then the write-up. On the right a 320px `.lb-side-col`:
  - "More like this" (`#plyRecCard` > `#plyRecList`, baked)
  - `UBG-AD:sidebar-top` (300×250)
  - `UBG-AD:sidebar` (300×250)
- Sticky only after fill: an inline script in the page (not in the CMP block) watches each `.lb-side-col > .ad-aads` with the same `filled()` test `COLLAPSE_TAG` uses, and adds `.is-filled`. CSS makes `.is-filled` sticky at `top: 80px` (sidebar-top) and `top: 348px` (sidebar), and never when the viewport is under 640px tall or 960px wide.
- `UBG-AD:strip` (728×50, 320×50 on phones) sits directly under the control bar. `rail-right` shows from 1340px, `rail-left` from 1600px. No placement above the player.
- On phones the side column (ads and recs) comes before the write-up.

- [ ] **Step 1: Add the game assertions** to `qa-layout.js`:
  - at 1366×768 and 1920×1080 the player and the control bar are fully inside the viewport at scroll 0
  - CLS is 0
  - no `.ad-aads` ends above the player's top
  - Minecraft-1.21 shows the banner with its `statusnote`, in the raw HTML
  - `#plyRecList` holds at least 3 links in the raw HTML
  - `aria-current="true"` sits on the game's first-tag category link
  - **sticky after fill:** with no fill, `.lb-side-col > .ad-aads` is not sticky; after the test inserts a 300×250 `<div>` into the Pubfuture div, it gains `.is-filled` and `position: sticky`
  - at 390×844 `#plyRecCard` comes before the write-up
  - the Review Focus 5 cases render without overflow

  Run `node scripts/qa-layout.js game`. Expected: FAIL.
- [ ] **Step 2: Rebuild `play.html`, `play-new.js` and the generator anchors,** then run `node scripts/set-ad-units.js && node scripts/gen-game-pages.js`. A `rep()` throw means an anchor moved: fix the anchor in both files.
- [ ] **Step 3: Run** `node scripts/qa-layout.js game`, `node scripts/qa-seo-parity.js --only "games/*"`, `node scripts/qa-analytics.js`, `node scripts/qa-isolation.js` and `node scripts/qa-links.js`. Expected: all PASS; parity covers all 726 game pages.
- [ ] **Step 4: Commit** `play.html`, `play-new.js`, the generator, `set-ad-units.js` and the regenerated pages: `feat(library): game pages`.

### Task 13: Take the old look out and update the docs

**Files:**
- Delete: `assets/css/redesign.css`, `assets/css/style.css`, `assets/js/render.js`, `assets/js/play.js`, `assets/js/stats.js` (none is loaded by any page; verify first), and the old `icon-*` symbols in `icons.js` once nothing uses them.
- Modify: `sw.js` (`CACHE = 'ubghyper-v9'`, so old cached files are dropped), `DESIGN.md` (status: live; the reference implementation is now the site), `CLAUDE.md`:
  - the nav is emitted by `scripts/lib/shell.js` and applied by `apply-shell.js` (replace the "four generators plus ten hand pages" paragraph)
  - "When Adding a Game": `node scripts/apply-shell.js` after `gen-thumbs.js` (sidebar counts)
  - the QA list: `qa-seo-parity.js`, `qa-layout.js`
  - `scripts/sync-render.js` needs no change (hand pages arrive already applied)

- [ ] **Step 1: Check** with `grep -rlE "redesign\.css|style\.css|render\.js|/play\.js|stats\.js|#icon-" --include=*.html --include=*.js . | grep -v "^./g/"`. Expected: no output (fix any hit before deleting).
- [ ] **Step 2: Delete the files and edit the docs.**
- [ ] **Step 3: Run** `node scripts/qa-links.js`, `node scripts/qa-layout.js all` and `node scripts/qa-seo-parity.js`. Expected: all PASS.
- [ ] **Step 4: Commit:** `chore(library): remove the old stylesheets and scripts; docs`.

### Task 14: Catch up with main and run every check

**Files:**
- Merge `main` into `library`. Conflicts are expected in generated files from the bots: `games/*.html`, `sitemap.xml`, `scripts/sitemap-hashes.json`, `ads.txt`, `assets/ratings.json`.

- [ ] **Step 1: Merge.** `git merge main`:
  - for `ads.txt`, `assets/ratings.json`, `scripts/ads-txt-extra.txt`: take main's version (`git checkout --theirs`)
  - for every generated HTML file and the sitemap: take the branch's version (`git checkout --ours`), then regenerate
- [ ] **Step 2: Run the full pipeline:** `gen-thumbs.js` → `apply-shell.js` → `gen-landing-pages.js` → `gen-cat-pages.js` → `gen-game-pages.js` → `sync-game-count.js`. Expected: no script throws.
- [ ] **Step 3: Run every check:** `qa-links.js`, `qa-analytics.js`, `qa-isolation.js`, `qa-seo-parity.js`, `qa-layout.js all`, `apply-shell.js --check`, `gen-thumbs.js --check`, then the unit tests: `node --test scripts/lib/`. Expected: all PASS. Run `qa-playable.js` (network) last; its failures must match main's.
- [ ] **Step 4: Owner review.** Serve the branch locally (`node scripts/lib/static-server.js` CLI or Live Preview) and send the owner the homepage, one game page and one category page at 1366×768 and 390×844. Wait for the go-ahead.
- [ ] **Step 5: Commit the merge.**

### Task 15: Launch

- [ ] **Step 1: Merge into main and push** (`git checkout main && git merge --ff-only library && git push origin main`; if the bots moved main, merge again and re-run Task 14 Steps 2–3). Expected: the pre-push hook passes.
- [ ] **Step 2: Sync the mirror:**
  - Run `node scripts/sync-render.js --write`.
  - In `d:\UBGHyper\UBGHyper`, run `git diff --ignore-cr-at-eol --stat` and check for no surprises.
  - Run the checks there: `grep -c "pf-2" index.html play.html games/Drive-Mad.html` (expected 0) and a `qa-layout.js home` run against the mirror folder. Expected: no `.ad-aads` wrapper with a reserved height, and the backup line still hidden on the mirror.
  - Commit and push.
- [ ] **Step 3: Live smoke check, about 2 minutes after the push:**
  - `curl -s -o /dev/null -w "%{http_code}"` returns 200 for `/`, `/games/Drive-Mad.html`, `/games/cat-horror.html`, `/assets/css/library.css`, `/assets/fonts/geist-latin.woff2`, and the same paths on `ubghyper.onrender.com`.
  - `node scripts/qa-deployed.js` passes.
- [ ] **Step 4: Owner actions in Search Console:**
  - Sitemaps: confirm the last read date is after the launch.
  - URL Inspection → "Request indexing" for `/`, `/games/cat-horror.html` and the 10 most-played unindexed games (from `memory/indexing-gap.md`).
  - Watch Coverage and Core Web Vitals until Jan 4.
- [ ] **Step 5: Remove the worktree** (`git worktree remove ../UBGHyper.github.io-library`) once main has the merge.
