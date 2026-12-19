#!/usr/bin/env node
'use strict';
// Layout and accessibility check for the Library design, in headless Chrome with no network.
//
//   node scripts/qa-layout.js [home|game|cat|landing|inner|all ...] [--sizes 1366x768,1920x1080,390x844]
//                             [--themes light,dark] [--only <path substring>] [--root <dir>]
//
// Serves the checkout on 127.0.0.1 and opens every page at each size and theme. Outside hosts are blocked
// (scripts/lib/cdp.js), and so is /g/ (the game shells load their assets from jsDelivr). A blocked host that
// net-guard.js doesn't classify fails the run, like qa-isolation.js.
//
// Per page, size and theme: no console error or exception, no sideways scroll, one h1 and no skipped heading
// level, "Skip to content" first, the 244px sidebar (a closed drawer below 960px) with its 5 main and 22 list
// links and the right [aria-current], the 60px top bar, alt on every img, a name on every control, 4.5:1 text
// contrast, 24px tap targets on phones, layout shift <= 0.01 (0 on game pages), and a reserved height on every
// visible ad wrapper. Below 960px the phone menu must take focus, keep Tab inside, and close on Escape.
// Then one run with a returning visitor's saved state (dark theme, favourites, a disguise, the isotunnel bar
// closed, a recent game), plus any page-specific checks (`checks` below).

const fs = require('fs');
const path = require('path');
const { startServer } = require('./lib/static-server');
const { launchChrome } = require('./lib/cdp');

const SITE = path.resolve(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i < 0 ? def : process.argv[i + 1];
}

const ROOT = path.resolve(arg('--root', SITE));
const SIZES = arg('--sizes', '1366x768,1920x1080,390x844').split(',').map(s => s.split('x').map(Number));
const THEMES = arg('--themes', 'light,dark').split(',');
const ONLY = arg('--only', null);
const CONCURRENCY = 4;
const SETTLE_MS = 5000; // layout shift is measured over the first 5 s

const SEED = {
  theme: 'dark',
  ubg_fav: '["Drive-Mad","Slope"]',
  ubg_iso_alert_1: '1',
  ubg_camo: JSON.stringify({ id: 'classroom' }),
  ubg_recent: '["Slope"]',
  ubg_focus: '1', // focus mode left on: it must never take the navigation away (final review, Critical 1)
};
const SEED_TITLE = 'Classroom'; // camo.js PRESETS: classroom.title

function gamePages() {
  const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'games.json'), 'utf8')).filter(g => g.status !== 'broken');
  const utils = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'utils.js'), 'utf8');
  const m = utils.match(/const PLAY_SHELLS = new Set\((\[[\s\S]*?\])\)/);
  const shells = new Set(m ? JSON.parse(m[1]) : []);
  const picks = ['Drive-Mad', 'Minecraft-1.21'].map(u => games.find(g => g.url === u)).filter(Boolean);
  const add = g => { if (g && !picks.includes(g)) picks.push(g); };
  add(games.find(g => !shells.has(g.url)));                                       // loads from github.io
  add(games.slice().sort((a, b) => b.name.length - a.name.length)[0]);            // longest name
  add(games.find(g => !g.image));                                                 // no picture
  return picks.map(g => ({ path: `/games/${g.url}.html`, current: `/games/cat-${(g.tags || [])[0]}.html`, game: true }));
}

const PAGES = {
  home: () => [{ path: '/', current: '/' }],
  game: gamePages,
  cat: () => [
    { path: '/games/cat-horror.html', current: '/games/cat-horror.html' },
    { path: '/games/cat-new.html', current: '/games/cat-new.html' },
  ],
  landing: () => ['/unblocked-games-66.html', '/minecraft-unblocked.html', '/cool-ubg-games.html', '/free-online-games.html', '/all-games.html'].map(p => ({ path: p, current: null })),
  inner: () => [
    { path: '/about.html', current: '/about.html' },
    { path: '/contact.html', current: null },
    { path: '/privacy.html', current: null },
    { path: '/favorites.html', current: '/favorites.html' },
    { path: '/stats.html', current: '/stats.html' },
    { path: '/saves.html', current: '/saves.html' },
    { path: '/404.html', current: null },
  ],
};

// Page-specific checks, added by the tasks that build each page: { path, when: 'seeded' | 'each', run(page) -> string[] }
const CHECKS = [];

// Task 7: About, Contact, Privacy and 404.
const tocCheck = (path, target) => ({ path, when: 'seeded', run: async page => {
  const bad = [];
  const n = await page.evaluate("document.querySelectorAll('.ab-toc a[href^=\"#\"]').length");
  if (n < 3) bad.push(`"On this page" has ${n} links`);
  await page.evaluate(`location.hash = '${target}'`);
  await sleep(400);
  const cur = await page.evaluate("(document.querySelector('.ab-toc a[aria-current]') || {}).hash || null");
  if (cur !== target) bad.push(`"On this page" marks ${cur} after a jump to ${target}`);
  return bad;
} });
CHECKS.push(tocCheck('/about.html', '#changelog'), tocCheck('/privacy.html', '#contact'), tocCheck('/contact.html', '#request-a-game'));
// Task 8: Favorites, Stats and Saves.
const reseed = async (page, store, p) => {
  await page.evaluate(`(() => { const s = ${JSON.stringify(store)}; for (const k of Object.keys(s)) s[k] === null ? localStorage.removeItem(k) : localStorage.setItem(k, s[k]); })()`);
  await page.goto(p);
  await sleep(2500);
};
CHECKS.push({ path: '/favorites.html', when: 'seeded', run: async page => {
  const bad = [];
  const names = () => page.evaluate("[...document.querySelectorAll('#gamesGrid .lb-card .lb-name')].map(e => e.textContent).sort().join(', ')");
  const a = await names();
  if (a !== 'Drive Mad, Slope') bad.push(`lists "${a}" (want "Drive Mad, Slope")`);
  await reseed(page, { ubg_fav: null, favorites: '["Granny"]' }, '/favorites.html');
  const b = await names();
  if (b !== 'Granny') bad.push(`with only the legacy key, lists "${b}" (want "Granny")`);
  return bad;
} });
CHECKS.push({ path: '/stats.html', when: 'seeded', run: async page => {
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const pt = { 'Drive-Mad': { [day(0)]: 600, [day(1)]: 1200 }, Slope: { [day(2)]: 900, [day(0)]: 300 } };
  await reseed(page, { ubg_pt: JSON.stringify(pt) }, '/stats.html');
  const bad = [];
  const r = await page.evaluate(`({
    bars: [...document.querySelectorAll('#cols .st-bar')].filter(b => parseFloat(b.style.height) > 0).length,
    rows: document.querySelectorAll('#colsTable tbody tr').length,
    top: [...document.querySelectorAll('#top tbody .st-game span')].map(e => e.textContent).join(', '),
    chartJs: !!document.querySelector('script[src*="chart"]'),
  })`);
  if (r.bars !== 3) bad.push(`${r.bars} bars in the 14-day chart (want 3)`);
  if (r.top !== 'Drive Mad, Slope') bad.push(`top games "${r.top}" (want "Drive Mad, Slope")`);
  if (r.chartJs) bad.push('still loads Chart.js');
  await page.evaluate("document.querySelector('#cols').closest('section').querySelector('summary').click()");
  await sleep(100);
  const shown = await page.evaluate("document.querySelector('#colsTable').getBoundingClientRect().height > 0");
  if (!shown || r.rows !== 14) bad.push(`"Show as table" ${shown ? 'shows' : 'does not show'} ${r.rows} rows (want 14)`);
  return bad;
} });
CHECKS.push({ path: '/saves.html', when: 'seeded', run: async page => {
  const r = await page.evaluate(`(() => {
    const row = [...document.querySelectorAll('[data-key]')].find(e => e.dataset.key === 'ubg_fav');
    return { row: !!row, site: !!(row && row.closest('[data-group="site"]')), game: !!(row && row.closest('[data-group="game"]')) };
  })()`);
  return r.row && r.site && !r.game ? [] : [`ubg_fav is ${r.row ? (r.game ? 'listed as a game save' : 'not in the site group') : 'not listed'}`];
} });
CHECKS.push({ path: '/404.html', when: 'seeded', run: async page => {
  // A dead game URL deep in /games/: the server answers with 404.html, which must still load its own files
  // (the live page used relative paths and was unstyled there), guess the game and fill the search box.
  page.allow('/games/drive-mad-unblocked.html');
  await page.goto('/games/drive-mad-unblocked.html');
  await sleep(2500);
  const r = await page.evaluate(`({
    side: getComputedStyle(document.querySelector('.lb-side') || document.body).display,
    guess: (document.querySelector('.nf-guess:not([hidden])') || { getAttribute: () => null }).getAttribute('href'),
    q: (document.getElementById('q') || {}).value,
    cards: document.querySelectorAll('#nfSuggest .lb-card').length,
  })`);
  const bad = [];
  if (r.side === 'block' || r.side === 'inline') bad.push('unstyled at /games/… (library.css not loaded)');
  if (r.guess !== '/games/Drive-Mad.html') bad.push(`did-you-mean points at ${r.guess} (want /games/Drive-Mad.html)`);
  if (r.q !== 'drive mad') bad.push(`search box holds "${r.q}" (want "drive mad")`);
  if (r.cards !== 6) bad.push(`${r.cards} popular cards (want 6)`);
  return bad;
} });

// Task 9: category pages. Every listed game of the tag is a card; the rails show from 1600px (left) and 1100px
// (right); the homepage unit sits in grid row 3 on lists over 12 games (desktop only), never on shorter ones.
const listedOf = tag => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'games.json'), 'utf8'))
  .filter(g => g && g.name && g.url && g.status !== 'broken' && (g.tags || []).includes(tag)).length;
const CAT_PROBE = `(() => {
  const shown = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
  const f = document.querySelector('#gamesGrid > .lb-infeed');
  return { W: innerWidth, cards: document.querySelectorAll('#gamesGrid > .lb-card').length, left: shown('.ad-rail-left'), right: shown('.ad-rail-right'),
    infeed: !!f, infeedShown: shown('#gamesGrid > .lb-infeed'), infeedRow: f ? getComputedStyle(f).gridRowStart : null };
})()`;
const catCheck = (tag, wantInfeed) => async page => {
  const r = await page.evaluate(CAT_PROBE);
  const bad = [];
  const want = listedOf(tag);
  if (r.cards !== want) bad.push(`${r.cards} cards (want ${want}, the listed ${tag} games)`);
  if (r.left !== (r.W >= 1600)) bad.push(`left rail ${r.left ? 'shown' : 'hidden'} at ${r.W}px (shown from 1600px)`);
  if (r.right !== (r.W >= 1100)) bad.push(`right rail ${r.right ? 'shown' : 'hidden'} at ${r.W}px (shown from 1100px)`);
  if (r.infeed !== wantInfeed) bad.push(`in-grid ad row ${r.infeed ? 'present' : 'missing'} (want ${wantInfeed ? 'present' : 'none'})`);
  if (r.infeed && r.infeedShown !== (r.W >= 760)) bad.push(`in-grid ad row ${r.infeedShown ? 'shown' : 'hidden'} at ${r.W}px (shown from 760px)`);
  if (r.infeed && r.infeedRow !== '3') bad.push(`in-grid ad row in grid row ${r.infeedRow} (want 3)`);
  return bad;
};
CHECKS.push({ path: '/games/cat-horror.html', when: 'each', run: catCheck('horror', true) });
CHECKS.push({ path: '/games/cat-horror.html', when: 'seeded', run: async page => {
  await page.goto('/games/cat-rpg.html');
  await sleep(1500);
  return (await catCheck('rpg', false)(page)).map(b => `rpg: ${b}`);
} });

// Task 11: the homepage. The grid starts high on a laptop, carries every card as a real link, and redraws
// (search, sort) never move or recreate the ad wrapper: Pubfuture's slot inside it must survive a search.
CHECKS.push({ path: '/', when: 'each', run: async page => {
  const r = await page.evaluate(`({
    W: innerWidth, H: innerHeight,
    top: (() => { const c = document.querySelector('#gamesGrid > .lb-card'); return c ? Math.round(c.getBoundingClientRect().top + scrollY) : null; })(),
    links: document.querySelectorAll('#gamesGrid a[href^="/games/"]').length,
  })`);
  const bad = [];
  if (r.W === 1366 && r.H === 768 && !(r.top !== null && r.top <= 450)) bad.push(`first card at ${r.top}px (want at most 450px at 1366x768)`);
  if (r.links < 24) bad.push(`#gamesGrid holds ${r.links} game links (want at least 24)`);
  return bad;
} });
CHECKS.push({ path: '/', when: 'seeded', run: async page => {
  const bad = [];
  const recent = await page.evaluate(`(() => {
    const s = document.getElementById('recentShelf');
    return { shown: !!s && !s.hidden && s.getBoundingClientRect().height > 0,
      names: [...document.querySelectorAll('#recentTrack a')].map(a => a.textContent.replace(/\\s+/g, ' ').trim()).join(' | ') };
  })()`);
  if (!recent.shown || !/Slope/.test(recent.names)) bad.push(`Continue playing ${recent.shown ? `shows "${recent.names}"` : 'is hidden'} (want Slope)`);
  const tagged = await page.evaluate(`(() => {
    const f = document.querySelector('#gamesGrid > .lb-infeed');
    if (!f) return false;
    f.__probe = 1; window.__infeedRemoved = 0;
    new MutationObserver(ms => { for (const m of ms) for (const n of m.removedNodes) if (n === f) window.__infeedRemoved++; })
      .observe(document.getElementById('gamesGrid'), { childList: true });
    const q = document.getElementById('q');
    q.value = 'slope'; q.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  if (!tagged) return [...bad, 'no .lb-infeed inside #gamesGrid'];
  await sleep(600);
  const during = await page.evaluate("[...document.querySelectorAll('#gamesGrid > .lb-card .lb-name')].map(e => e.textContent)");
  if (!during.length || !during.every(n => /slope/i.test(n))) bad.push(`searching "slope" shows ${during.length} cards (${during.slice(0, 4).join(', ')})`);
  await page.evaluate("(() => { const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await sleep(600);
  const after = await page.evaluate(`(() => { const f = document.querySelector('#gamesGrid > .lb-infeed');
    return { same: !!f && f.__probe === 1, connected: !!f && f.isConnected, removed: window.__infeedRemoved,
      cards: document.querySelectorAll('#gamesGrid > .lb-card').length }; })()`);
  if (!after.same || !after.connected) bad.push('the ad wrapper was replaced during a search');
  if (after.removed) bad.push(`the ad wrapper was removed from the grid ${after.removed} time(s) during a search`);
  if (after.cards < 24) bad.push(`${after.cards} cards after clearing the search`);
  return bad;
} });

// Task 12: game pages. The player and its control bar fit the window at scroll 0 on laptops, no ad sits above
// the player, the side column's 300x250s turn sticky only once filled (never on phones or short windows), and
// on phones "More like this" comes before the write-up. The banner and the recommendations are in the raw HTML.
const GAME_PROBE = `(() => {
  const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
  const player = r('.lb-player'), bar = r('#plyCtrlBar');
  const above = player ? [...document.querySelectorAll('.ad-aads')].filter(a => getComputedStyle(a).display !== 'none' && a.getBoundingClientRect().height > 0 && a.getBoundingClientRect().bottom <= player.top + 1)
    .map(a => a.className) : [];
  return { W: innerWidth, H: innerHeight, player, bar, above, recs: r('#plyRecCard'), seo: r('#plySeo') };
})()`;
const fillSide = `(() => {
  for (const pf of document.querySelectorAll('.lb-side-col > .ad-aads [id^="pf-"]')) {
    const f = document.createElement('iframe'); f.width = 300; f.height = 250; f.style.cssText = 'display:block;width:300px;height:250px;border:0'; pf.appendChild(f);
  }
})()`;
const sideState = `[...document.querySelectorAll('.lb-side-col > .ad-aads')].map(a => ({ filled: a.classList.contains('is-filled'), pos: getComputedStyle(a).position }))`;
const rawOf = p => fs.readFileSync(path.join(ROOT, decodeURIComponent(p)), 'utf8');
const gameEach = async page => {
  const r = await page.evaluate(GAME_PROBE);
  const bad = [];
  const inside = b => b && b.top >= 0 && b.left >= 0 && b.bottom <= r.H + 0.5 && b.right <= r.W + 0.5;
  if ((r.W === 1366 && r.H === 768) || (r.W === 1920 && r.H === 1080)) {
    if (!inside(r.player)) bad.push(`player not fully on screen at scroll 0 (${r.player ? `${Math.round(r.player.top)}..${Math.round(r.player.bottom)}` : 'missing'})`);
    if (!inside(r.bar)) bad.push(`control bar not fully on screen at scroll 0 (${r.bar ? `${Math.round(r.bar.top)}..${Math.round(r.bar.bottom)}` : 'missing'})`);
  }
  if (r.above.length) bad.push(`ad above the player: ${r.above.join(', ')}`);
  if (r.W < 960) {
    if (!r.recs || !r.seo || r.recs.top >= r.seo.top) bad.push('"More like this" is not before the write-up on a phone');
    await page.evaluate(fillSide);
    await sleep(400);
    const s = await page.evaluate(sideState);
    if (s.some(x => x.pos === 'sticky')) bad.push(`a filled side ad is sticky at ${r.W}px (never below 960px)`);
  }
  return bad;
};
const gameSeeded = entry => async page => {
  const bad = [];
  const html = rawOf(entry.path);
  const list = (html.match(/id="plyRecList"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/) || [])[1] || '';
  const recLinks = (list.match(/<a [^>]*href="\/games\//g) || []).length;
  if (recLinks < 3) bad.push(`#plyRecList holds ${recLinks} links in the HTML (want at least 3)`);
  const slug = entry.path.replace(/^\/games\/|\.html$/g, '');
  const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'games.json'), 'utf8')).find(x => x.url === decodeURIComponent(slug));
  if (g && g.status === 'buggy') {
    const tag = (html.match(/<[^>]*id="plyBuggyBanner"[^>]*>/) || [''])[0];
    const note = String(g.statusnote || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (!tag || /\shidden\b/.test(tag)) bad.push('buggy banner is hidden in the HTML');
    if (note && !html.includes(note)) bad.push('buggy banner lacks the statusnote in the HTML');
  }
  const before = await page.evaluate(sideState);
  if (!before.length) bad.push('no .lb-side-col > .ad-aads');
  if (before.some(x => x.filled || x.pos === 'sticky')) bad.push('an unfilled side ad is sticky');
  await page.evaluate(fillSide);
  await sleep(400);
  const after = await page.evaluate(sideState);
  if (after.some(x => !x.filled || x.pos !== 'sticky')) bad.push(`filled side ads: ${JSON.stringify(after)} (want .is-filled and sticky)`);
  return bad;
};
for (const e of gamePages()) CHECKS.push({ path: e.path, when: 'each', run: gameEach }, { path: e.path, when: 'seeded', run: gameSeeded(e) });

// The Render mirror carries no ads: set-ad-units.js --clear leaves only the <!-- UBG-AD:x --> markers and drops each
// rail's <aside>. Do the same in the page, then nothing may hold an empty ad box open: no rail column on a game page,
// no blank row in a grid (final review, Important 3). Runs last for its page, since it removes the ads.
const mirrorCheck = async page => (await page.evaluate(`(() => {
  document.querySelectorAll('.ad-rail, .ad-aads').forEach(e => e.remove());
  scrollTo(0, 0);
  const out = [];
  const g = document.querySelector('.lb-game');
  if (g) {
    const cols = getComputedStyle(g).gridTemplateColumns.split(/\\s+/).filter(t => /px$/.test(t)).length;
    if (cols !== 1) out.push(cols + ' grid columns on the game page with no rails (want 1)');
    // Without rails the player is as wide as the height budget allows, so this is where that budget is tested
    // (launch day: it was 26px short and the control bar hung off the bottom of a 1366x768 screen).
    const bar = document.getElementById('plyCtrlBar');
    if (innerWidth > 960 && bar && bar.getBoundingClientRect().bottom > innerHeight + 0.5)
      out.push('control bar ends at ' + Math.round(bar.getBoundingClientRect().bottom) + 'px, below the ' + innerHeight + 'px screen');
  }
  const f = document.querySelector('.lb-infeed');
  const h = f ? Math.round(f.getBoundingClientRect().height) : 0;
  if (h > 0) out.push('an empty in-grid ad row ' + h + 'px tall');
  return out;
})()`)).map(x => 'with ads cleared (Render mirror): ' + x);
for (const p of ['/', ...PAGES.cat().map(e => e.path), ...gamePages().map(e => e.path)]) CHECKS.push({ path: p, when: 'each', run: mirrorCheck });

const PROBE = `(() => {
  const out = {};
  const W = innerWidth;
  const vis = e => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const label = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '');
  out.overflowX = document.documentElement.scrollWidth > W + 1 ? document.documentElement.scrollWidth : 0;
  if (out.overflowX) out.wide = [...document.querySelectorAll('body *')].filter(e => vis(e) && e.getBoundingClientRect().right > W + 1).slice(0, 3).map(label);

  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(vis);
  out.h1 = hs.filter(h => h.tagName === 'H1').length;
  out.skips = []; let prev = 0;
  for (const h of hs) { const l = +h.tagName[1]; if (prev && l > prev + 1) out.skips.push('h' + prev + '>h' + l + ' "' + h.textContent.trim().slice(0, 30) + '"'); prev = l; }

  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
  const first = [...document.querySelectorAll(FOCUSABLE)].find(e => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none');
  out.skip = first ? { text: first.textContent.trim(), href: first.getAttribute('href') } : null;
  out.hasMain = !!document.getElementById('main');

  const side = document.querySelector('.lb-side');
  if (side) {
    const r = side.getBoundingClientRect();
    out.side = {
      width: Math.round(r.width * 10) / 10, onScreen: vis(side) && r.right > 0 && r.left < W,
      main: side.querySelectorAll('nav[aria-label="Main"] a[href]').length,
      lists: side.querySelectorAll('.lb-cats a[href]').length,
      current: [...side.querySelectorAll('[aria-current]')].map(e => new URL(e.getAttribute('href'), location.href).pathname),
    };
  }
  const top = document.querySelector('.lb-top');
  out.topH = top ? Math.round(top.getBoundingClientRect().height) : null;

  out.noAlt = [...document.querySelectorAll('img:not([alt])')].slice(0, 3).map(i => (i.getAttribute('src') || '').slice(-50));
  const name = e => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby'))?.textContent) || e.textContent || e.title || [...e.querySelectorAll('img[alt]')].map(i => i.alt).join('') || e.value || '').trim();
  out.noName = [...document.querySelectorAll('a[href], button, [role=button], summary')].filter(e => vis(e) && !name(e)).slice(0, 3).map(e => e.outerHTML.slice(0, 80));
  out.unlabelled = [...document.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(e => vis(e) && !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).slice(0, 3).map(label);

  if (W < 600) out.small = [...document.querySelectorAll('a[href], button, input, summary, [role=button]')]
    .filter(e => vis(e) && !e.closest('p, dd, td, .lb-prose, .lb-h1-rest, .ad-aads'))  // links inside a sentence are exempt (WCAG 2.5.8)
    .map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width < 24 || r.height < 24)
    .slice(0, 4).map(([e, r]) => (e.textContent.trim() || e.getAttribute('aria-label') || label(e)).slice(0, 20) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));

  const parse = c => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const bgOf = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = parse(s.backgroundColor); if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } } let b = [255, 255, 255, 1]; for (let i = stack.length - 1; i >= 0; i--) b = blend(stack[i], b); return b; };
  const low = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el) || el.closest('svg, [aria-hidden=true], .ad-aads, iframe, [disabled], [aria-disabled=true]')) continue;
    const t = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
    if (!t) continue;
    const s = getComputedStyle(el);
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    const fg = parse(s.color); const bg = bgOf(el); if (!fg || !bg) continue;
    const f = blend([fg[0], fg[1], fg[2], fg[3] * op], bg);
    const L1 = lum(f), L2 = lum(bg); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700;
    if (cr < (size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5)) low.push(cr.toFixed(2) + ' ' + label(el) + ' "' + t.slice(0, 20) + '"');
  }
  out.lowContrast = [...new Set(low)].slice(0, 3); out.lowContrastN = low.length;

  out.ads = [...document.querySelectorAll('.ad-aads')].filter(e => getComputedStyle(e).display !== 'none' && !e.closest('[hidden]'))
    .map(e => ({ el: label(e), minH: parseFloat(getComputedStyle(e).minHeight) || 0 }));
  out.cls = +(window.__cls || 0).toFixed(4);
  out.clsSrc = [...new Set(window.__clsSrc || [])].slice(0, 3);
  out.themeAtDcl = window.__themeAtDcl ?? null;
  out.title = document.title;
  const iso = document.getElementById('isoAlert');
  out.isoVisible = !!(iso && vis(iso));
  return out;
})()`;

function judge(p, entry, W) {
  const bad = [];
  if (p.overflowX) bad.push(`sideways scroll to ${p.overflowX}px (${(p.wide || []).join(', ')})`);
  if (p.h1 !== 1) bad.push(`${p.h1} visible h1`);
  if (p.skips.length) bad.push(`skipped heading level ${p.skips.join(', ')}`);
  if (!p.skip || p.skip.text !== 'Skip to content' || p.skip.href !== '#main') bad.push('first focusable is not "Skip to content" -> #main');
  if (!p.hasMain) bad.push('no #main');
  if (!p.side) bad.push('no .lb-side');
  else {
    if (W >= 960 && (Math.abs(p.side.width - 244) > 0.5 || !p.side.onScreen)) bad.push(`sidebar ${p.side.width}px${p.side.onScreen ? '' : ' off screen'} (want 244px)`);
    if (W < 960 && p.side.onScreen) bad.push('sidebar on screen below 960px (want a closed drawer)');
    if (p.side.main !== 5) bad.push(`${p.side.main} main links (want 5)`);
    if (p.side.lists !== 22) bad.push(`${p.side.lists} list links (want 22)`);
    const want = entry.current ? [entry.current] : [];
    if (JSON.stringify(p.side.current) !== JSON.stringify(want)) bad.push(`aria-current on [${p.side.current.join(', ')}] (want [${want.join(', ')}])`);
  }
  if (p.topH !== 60) bad.push(`top bar ${p.topH === null ? 'missing' : p.topH + 'px'} (want 60px)`);
  if (p.noAlt.length) bad.push(`img without alt: ${p.noAlt.join(', ')}`);
  if (p.noName.length) bad.push(`control without a name: ${p.noName.join(' | ')}`);
  if (p.unlabelled.length) bad.push(`field without a label: ${p.unlabelled.join(', ')}`);
  if (p.small && p.small.length) bad.push(`tap target under 24px: ${p.small.join(', ')}`);
  if (p.lowContrastN) bad.push(`${p.lowContrastN} text below contrast: ${p.lowContrast.join(' | ')}`);
  const clsMax = entry.game ? 0.0005 : 0.01;
  if (p.cls > clsMax) bad.push(`layout shift ${p.cls} (${p.clsSrc.join(' | ')})`);
  const loose = p.ads.filter(a => a.minH < 50);
  if (loose.length) bad.push(`ad wrapper without a reserved height: ${loose.map(a => a.el).join(', ')}`);
  return bad;
}

async function drawerCheck(page) {
  const has = await page.evaluate(`(() => { const b = document.getElementById('navHamburger'); return !!(b && b.getBoundingClientRect().width > 0); })()`);
  if (!has) return ['no visible #navHamburger below 960px'];
  const bad = [];
  await page.tap('#navHamburger');
  await sleep(250);
  const opened = await page.evaluate(`({ open: document.documentElement.classList.contains('lb-drawer'),
    expanded: document.getElementById('navHamburger').getAttribute('aria-expanded'),
    inside: !!document.activeElement.closest('.lb-side') })`);
  if (!opened.open) return ['menu button does not open the drawer'];
  if (opened.expanded !== 'true') bad.push('menu button aria-expanded is not "true" when open');
  if (!opened.inside) bad.push('opening the drawer does not move focus into it');
  const wraps = await page.evaluate(`(() => {
    const f = [...document.querySelector('.lb-side').querySelectorAll('a[href], button:not([disabled])')].filter(e => e.getBoundingClientRect().width > 0);
    if (!f.length) return 0; f[f.length - 1].focus(); return f.length; })()`);
  await page.key('Tab');
  const wrapped = await page.evaluate(`(() => {
    const f = [...document.querySelector('.lb-side').querySelectorAll('a[href], button:not([disabled])')].filter(e => e.getBoundingClientRect().width > 0);
    return document.activeElement === f[0]; })()`);
  if (!wraps) bad.push('the open drawer shows no links');
  if (wraps && !wrapped) bad.push('Tab past the last drawer link does not wrap to the first');
  await page.key('Escape');
  await sleep(250);
  const closed = await page.evaluate(`({ open: document.documentElement.classList.contains('lb-drawer'), back: document.activeElement && document.activeElement.id === 'navHamburger' })`);
  if (closed.open) bad.push('Escape does not close the drawer');
  if (!closed.back) bad.push('closing the drawer does not return focus to the menu button');
  return bad;
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } }));
}

async function main() {
  const wanted = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
  const types = !wanted.length || wanted.includes('all') ? Object.keys(PAGES) : wanted;
  for (const t of types) if (!PAGES[t]) { console.error(`unknown page type: ${t}`); process.exit(2); }
  const entries = types.flatMap(t => PAGES[t]()).filter(e => !ONLY || e.path.includes(ONLY));

  const server = await startServer(ROOT);
  const browser = await launchChrome();
  const issues = new Map(); // "path | issue" -> runs
  const note = (p, issue, run) => { const k = `${p} | ${issue}`; if (!issues.has(k)) issues.set(k, []); issues.get(k).push(run); };
  const unknownHosts = new Set();
  let runs = 0;

  if (!entries.length) { console.error('no page matched: nothing was checked'); process.exit(1); }
  const jobs = [];
  for (const e of entries) for (const theme of THEMES) for (const [W, H] of SIZES) jobs.push({ e, theme, W, H, seeded: false });
  for (const e of entries) jobs.push({ e, theme: 'dark', W: 1366, H: 768, seeded: true });
  // The same returning visitor on a phone: the menu must still open the sidebar.
  for (const e of entries) jobs.push({ e, theme: 'dark', W: 390, H: 844, seeded: 'phone' });

  await pool(jobs, CONCURRENCY, async ({ e, theme, W, H, seeded }) => {
    const run = seeded === 'phone' ? 'seeded 390x844' : seeded ? 'seeded' : `${W}x${H} ${theme}`;
    const page = await browser.openPage({ width: W, height: H, origin: server.origin, seed: seeded ? SEED : { theme }, blockPaths: ['/g/'] });
    try {
      const t0 = Date.now();
      await page.goto(e.path);
      await sleep(Math.max(0, SETTLE_MS - (Date.now() - t0)));
      const p = await page.evaluate(PROBE);
      const bad = seeded ? [] : judge(p, e, W);
      if (seeded === 'phone') {
        if (p.side) bad.push(...await drawerCheck(page));
        bad.push(...page.errors());
        for (const b of bad) note(e.path, b, run);
        return;
      }
      if (seeded) {
        if (!e.game && (!p.side || !p.side.onScreen || Math.abs(p.side.width - 244) > 0.5)) bad.push('sidebar hidden with focus mode saved (want the 244px sidebar on every page but the game)');
        if (p.themeAtDcl !== 'dark') bad.push(`theme at DOMContentLoaded is ${p.themeAtDcl} (want dark)`);
        if (p.isoVisible) bad.push('isotunnel bar visible after it was closed');
        if (p.title !== SEED_TITLE) bad.push(`title "${p.title}" with a disguise on (want "${SEED_TITLE}")`);
      }
      for (const c of CHECKS) if (c.path === e.path && (c.when === 'each' ? !seeded : seeded)) bad.push(...await c.run(page));
      if (!seeded && W < 960 && p.side) bad.push(...await drawerCheck(page));
      bad.push(...page.errors());
      for (const b of page.blocked) if (b.verdict === 'unclassified') unknownHosts.add(b.host);
      for (const b of bad) note(e.path, b, run);
    } catch (err) {
      note(e.path, `check crashed: ${err.message.split('\n')[0]}`, run);
    } finally {
      runs++;
      await page.close();
    }
  });

  await browser.close();
  await server.close();

  const byPage = new Map();
  for (const [k, list] of issues) {
    const [p, issue] = k.split(' | ');
    if (!byPage.has(p)) byPage.set(p, []);
    byPage.get(p).push(`  ${issue}  [${list.length === runs ? 'all' : list.join('; ')}]`);
  }
  for (const e of entries) {
    const lines = byPage.get(e.path);
    console.log(lines ? `FAIL ${e.path}\n${lines.join('\n')}` : `PASS ${e.path}`);
  }
  if (unknownHosts.size) console.log(`FAIL unclassified outside hosts (add to net-guard.js): ${[...unknownHosts].join(', ')}`);
  const failed = byPage.size + (unknownHosts.size ? 1 : 0);
  console.log(failed ? `FAIL ${byPage.size} of ${entries.length} pages (${runs} runs)` : `PASS ${entries.length} pages (${runs} runs)`);
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main().catch(err => { console.error(err); process.exit(2); });
module.exports = { CHECKS, PAGES, drawerCheck };
