'use strict';
// node --test scripts/lib/shell.test.js — the one shell every page carries (DESIGN.md: "One shell, identical on every page")
const test = require('node:test');
const assert = require('node:assert/strict');
const { renderShell, applyShell, MARKERS } = require('./shell');
const { listCounts } = require('./lists');
const { isRecentlyFixed } = require('../../assets/js/cards');

const NOW = new Date('2026-12-16T12:00:00Z');
const day = n => new Date(NOW.getTime() - n * 864e5).toISOString().slice(0, 10);
const GAMES = [
  { name: 'Alpha', url: 'Alpha', tags: ['action', 'puzzle'], new: true },
  { name: 'Beta', url: 'Beta', tags: ['puzzle'], fixed: day(5) },
  { name: 'Gamma', url: 'Gamma', tags: ['rpg'], fixed: day(40) },
  { name: 'Delta', url: 'Delta', tags: ['action'], status: 'broken', new: true },
  { name: 'Eps', url: 'Eps', tags: ['action'], status: 'buggy', fixed: day(2) },
  { name: 'Zeta', url: 'Zeta', tags: ['rpg'] },
];
const shell = (o = {}) => renderShell({ current: '', games: GAMES, now: NOW, ...o });

const links = html => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, at, inner]) => ({
  href: (at.match(/href="([^"]*)"/) || [])[1],
  current: (at.match(/aria-current="([^"]*)"/) || [])[1],
  text: inner.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
  attrs: at,
}));
const section = (html, open) => { const i = html.indexOf(open); assert.ok(i >= 0, `no ${open}`); return html.slice(i, html.indexOf('</nav>', i)); };

test('main nav hrefs and labels, with the listed-game count on Games', () => {
  const nav = links(section(shell().side, 'aria-label="Main"'));
  assert.deepEqual(nav.map(l => [l.href, l.text]), [
    ['/', 'Games 5'], ['/favorites.html', 'Favorites'], ['/stats.html', 'Stats'], ['/saves.html', 'Saves'], ['/about.html', 'About'],
  ]);
});

test('lists: New and Recently fixed first, then tags alphabetically, each with its count', () => {
  const cats = links(section(shell().side, 'aria-label="Categories"'));
  assert.deepEqual(cats.map(l => [l.href, l.text]), [
    ['/games/cat-new.html', 'New 1'], ['/games/cat-fixed.html', 'Recently fixed 1'],
    ['/games/cat-action.html', 'Action 2'], ['/games/cat-puzzle.html', 'Puzzle 2'], ['/games/cat-rpg.html', 'RPG 2'],
  ]);
});

test('exactly one aria-current, with kind "true" for a game page', () => {
  const cur = o => links(shell(o).side).filter(l => l.current);
  assert.deepEqual(cur({ current: 'favorites' }).map(l => [l.href, l.current]), [['/favorites.html', 'page']]);
  assert.deepEqual(cur({ current: 'cat:rpg', currentKind: 'true' }).map(l => [l.href, l.current]), [['/games/cat-rpg.html', 'true']]);
  assert.deepEqual(cur({ current: 'home' }).map(l => l.href), ['/']);
  assert.deepEqual(cur({ current: '' }), []);
});

test('partner links', () => {
  const all = links(shell().side);
  const discord = all.find(l => l.href === 'https://discord.gg/HAzcYC52Vt');
  const iso = all.find(l => l.href === 'https://isotunnel.com/');
  assert.ok(discord && iso);
  assert.match(iso.attrs, /data-nav="isotunnel"/);
  assert.match(iso.text, /isotunnel Out now/);
  for (const l of [discord, iso]) assert.match(l.attrs, /target="_blank" rel="noopener"/);
});

test('menu button contract', () => {
  const { top } = shell();
  const btn = top.match(/<button\b[^>]*id="navHamburger"[^>]*>/);
  assert.ok(btn, 'no #navHamburger');
  assert.match(btn[0], /aria-expanded="false"/);
  assert.match(btn[0], /aria-label="Open menu"/);
  assert.match(top, /id="q"/);
  assert.match(top, /id="camoBtn"/);
  assert.match(top, /id="themeToggle"/);
  assert.match(top, /<button[^>]*id="installBtn"[^>]*hidden/);
});

test('search placeholder rounds down to tens', () => {
  const many = Array.from({ length: 726 }, (_, i) => ({ name: 'G' + i, url: 'G' + i, tags: ['action'] }));
  assert.match(renderShell({ current: '', games: many, now: NOW }).top, /placeholder="Search 720\+ games"/);
  assert.match(shell().top, /placeholder="Search games"/);
});

test('no script needed: the sidebar and top bar are plain HTML', () => {
  const { side, top } = shell();
  assert.doesNotMatch(top, /<script/);
  const scripts = side.match(/<script/g) || [];
  assert.equal(scripts.length, 1, 'only the backup line keeps its inline script');
  assert.match(side, /<p class="ubg-backup lb-backup" hidden>[\s\S]*?<\/p><script>/);
});

test('every part is marked as shell, so SEO checks skip it', () => {
  const s = shell();
  for (const k of ['skip', 'side', 'top', 'notice', 'foot']) assert.match(s[k], /^<[a-z]+\b[^>]*data-shell="/, k);
  assert.match(s.skip, /href="#main"[^>]*>Skip to content</);
  assert.match(s.notice, /id="isoAlert"/);
});

test('boot sets theme, focus mode and the closed announcement before first paint', () => {
  const run = store => {
    const classes = new Set();
    const attrs = {};
    const document = { documentElement: { setAttribute: (k, v) => { attrs[k] = v; }, classList: { add: c => classes.add(c) } } };
    const localStorage = { getItem: k => (k in store ? store[k] : null) };
    const js = shell().boot.match(/<script>([\s\S]*?)<\/script>/)[1];
    new Function('document', 'localStorage', js)(document, localStorage);
    return { theme: attrs['data-theme'], classes: [...classes].sort() };
  };
  assert.deepEqual(run({}), { theme: 'light', classes: [] });
  // A saved focus mode is the game page's business (play.html, 961px and wider): on any other page it hid the only navigation.
  assert.deepEqual(run({ theme: 'dark', ubg_iso_alert_1: '1', ubg_focus: '1' }), { theme: 'dark', classes: ['iso-closed'] });
  assert.deepEqual(run({ theme: 'nonsense', ubg_focus: '0' }), { theme: 'light', classes: [] });
  assert.match(shell().boot, /<link rel="stylesheet" href="\/assets\/css\/library\.css">/);
  assert.match(shell().boot, /<link rel="preload" href="\/assets\/fonts\/geist-latin\.woff2" as="font" type="font\/woff2" crossorigin>/);
});

test('apply fills every marker pair, and applying twice gives the same bytes', () => {
  const page = `<html><head><title>x</title>${MARKERS.boot[0]}${MARKERS.boot[1]}</head><body>` +
    ['skip', 'side', 'top', 'notice'].map(k => `${MARKERS[k][0]}old ${k}${MARKERS[k][1]}`).join('\n') + `<main id="main">hi${MARKERS.foot[0]}old foot${MARKERS.foot[1]}</main></body></html>`;
  const parts = shell({ current: 'about' });
  const once = applyShell(page, parts);
  assert.equal(applyShell(once, parts), once);
  for (const k of Object.keys(MARKERS)) assert.ok(once.includes(MARKERS[k][0] + parts[k] + MARKERS[k][1]), k);
  assert.doesNotMatch(once, /old (skip|side|top|notice|foot)/);
  assert.match(once, /<main id="main">hi<!--/);
});

test('apply keeps a CRLF page in CRLF, so --check passes on a Windows checkout', () => {
  const page = (`<html><head>${MARKERS.boot[0]}${MARKERS.boot[1]}</head>\n<body>\n` +
    ['skip', 'side', 'top', 'notice'].map(k => `${MARKERS[k][0]}old${MARKERS[k][1]}`).join('\n') +
    `\n<main>${MARKERS.foot[0]}old${MARKERS.foot[1]}</main>\n</body></html>\n`).replace(/\n/g, '\r\n');
  const parts = shell({ current: 'about' });
  const once = applyShell(page, parts);
  assert.doesNotMatch(once, /[^\r]\n/, 'a bare LF crept into a CRLF page');
  assert.equal(applyShell(once, parts), once);
  // and an LF page stays LF
  assert.doesNotMatch(applyShell(page.replace(/\r\n/g, '\n'), parts), /\r/);
});

test('apply refuses a page with a missing or doubled marker', () => {
  assert.throws(() => applyShell('<html><body>no markers</body></html>', shell()), /UBG-SHELL:boot/);
  const doubled = Object.values(MARKERS).map(([a, b]) => a + b).join('') + MARKERS.side[0] + MARKERS.side[1];
  assert.throws(() => applyShell(doubled, shell()), /UBG-SHELL:side/);
});

test('listCounts uses listed games and the 30-day fixed rule', () => {
  assert.deepEqual(listCounts(GAMES, NOW), { new: 1, fixed: 1 });
});

test('isRecentlyFixed: within 30 days, never for buggy or broken', () => {
  assert.equal(isRecentlyFixed({ fixed: day(5) }, NOW), true);
  assert.equal(isRecentlyFixed({ fixed: day(29) }, NOW), true);
  assert.equal(isRecentlyFixed({ fixed: day(31) }, NOW), false);
  assert.equal(isRecentlyFixed({ fixed: day(2), status: 'buggy' }, NOW), false);
  assert.equal(isRecentlyFixed({ fixed: day(2), status: 'broken' }, NOW), false);
  assert.equal(isRecentlyFixed({ fixed: 'not a date' }, NOW), false);
  assert.equal(isRecentlyFixed({}, NOW), false);
  assert.equal(isRecentlyFixed(null, NOW), false);
});

test('footer: the same links on every page, absolute, with the indexed landing pages', () => {
  const { foot } = shell();
  assert.match(foot, /^<footer class="lb-foot" data-shell="foot">/);
  const hrefs = links(foot).map(l => l.href);
  assert.deepEqual(hrefs.slice(0, 9), ['/', '/favorites.html', '/stats.html', '/saves.html', '/about.html', '/privacy.html', '/contact.html', 'https://github.com/UBGHyper', '/all-games.html']);
  assert.deepEqual(hrefs.slice(9), ['/unblocked-games-chromebook.html', '/github-unblocked-games.html', '/game-websites.html', '/cool-ubg-games.html', '/free-online-games.html']);
  // The pages named after other sites stay noindexed and unlinked (scripts/noindex-landing.js, 2026-11-25):
  // a sitewide link to each would undo that decision on every page (final review, Important 2).
  const noindex = require('../noindex-landing');
  assert.deepEqual(hrefs.filter(h => noindex.has(h.replace(/^\/|\.html$/g, ''))), []);
  assert.match(foot, /&copy; 2026 UBGHyper/);
  assert.match(links(foot).find(l => l.href.startsWith('https://github.com')).attrs, /target="_blank" rel="noopener"/);
});
