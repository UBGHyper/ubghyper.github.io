'use strict';
// node --test scripts/lib/home-dom.test.js — the homepage in headless Chrome (no network): the grid, its search
// and sorts, old ?cat= / ?search= links, and the in-grid ad row, which redraws must never move or recreate.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer } = require('./static-server');
const { launchChrome } = require('./cdp');

const SITE = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const listed = JSON.parse(fs.readFileSync(path.join(SITE, 'assets', 'games.json'), 'utf8')).filter(g => g && g.name && g.url && g.status !== 'broken');
const href = g => `/games/${encodeURIComponent(g.url)}.html`;

let server;
let browser;
test.before(async () => { server = await startServer(SITE); browser = await launchChrome(); });
test.after(async () => { await browser.close(); await server.close(); });

async function open(p, { width = 1366, seed = {} } = {}) {
  const page = await browser.openPage({ width, height: 900, origin: server.origin, seed: { theme: 'light', ...seed }, blockPaths: ['/g/'] });
  await page.goto(p, { settle: 900 });
  return page;
}
const hrefs = page => page.evaluate("[...document.querySelectorAll('#gamesGrid > .lb-card > a')].map(a => a.getAttribute('href'))");
const search = async (page, q) => {
  await page.evaluate(`(() => { const q = document.getElementById('q'); q.value = ${JSON.stringify(q)}; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(400);
};
const lastChildIsInfeed = page => page.evaluate("document.getElementById('gamesGrid').lastElementChild.classList.contains('lb-infeed')");

test('every listed game is a card, in games.json order, with the ad row last', async () => {
  const page = await open('/');
  assert.deepEqual(await hrefs(page), listed.map(href));
  assert.equal(await lastChildIsInfeed(page), true);
  assert.equal(await page.evaluate("document.getElementById('resultsCount').textContent"), `${listed.length} games`);
  assert.deepEqual(page.errors(), []);
  await page.close();
});

test('A–Z and Newest reorder the cards without moving the ad row', async () => {
  const page = await open('/');
  await page.evaluate("document.getElementById('gamesGrid').querySelector('.lb-infeed').__probe = 1");
  await page.evaluate("document.querySelector('[data-sort=\"az\"]').click()");
  assert.deepEqual(await hrefs(page), listed.slice().sort((a, b) => a.name.localeCompare(b.name)).map(href));
  await page.evaluate("document.querySelector('[data-sort=\"new\"]').click()");
  const got = await hrefs(page);
  const fresh = listed.filter(g => g.new).length;
  assert.deepEqual(got.slice(0, fresh).sort(), listed.filter(g => g.new).map(href).sort());
  assert.equal(await page.evaluate("document.getElementById('gamesGrid').querySelector('.lb-infeed').__probe"), 1);
  assert.equal(await lastChildIsInfeed(page), true);
  await page.close();
});

test('a search with few results puts the ad row after the cards; no results offers a close name', async () => {
  const page = await open('/');
  await search(page, 'drive mad');
  const few = await page.evaluate(`(() => { const g = document.getElementById('gamesGrid'); return { few: g.classList.contains('lb-few'),
    row: getComputedStyle(g.querySelector('.lb-infeed')).gridRowStart, title: document.getElementById('gridTitle').textContent }; })()`);
  assert.equal(few.few, true);
  assert.equal(few.row, 'auto');
  assert.equal(few.title, 'Games matching “drive mad”');
  assert.match(await page.evaluate('location.search'), /^\?q=drive\+mad$/);
  await search(page, 'drve mad');
  const none = await page.evaluate(`({ shown: !document.getElementById('gridEmpty').hidden,
    link: (document.querySelector('#gridEmptyMsg a') || {}).textContent, cards: document.querySelectorAll('#gamesGrid > .lb-card').length })`);
  assert.deepEqual(none, { shown: true, link: 'Drive Mad', cards: 0 });
  await page.evaluate("document.getElementById('gridClear').click()");
  await sleep(200);
  assert.equal((await hrefs(page)).length, listed.length);
  assert.equal(await page.evaluate("document.getElementById('gamesGrid').classList.contains('lb-few')"), false);
  assert.equal(await page.evaluate('location.search'), '');
  await page.close();
});

test('an old ?search= link filters the grid and becomes ?q=', async () => {
  const page = await open('/?search=slope');
  const names = await page.evaluate("[...document.querySelectorAll('#gamesGrid > .lb-card .lb-name')].map(e => e.textContent)");
  assert.ok(names.length > 0 && names.every(n => /slope/i.test(n)), names.join(', '));
  assert.equal(await page.evaluate("document.getElementById('q').value"), 'slope');
  assert.equal(await page.evaluate('location.search'), '?q=slope');
  await page.close();
});

test('an old ?cat= link goes to the category page', async () => {
  const page = await open('/?cat=racing');
  assert.equal(await page.evaluate('location.pathname'), '/games/cat-racing.html');
  await page.close();
});

test('Continue playing lists listed games only, with icons, and Clear hides it', async () => {
  const page = await open('/', { seed: { ubg_recent: JSON.stringify(['Slope', 'No-Such-Game', 'Drive-Mad']) } });
  const row = await page.evaluate(`({ shown: !document.getElementById('recentShelf').hidden,
    links: [...document.querySelectorAll('#recentTrack a')].map(a => a.getAttribute('href')),
    imgs: document.querySelectorAll('#recentTrack img').length })`);
  assert.deepEqual(row, { shown: true, links: ['/games/Slope.html', '/games/Drive-Mad.html'], imgs: 2 });
  await page.evaluate("document.getElementById('recentClear').click()");
  assert.equal(await page.evaluate("document.getElementById('recentShelf').hidden"), true);
  assert.equal(await page.evaluate("localStorage.getItem('ubg_recent')"), null);
  await page.close();
});
