# Saves v2 and a Mods tab: design

Date: 2026-12-14. Status: waiting for the owner's approval.
Mockups: `d:\UBGHyper\design-lab\library\saves.html` and `mods.html` (run `node serve.js` in `d:\UBGHyper\design-lab`, then open http://localhost:5640/lab/library/saves.html). The previous Library saves mockup is kept as `saves-v1.html`.

## Why

The owner wants the Saves page to become something players can actually rely on and do more with. Today it isn't, for four reasons found in the code:

1. **Most saves are invisible.** 497 GameList wrappers run their game from `freeonlinewebtools.github.io`, a different origin. `saves.html` can only read `ubghyper.github.io` storage, so none of those saves are listed. A `save-bridge.html` used to cover this. It was deleted in April 2026, when the site moved off ubghyper.com.
2. **It only reads localStorage.** Unity, Godot, GameMaker, Construct, Eaglercraft and the .NET ports (Celeste, Terraria, Stardew) save to IndexedDB or the Origin Private File System. Those saves never appear, even on the right origin.
3. **Saves are listed by raw key, not by game.** A player can't find "my Drive Mad save".
4. **Saves don't move with the player.** github.io and the Render mirror keep separate storage, and there is no per-game backup.

The owner also wants a **Mods tab like Saves** for "a select few games they can install mods for, or games they can edit the files of". Their decision on where mods come from: **curated for code, player uploads for data**. Mods that are code are only the ones we have checked and copied to our own repos. Players may add their own files only when the file is data (maps, resource packs, levels), because data can't run code on the site.

## Goals

- **Saves lists every game's saves**, from both origins and from localStorage, IndexedDB and OPFS, grouped by game with its name and icon. The most recently changed game comes first.
- **Per-game actions:**
  - Back up this game (one file), Restore from a file, Delete all.
  - Earlier versions, which can be restored.
  - A Play link.
- **Earlier versions:** a copy is taken automatically before every change made on the Saves page (edit, restore, delete) and once a day while the game is played. The last 10 per game are kept.
- **Editors:**
  - Keep the existing ones (Cookie Clicker fields, JSON, Base64, URL-encoded, hex).
  - Add a key/value editor for Unity `PlayerPrefs` and a text editor for text game files (XML, INI).
  - Binary files can be downloaded and replaced, not edited.
- **Matching saves to games:** automatic where possible. Anything unmatched shows under "Not matched to a game", where the player can pick the game themselves.
- **Backups:** Export all and Import backup use a new v2 file format. Old v1 backups from the current page still import.
- **Partial loads are explained:** if the other origin can't be reached (it's github.io, which some school filters block), the page shows a warning line with "Try again" and lists what it could read.
- **A new Mods page, linked in the main nav after Saves.** It lists only games from a curated catalog, in three kinds:
  - **Turn mods on.** Curated code mods the player switches on and off: **Sandboxels** (it has its own loader, and 290 described mods already sit in our copy) and **Cookie Clicker** (built-in mod API; mods to be copied into our repo).
  - **Add your own files.** Players add data files that are stored with the game: **Half-Life** (maps) and **Sonic 3 A.I.R.** (mods as .zip), pending the check in "Risks".
  - **Mod menu in the game.** The game already has one; the page says how to reach it: **Polytrack Modded** and **Eaglercraft** (resource packs).

## Non-goals

- Accounts, cloud sync or any server: everything stays in the player's browser and in files they download.
- Player-supplied code mods of any kind.
- Saves for the 11 `external` games hosted on other people's github.io. Their storage is on origins we don't control.
- Editing binary save formats other than Unity PlayerPrefs.
- Moving games to a different origin.

## Anti-goals (would be a failure even if it works)

- **Any existing save is lost or orphaned.** This rules out moving games onto `/g/` shells on github.io (see Approaches).
- **The helper answers a page that isn't ours.** It can read and write every game's storage, so its origin allowlist is the security boundary.
- **A mod or a file loads from an outside host.** School filters block them, `qa-isolation.js` rejects new hosts, and an outside host can change what it serves.
- **An import writes the site's own keys.** The `isSiteKey()` guard from 2026-10-24 stays: a "save file" from Discord must not plant `ubg_*` data.
- **A game is listed as moddable when it doesn't actually work.** Every catalog entry is tested in the real game before it ships.

## Constraints

- **The site itself:** static GitHub Pages, no build step, vanilla JS, no npm. New localStorage and IndexedDB names start with `ubg_`.
- **Storage partitioning:** Chrome partitions third-party storage by top-level site. The test on 2026-12-14 (`d:\UBGHyper\design-lab\spike-partition\`, Chrome 158) found two things:
  - A helper one frame deep on the saves page sees the same localStorage **and** IndexedDB as a game nested two frames deep in the player, because both sit under the same top-level site.
  - The same helper opened as a top-level page sees nothing.

  So the helper must always be embedded by our pages. It is never opened directly.
- **Two deploy repos:** the Render mirror (`UBGHyper` repo) gets the same pages. There, the `/g/` shell games run on the Render origin, so its Saves page reads them directly. Only the ~98 games without a shell use the helper there.
- **The nav is emitted from 4 generators plus the hand-maintained root pages** (CLAUDE.md "Nav is identical on every page"). Adding Mods means all of them, `cool-ubg-games.html` and `free-online-games.html` included. `DESIGN.md`'s main-nav list gains Mods with a puzzle icon.
- **Shard changes need a re-pin:** push the shard, run `gen-cdn-manifest.js`, then `gen-play-shell.js`, then the page generators.
- **Analytics:** any new event goes through `window.ubgTrack` with its required params declared in `analytics.js`. Only valid slugs, never file names or keys. Run `qa-analytics.js` and `qa-isolation.js` after.
- **The Library redesign isn't live.** The live pages use `redesign.css`. See open question 1.

## Approaches considered

1. **One helper page on each game origin, shared by both tabs (chosen).**
   - A small `ubg-bridge.html` is published on the `freeonlinewebtools.github.io` origin, in one shard repo.
   - The Saves page, the Mods page and the player embed it hidden, and talk to it with `postMessage`.
   - Our own origin needs no helper: the page reads its storage directly through the same interface.
   - Every save stays where it is.
   - Cost: a file in a shard (push and re-pin), and one small extra request on pages that use it.
2. **Move every game onto one origin** by using the `/g/` shells on github.io too. Both pages would get simpler, but every existing save for ~497 games would be orphaned, and ~98 games have no shell. Rejected (anti-goal 1).
3. **Per-game panels in the player only, no tabs.** These still need the helper, because the player can't reach the other origin either, and the owner asked for a tab. Kept as an optional extra, not a replacement.

## How it works

### Storage layer (shared by Saves, Mods and the player)

- **One module, e.g. `assets/js/storage-hub.js`,** exposes the same async interface for each origin:
  - `list()`: entries with kind (local / idb / opfs), id, size and modified time where known.
  - `read(id)`, `write(id, value)`, `remove(id)`.
  - `exportGame(entries)` and `importGame(pack)`.
- **For the site origin** it works directly. For `freeonlinewebtools.github.io` it sends the same calls to the hidden helper frame.
- **The helper (`ubg-bridge.html`):**
  - Answers only `ubghyper.github.io`, `ubghyper.onrender.com` and localhost. It checks `event.origin` on every message and replies only to `event.source` with that origin as the target.
  - Never evaluates anything, and caps message sizes.
  - Lives at a fixed path in one shard, e.g. `https://freeonlinewebtools.github.io/gamelist2.github.io/ubg-bridge.html`. Any shard on that origin works.
  - Times out after ~8 s, which produces the "Some saves couldn't be loaded" line.
- **IndexedDB:**
  - Enumerate databases with `indexedDB.databases()`. For each one, open it without a version, then read stores, key paths, indexes and records.
  - Values travel over `postMessage` as structured clones.
  - In backup files they are encoded with tagged wrappers (`Uint8Array`, `ArrayBuffer`, `Blob`, `Date` → `{"$t": …, "b64": …}`).
  - Restoring writes into the existing database and store. If the database is missing, it is created at the recorded version with the recorded stores and indexes.
- **Exclude caches, which aren't saves:** `UnityCache`, `EM_PRELOAD_CACHE` and any name matching `/cache/i`, plus our own `ubg_*` databases on the site origin. The builder may extend this list after looking at real data.
- **OPFS:** list and read files under `navigator.storage.getDirectory()`. Which ports actually keep saves there (Celeste, Terraria, Stardew) is for the builder to confirm.

### Matching entries to games

These are tried in order:
1. **A small hand-written rule table** (e.g. `assets/save-rules.json`): key prefix or regex → slug for well-known games (`CookieClicker*` → Cookie-Clicker, `RetroBowl.*` → Retro-Bowl, …).
2. **Learned during play.** While a game is open, the player page notes which entries appear or change on that game's origin and records `entry id → slug` in `ubg_save_owner`.
   - For localStorage that means comparing key names and value lengths before and after.
   - For IndexedDB and OPFS it means modified times where the format has them; Unity IDBFS records carry a timestamp.
   - It must stay cheap: names and sizes only, never whole values.
3. **The player picks**, from "Not matched to a game".

The exact diff method, and how it copes with two games sharing one Unity `/idbfs` database (per-file paths differ by a hash), is left to the builder.

### Earlier versions

- Kept in a site-origin IndexedDB, e.g. `ubg_save_history`: 10 per game, each tagged with why it was taken ("Before your edit", "Before restoring a backup", "Before deleting…", "Automatic backup").
- **The daily automatic copy is taken by the player page** when a session ends, at most once a day per game. Skip it when that game's data is over a size cap (worlds can be several MB). The builder picks the cap; around 5 MB is suggested.
- **Deleting all of a game's saves offers Undo straight away**, as well as keeping a copy.

### Backup files

- **v2:** `{format: "ubghyper-saves", version: 2, exported, games: {slug: {local: {key: value}, idb: […], opfs: […]}}, other: {…}}`.
- **v1 (the current flat `{key: string}`) still imports.**
- Importing shows what will change (which games, how many overwrites) before writing, and takes an earlier-version copy first.
- `isSiteKey()` filtering stays.
- **The size cap rises from 25 MB to about 200 MB,** because worlds are big. The builder can adjust it.

### Mods

- **The catalog is `assets/mods.json`.** Per game: `kind` (`switch` | `files` | `builtin`), the loader note, and then by kind:
  - `switch`: the mods (`id`, `name`, `desc`, `by`, `license`, our path).
  - `files`: the accepted extensions and size limit.
  - `builtin`: the steps.
- **Sandboxels' 290 entries are generated from its own `mod-list.html`** (name, description and author are all there), filtered to mods that load with no outside host.
- **Mod files live in the game's own folder on our origin:** Sandboxels already has `mods/`, and Cookie Clicker gets `mods/`. Each code mod is read in full before it is added, pinned to a version, and stripped of ads, analytics and outside requests. Its licence goes in the catalog.
- **Adapters:**
  - **Sandboxels:** write its `enabledMods` localStorage key (a JSON array of paths such as `mods/chem.js`) on the game's origin.
  - **Cookie Clicker:** a few lines in our copy's `index.html` read the player's choices and call `Game.LoadMod()` for each one after the game starts.
  - **Half-Life and Sonic 3 A.I.R.:** the player's file is written into the game's persistent file system through the helper, or through a small hook in the game page if the port only reads files at start-up.
- **The player's choices live in `ubg_mods`** on the site origin. The adapter copies them into the game's own setting.
- **The Mods page shows only catalog games.** "Play with mods" links to `/games/{slug}.html`.

### Pages

- **URLs:**
  - The new Saves page replaces `saves.html` at the same URL.
  - Mods is a new root page, `mods.html`.
  - Both use the current nav emitters (see Constraints).
- **Which pages load the helper (my call):**
  - Saves and Mods always do.
  - A game page does only when that game's iframe runs on `freeonlinewebtools.github.io`, for matching and the daily copy. Games on our own origin need no extra request.
  - Adding the helper's iframe to site pages will trip `qa-isolation.js`'s host tripwire. Classify the helper URL as benign there; don't bypass the check.
- **Saves and Mods follow the mockups:** a list on the left and a detail pane on the right.
- **Saves:** the game overview first (Back up this game, Restore from a file, Delete all, What's saved, Earlier versions), then an editor for each entry.
- **Mods:** games grouped by kind. Switches for curated mods, a drop zone and file list for data files, steps for built-in menus.
- **The Mods page is `noindex,follow` like Saves.** This is my call: its content is drawn by script and would be thin to crawlers. An indexable Sandboxels-mods page is a separate SEO idea for later.
- **Game pages for the six moddable games get a "Mods" button in the control bar,** linking to the Mods page with that game selected. This is my call. A "Back up save" button in the player is left for later.

## Risks to check first (before building on them)

1. **Half-Life (Xash3D) and Sonic 3 A.I.R.:** find out where each port keeps its file system (BrowserFS with an IndexedDB backend, or memory only), and whether an added map or mod actually loads. If either can't, drop it from v1's catalog rather than ship a broken entry.
2. **Polytrack Modded and Eaglercraft:** check the in-game steps against the real menus before writing them.
3. **Cookie Clicker mods:** confirm each mod's licence allows copying, and that it works offline from our copy (no outside requests).
   - **Cookie Monster was tested on 2026-12-14:**
     - The build is the `dev` branch's `dist/CookieMonster.js`, MIT licence. It is built for 2.053; our copy is 2.058.
     - Loaded with `Game.LoadMod()` from a same-origin path, it registered (`CookieMonster` plus `cookieMonsterFramework`) with no errors.
     - Its bottom bar showed Bonus Income, Payback Period and Time Left for every building.
   - **Before it can ship:**
     - It fetched `orteil.dashnet.org/cookieclicker/favicon.ico`. Point that, and its `cookiemonsterteam.github.io` favicons, at local copies.
     - Its alert sounds are on `freesound.org`. Either copy files whose licences allow it, or remove those sound options.
     - Keep `CookieMonster.js.LICENSE.txt` next to it.
   - **Frozen Cookies is untested.**
4. **Sandboxels' own Mod Manager** lets players add mods by URL, which loads code from anywhere. It is part of the game, not something we add. Leave it as it is, but don't link to it or promote it.
5. **Browser support for `indexedDB.databases()`:** Chrome 71+, Safari 14+, Firefox 126+. On anything older, show localStorage only, with a short note.

## Left to the builder

- File and module names, and how the code is split between the pages.
- The diff method for matching, the cache-exclusion list, and the size caps.
- Tests: Node QA scripts with a stubbed DOM, like the existing `qa-*.js`, for the value encoding, v1 import, the `isSiteKey` guard and the helper's origin check. Plus a headless-Chrome check of the real helper, like the partition test. Adding a test-only dev dependency (e.g. a fake IndexedDB) to `scripts/package.json` is allowed.
- Whether to add `save_backup` / `save_restore` / `mod_toggle` analytics events (slug param only).
- The order of work. Suggested: storage layer and helper → Saves page → Mods catalog and the Sandboxels adapter → Cookie Clicker → the file-kind games after their check → nav and DESIGN.md.

## Open questions for the owner

1. **Which look do these pages ship in?** The Library design isn't live, and its rule is one identical shell on every page. Either:
   - build Saves and Mods now in the current `redesign.css` look and restyle them with the rest of the Library rollout; or
   - hold the pages until the Library rollout and build only the storage layer and helper now.
