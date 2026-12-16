'use strict';
// node --test scripts/lib/cat-dom.test.js — the generated category pages in headless Chrome (no network):
// every game is a card, and sorting, card size and Random work on them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer } = require('./static-server');
const { launchChrome } = require('./cdp');
const { isRecentlyFixed } = require('../../assets/js/cards');

const SITE = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const listed = JSON.parse(fs.readFileSync(path.join(SITE, 'assets', 'games.json'), 'utf8')).filter(g => g && g.name && g.url && g.status !== 'broken');
const href = g => `/games/${encodeURIComponent(g.url)}.html`;
const tagged = t => listed.filter(g => (g.tags || []).includes(t));

let server;
let browser;
test.before(async () => { server = await startServer(SITE); browser = await launchChrome(); });
test.after(async () => { await browser.close(); await server.close(); });

async function open(p, width = 1366) {
  const page = await browser.openPage({ width, height: 900, origin: server.origin, seed: { theme: 'light' }, blockPaths: ['/g/'] });
  await page.goto(p, { settle: 600 });
  return page;
}
const hrefs = page => page.evaluate("[...document.querySelectorAll('#gamesGrid .lb-card > a')].map(a => a.getAttribute('href'))");
const click = (page, sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);

test('every listed game of the tag is a card, in games.json order', async () => {
  const page = await open('/games/cat-horror.html');
  assert.deepEqual(await hrefs(page), tagged('horror').map(href));
  assert.deepEqual(page.errors(), []);
  await page.close();
});

test('A–Z sorts by name, and Popular puts the list back', async () => {
  const page = await open('/games/cat-horror.html');
  await click(page, '[data-sort="az"]');
  const az = tagged('horror').slice().sort((a, b) => a.name.localeCompare(b.name)).map(href);
  assert.deepEqual(await hrefs(page), az);
  assert.equal(await page.evaluate("document.querySelector('[data-sort=\"az\"]').getAttribute('aria-pressed')"), 'true');
  await click(page, '[data-sort="default"]');
  assert.deepEqual(await hrefs(page), tagged('horror').map(href));
  await page.close();
});

test('Newest puts new games first and keeps the order otherwise', async () => {
  const page = await open('/games/cat-action.html');
  await click(page, '[data-sort="new"]');
  await sleep(300);
  const t = tagged('action');
  assert.ok(t.some(g => g.new) && t.some(g => !g.new), 'fixture: action has new and older games');
  assert.deepEqual(await hrefs(page), [...t.filter(g => g.new), ...t.filter(g => !g.new)].map(href));
  await page.close();
});

test('the in-grid ad row stays in row 3 while sorting, on lists over 12 games only', async () => {
  const page = await open('/games/cat-horror.html');
  const row = () => page.evaluate("(() => { const f = document.querySelector('#gamesGrid > .lb-infeed'); return f && getComputedStyle(f).gridRowStart; })()");
  assert.equal(await row(), '3');
  await click(page, '[data-sort="az"]');
  assert.equal(await row(), '3');
  await page.close();
  const rpg = await open('/games/cat-rpg.html');
  assert.equal(tagged('rpg').length <= 12, true, 'fixture: rpg has 12 games or fewer');
  assert.equal(await rpg.evaluate("document.querySelectorAll('.lb-infeed').length"), 0);
  await rpg.close();
});

test('both rails are in the page before the grid, and the right one still shows on the right', async () => {
  // A rail parsed after the grid narrows it once it arrives: under load Chrome paints before that, and every row
  // and the in-grid ad then move (a 0.28 layout shift on /games/cat-new.html at 1366x768).
  const html = fs.readFileSync(path.join(SITE, 'games', 'cat-horror.html'), 'utf8');
  const grid = html.indexOf('id="gamesGrid"');
  for (const side of ['ad-rail-left', 'ad-rail-right']) {
    const at = html.indexOf(`class="ad-rail ${side}"`);
    assert.ok(at > -1 && at < grid, `${side} comes before the grid`);
  }
  const page = await open('/games/cat-horror.html', 1920);
  const r = await page.evaluate("(() => { const g = document.getElementById('gamesGrid').getBoundingClientRect(); return [document.querySelector('.ad-rail-left').getBoundingClientRect().right <= g.left, document.querySelector('.ad-rail-right').getBoundingClientRect().left >= g.right]; })()");
  assert.deepEqual(r, [true, true]);
  await page.close();
});

test('the size buttons switch to small tiles and back', async () => {
  const page = await open('/games/cat-horror.html');
  await click(page, '#vDense');
  assert.deepEqual(await page.evaluate("[document.getElementById('gamesGrid').classList.contains('dense'), document.getElementById('vDense').getAttribute('aria-pressed'), document.getElementById('vGrid').getAttribute('aria-pressed')]"), [true, 'true', 'false']);
  await click(page, '#vGrid');
  assert.equal(await page.evaluate("document.getElementById('gamesGrid').classList.contains('dense')"), false);
  await page.close();
});

test('Random opens a game from this list', async () => {
  const page = await open('/games/cat-rpg.html');
  await page.evaluate("Math.random = () => 0.5");
  await click(page, '[data-random]');
  await sleep(800);
  const t = tagged('rpg');
  assert.equal(await page.evaluate('location.pathname'), href(t[Math.floor(0.5 * t.length)]));
  await page.close();
});

test('New and Recently fixed list the right games and stay out of search', async () => {
  for (const [p, want] of [['/games/cat-new.html', listed.filter(g => g.new)], ['/games/cat-fixed.html', listed.filter(g => isRecentlyFixed(g))]]) {
    const page = await open(p);
    assert.deepEqual(await hrefs(page), want.map(href), p);
    assert.equal(await page.evaluate("document.querySelector('meta[name=robots]').content"), 'noindex,follow', p);
    await page.close();
  }
});
