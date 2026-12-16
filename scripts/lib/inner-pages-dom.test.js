'use strict';
// node --test scripts/lib/inner-pages-dom.test.js — the real saves.html and favorites.html in headless Chrome (no network): the flows that
// touch people's progress.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./static-server');
const { launchChrome } = require('./cdp');

const SITE = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CC = "2.058||1734300000000;1734300000000;1734390000000;Hyper's bakery;rkqzt;0,0,0|1111110110011101001|184467288013;1203911044518;8812;4|132,132,25012345,0;";
const ccStore = s => escape(Buffer.from(s, 'utf8').toString('base64') + '!END!');
const SEED = { CookieClickerGame: ccStore(CC), drivemad_save: '{"level":47,"coins":1830}', ubg_fav: '["Slope"]', theme: 'light' };

let server;
let browser;
test.before(async () => { server = await startServer(SITE); browser = await launchChrome(); });
test.after(async () => { await browser.close(); await server.close(); });

async function open(seed = SEED) {
  const page = await browser.openPage({ width: 1366, height: 900, origin: server.origin, seed, blockPaths: ['/g/'] });
  await page.goto('/saves.html', { settle: 600 });
  return page;
}
const click = (page, sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);

test('Cookie Clicker: the editor changes the bakery and the cookies, and nothing else', async () => {
  const page = await open();
  await click(page, '[data-key="CookieClickerGame"]');
  assert.deepEqual(await page.evaluate("[document.getElementById('ccName').value, document.getElementById('ccCookies').value, document.getElementById('ccBaked').value]"),
    ["Hyper's bakery", '184467288013', '1203911044518']);
  await page.evaluate("document.getElementById('ccName').value = 'New bakery'; document.getElementById('ccCookies').value = '999'");
  await click(page, '[data-act="save"]');
  const parts = (await page.evaluate("UBGSaves.ccDecode(localStorage.getItem('CookieClickerGame'))")).split('|');
  assert.deepEqual(parts[2].split(';'), CC.split('|')[2].split(';').map((v, i) => (i === 3 ? 'New bakery' : v)));
  assert.equal(parts[4].split(';')[0], '999');
  assert.equal(parts[4].split(';')[1], '1203911044518');
  assert.equal(await page.evaluate("localStorage.getItem('CookieClickerGame').endsWith('%21END%21')"), true);
  assert.deepEqual(page.errors(), []);
  await page.close();
});

test('JSON: an invalid edit cannot be saved; a valid one is stored compact', async () => {
  const page = await open();
  await click(page, '[data-key="drivemad_save"]');
  await page.evaluate("(() => { const t = document.getElementById('svText'); t.value = '{bad'; t.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal(await page.evaluate("document.querySelector('[data-act=save]').disabled"), true);
  await page.evaluate("(() => { const t = document.getElementById('svText'); t.value = '{\\n  \"level\": 48\\n}'; t.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await click(page, '[data-act="save"]');
  assert.equal(await page.evaluate("localStorage.getItem('drivemad_save')"), '{"level":48}');
  await page.close();
});

test('site data is listed read-only and left out of the export', async () => {
  const page = await open();
  await click(page, '[data-key="ubg_fav"]');
  assert.deepEqual(await page.evaluate("[document.getElementById('svText').readOnly, !!document.querySelector('[data-act=save]'), !!document.querySelector('[data-act=askdel]')]"), [true, false, false]);
  await page.evaluate("window.__blob = null; URL.createObjectURL = b => { window.__blob = b; return 'blob:x'; }; HTMLAnchorElement.prototype.click = function () {}");
  await click(page, '#exportBtn');
  const out = JSON.parse(await page.evaluate('window.__blob.text()'));
  assert.deepEqual(Object.keys(out).sort(), ['CookieClickerGame', 'drivemad_save']);
  await page.close();
});

test('import: asks first, writes game saves, skips site keys in the file', async () => {
  const page = await open();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saves-'));
  const file = path.join(dir, 'backup.json');
  fs.writeFileSync(file, JSON.stringify({ slope_best: '182', ubg_pt: '{"<img>":{}}', theme: 'dark', drivemad_save: '{"level":1}' }));
  await page.evaluate('window.__asked = null; window.confirm = m => { window.__asked = m; return true; }');
  const { root } = await page.send('DOM.getDocument', {});
  const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#svFile' });
  await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
  await sleep(500);
  const r = await page.evaluate("({ asked: window.__asked, slope: localStorage.getItem('slope_best'), pt: localStorage.getItem('ubg_pt'), theme: localStorage.getItem('theme'), dm: localStorage.getItem('drivemad_save'), status: document.getElementById('svStatus').textContent })");
  assert.match(r.asked, /Restore 2 saves/);
  assert.match(r.asked, /1 of them will replace/);
  assert.deepEqual([r.slope, r.pt, r.theme, r.dm], ['182', null, 'light', '{"level":1}']);
  assert.match(r.status, /Restored 2 saves \(skipped 2 non-save entries\)/);
  fs.rmSync(dir, { recursive: true, force: true });
  await page.close();
});

test('delete asks on the page, then removes only that save', async () => {
  const page = await open();
  await click(page, '[data-key="drivemad_save"]');
  await click(page, '[data-act="askdel"]');
  assert.equal(await page.evaluate("localStorage.getItem('drivemad_save') !== null"), true, 'nothing gone before confirming');
  await click(page, '[data-act="del"]');
  assert.deepEqual(await page.evaluate("[localStorage.getItem('drivemad_save'), !!localStorage.getItem('CookieClickerGame'), !!document.querySelector('[data-key=drivemad_save]')]"), [null, true, false]);
  await page.close();
});

test('another tab clearing storage updates the list, down to the empty state', async () => {
  const page = await open({});
  assert.deepEqual(await page.evaluate("[document.getElementById('svPanel').hidden, document.getElementById('svEmpty').hidden]"), [false, true],
    'the seed always sets ubg_test, so site data exists');
  await page.evaluate("localStorage.clear(); window.dispatchEvent(new StorageEvent('storage', { key: null }))");
  assert.deepEqual(await page.evaluate("[document.getElementById('svPanel').hidden, document.getElementById('svEmpty').hidden]"), [true, false]);
  await page.close();
});

test('favorites: removing one offers Undo, which puts it back where it was', async () => {
  const page = await browser.openPage({ width: 1366, height: 900, origin: server.origin, seed: { ubg_fav: '["Slope","Drive-Mad","Granny"]' }, blockPaths: ['/g/'] });
  await page.goto('/favorites.html', { settle: 1200 });
  const names = () => page.evaluate("[...document.querySelectorAll('#gamesGrid .lb-name')].map(e => e.textContent).join(', ')");
  assert.equal(await names(), 'Granny, Drive Mad, Slope', 'recently added first');
  await click(page, '[data-fav="Drive-Mad"]');
  assert.equal(await names(), 'Granny, Slope');
  assert.match(await page.evaluate("document.getElementById('favUndo').textContent"), /^Removed Drive Mad from favorites\. Undo$/);
  assert.equal(await page.evaluate("document.querySelector('[data-fav-count]').textContent"), '2');
  await click(page, '#favUndoBtn');
  assert.equal(await page.evaluate("localStorage.getItem('ubg_fav')"), '["Slope","Drive-Mad","Granny"]');
  assert.equal(await names(), 'Granny, Drive Mad, Slope');
  assert.equal(await page.evaluate("document.getElementById('favUndo').hidden"), true);
  assert.deepEqual(page.errors(), []);
  await page.close();
});
