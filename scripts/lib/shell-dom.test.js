'use strict';
// node --test scripts/lib/shell-dom.test.js — the shell's behaviour in headless Chrome (no network), on a fixture page
// that carries the real shell and the real assets/ folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./static-server');
const { launchChrome } = require('./cdp');
const { renderShell } = require('./shell');
const { cardHtml } = require('../../assets/js/cards');
const { drawerCheck } = require('../qa-layout');

const SITE = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-dom-'));
fs.symlinkSync(path.join(SITE, 'assets'), path.join(root, 'assets'), 'junction');
const s = renderShell({ current: 'about', games: JSON.parse(fs.readFileSync(path.join(SITE, 'assets', 'games.json'), 'utf8')) });
fs.writeFileSync(path.join(root, 'index.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Fixture | UBGHyper</title>
<link rel="icon" href="/assets/img/icon/main.png">
${s.boot}
<script src="/assets/js/camo.js"></script>
<script src="/assets/js/search-core.js" defer></script>
<script src="/assets/js/cards.js" defer></script>
<script src="/assets/js/utils.js" defer></script>
<script src="/assets/js/shell.js" defer></script>
</head><body>
${s.skip}
<div class="lb">${s.side}<div class="lb-main">${s.top}${s.notice}
<main class="lb-content" id="main" tabindex="-1"><h1>Fixture</h1><p>Text.</p>
<div class="lb-grid" id="gamesGrid">${['Slope', 'Drive-Mad'].map(u => cardHtml({ name: u, url: u, tags: ['action'] }, { thumb: '' })).join('')}</div></main></div></div>
</body></html>`);

let server;
let browser;
test.before(async () => { server = await startServer(root); browser = await launchChrome(); });
test.after(async () => { await browser.close(); await server.close(); fs.rmSync(root, { recursive: true, force: true }); });

async function open(o = {}) {
  const page = await browser.openPage({ width: 1366, height: 768, origin: server.origin, ...o });
  await page.goto('/', { settle: 300 });
  return page;
}
const state = page => page.evaluate(`({
  drawer: document.documentElement.classList.contains('lb-drawer'),
  acHidden: document.getElementById('lbAc').hidden,
  active: document.activeElement && (document.activeElement.id || document.activeElement.tagName),
  title: document.title,
})`);

test('phone menu: opens with focus inside, keeps Tab inside, closes on Escape and gives focus back', async () => {
  const page = await open({ width: 390, height: 844 });
  assert.deepEqual(await drawerCheck(page), []);
  await page.close();
});

test('phone menu: a tap outside closes it', async () => {
  const page = await open({ width: 390, height: 844 });
  await page.tap('#navHamburger');
  assert.equal((await state(page)).drawer, true);
  // right of the 280px drawer, on the dimmed page
  for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: 360, y: 600, button: 'left', clickCount: 1 });
  await sleep(100);
  assert.equal((await state(page)).drawer, false);
  assert.equal(await page.evaluate('location.pathname'), '/');
  await page.close();
});

test('search suggests games, and Enter opens the highlighted one', async () => {
  const page = await open();
  await page.evaluate("document.getElementById('q').focus()");
  await page.type('slo');
  await sleep(400);
  const rows = await page.evaluate("[...document.querySelectorAll('#lbAc [role=option]')].map(a => [a.textContent.trim(), a.getAttribute('href')])");
  assert.equal((await state(page)).acHidden, false);
  assert.equal(rows[0][1], '/games/Slope.html', JSON.stringify(rows));
  assert.equal(await page.evaluate("document.getElementById('q').getAttribute('aria-expanded')"), 'true');
  await page.key('ArrowDown');
  assert.equal(await page.evaluate("document.getElementById('q').getAttribute('aria-activedescendant')"), 'ac0');
  await page.key('Enter');
  await sleep(500);
  assert.equal(await page.evaluate('location.pathname'), '/games/Slope.html');
  await page.close();
});

test('a query that matches nothing offers the closest game', async () => {
  const page = await open();
  await page.evaluate("document.getElementById('q').focus()");
  await page.type('slopr');
  await sleep(400);
  const none = await page.evaluate("(() => { const p = document.querySelector('#lbAc .lb-ac-none'); return p && [p.textContent, p.querySelector('a') && p.querySelector('a').getAttribute('href')]; })()");
  assert.ok(none, 'no "no game called" line');
  assert.match(none[0], /Did you mean Slope\?/);
  assert.equal(none[1], '/games/Slope.html');
  await page.key('Escape');
  assert.equal((await state(page)).acHidden, true);
  await page.close();
});

test('"/" focuses search, but types normally inside a field', async () => {
  const page = await open();
  await page.key('/');
  assert.equal((await state(page)).active, 'q');
  await page.key('/');
  assert.equal(await page.evaluate("document.getElementById('q').value"), '/');
  await page.close();
});

test('the favourites count reads ubg_fav, or the legacy key', async () => {
  let page = await open({ seed: { ubg_fav: '["Drive-Mad","Slope","Granny"]' } });
  assert.equal(await page.evaluate("document.querySelector('[data-fav-count]').textContent"), '3');
  await page.close();
  page = await open({ seed: { favorites: '["Granny"]' } });
  assert.equal(await page.evaluate("document.querySelector('[data-fav-count]').textContent"), '1');
  await page.close();
  page = await open();
  assert.equal(await page.evaluate("document.querySelector('[data-fav-count]').textContent"), '');
  await page.close();
});

test('closing the announcement hides it and it stays closed', async () => {
  const page = await open();
  await page.tap('#isoAlert button');
  const r = await page.evaluate(`({ shown: getComputedStyle(document.getElementById('isoAlert')).display !== 'none',
    key: localStorage.getItem('ubg_iso_alert_1'), cls: document.documentElement.classList.contains('iso-closed') })`);
  assert.deepEqual(r, { shown: false, key: '1', cls: true }, JSON.stringify(r));
  await page.goto('/', { settle: 200 });
  assert.equal(await page.evaluate("getComputedStyle(document.getElementById('isoAlert')).display"), 'none');
  await page.close();
});

test('disguise menu: pick, turn off, Escape, backtick, and no outside images', async () => {
  const page = await open();
  await page.tap('#camoBtn');
  const menu = await page.evaluate(`({ open: !document.getElementById('camoMenu').hidden,
    expanded: document.getElementById('camoBtn').getAttribute('aria-expanded'),
    items: document.querySelectorAll('#camoMenu [data-camo]:not([data-camo=off])').length,
    off: document.querySelector('#camoMenu [data-camo=off]').hidden,
    imgs: document.querySelectorAll('#camoMenu img').length })`);
  assert.deepEqual(menu, { open: true, expanded: 'true', items: 9, off: true, imgs: 0 });
  await page.tap('#camoMenu [data-camo=classroom]');
  const picked = await page.evaluate(`({ title: document.title, saved: JSON.parse(localStorage.getItem('ubg_camo')).id,
    open: !document.getElementById('camoMenu').hidden })`);
  assert.deepEqual(picked, { title: 'Classroom', saved: 'classroom', open: false });
  await page.key('`');
  assert.equal(await page.evaluate("document.getElementById('camoMenu').hidden"), false);
  assert.equal(await page.evaluate("document.querySelector('#camoMenu [data-camo=off]').hidden"), false);
  assert.equal(await page.evaluate("document.querySelector('#camoMenu [data-camo=classroom]').getAttribute('aria-current')"), 'true');
  await page.key('Escape');
  assert.deepEqual([await page.evaluate("document.getElementById('camoMenu').hidden"), (await state(page)).active], [true, 'camoBtn']);
  await page.key('`');
  await page.tap('#camoMenu [data-camo=off]');
  assert.equal((await state(page)).title, 'Fixture | UBGHyper');
  assert.equal(await page.evaluate("localStorage.getItem('ubg_camo')"), null);
  assert.equal(await page.evaluate("document.querySelector('link[rel=icon]').getAttribute('href')"), '/assets/img/icon/main.png');
  await page.close();
});

test('the theme button switches and remembers, once per click', async () => {
  const page = await open();
  await page.tap('#themeToggle');
  assert.deepEqual(await page.evaluate("[document.documentElement.getAttribute('data-theme'), localStorage.getItem('theme')]"), ['dark', 'dark']);
  await page.tap('#themeToggle');
  assert.equal(await page.evaluate("document.documentElement.getAttribute('data-theme')"), 'light');
  await page.close();
});

test('install appears only when the browser offers it', async () => {
  const page = await open();
  assert.equal(await page.evaluate("document.getElementById('installBtn').hidden"), true);
  await page.evaluate("(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; e.userChoice = Promise.resolve({}); window.dispatchEvent(e); })()");
  assert.equal(await page.evaluate("document.getElementById('installBtn').hidden"), false);
  await page.close();
});

test('hearts: one owner; a click saves the favourite and the count, saved games show pressed on load', async () => {
  const page = await open({ seed: { ubg_fav: '["Drive-Mad"]' } });
  const st = () => page.evaluate(`({
    slope: document.querySelector('[data-fav="Slope"]').getAttribute('aria-pressed'),
    drive: document.querySelector('[data-fav="Drive-Mad"]').getAttribute('aria-pressed'),
    saved: JSON.parse(localStorage.getItem('ubg_fav') || '[]').sort(),
    count: document.querySelector('[data-fav-count]').textContent,
    path: location.pathname,
  })`);
  assert.deepEqual(await st(), { slope: 'false', drive: 'true', saved: ['Drive-Mad'], count: '1', path: '/' });
  await page.tap('[data-fav="Slope"]');
  assert.deepEqual(await st(), { slope: 'true', drive: 'true', saved: ['Drive-Mad', 'Slope'], count: '2', path: '/' });
  await page.tap('[data-fav="Slope"]');
  assert.deepEqual(await st(), { slope: 'false', drive: 'true', saved: ['Drive-Mad'], count: '1', path: '/' });
  await page.close();
});
