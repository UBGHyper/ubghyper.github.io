'use strict';
// node --test scripts/lib/cdp.test.js   (starts headless Chrome; nothing leaves the machine)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./static-server');
const { launchChrome } = require('./cdp');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-test-'));
fs.writeFileSync(path.join(root, 'index.html'), `<!DOCTYPE html><html><head><title>t</title></head><body>
<script>
  window.__fetched = fetch('https://example.com/x').then(() => 'reached', () => 'blocked');
  window.__local = fetch('/data.json').then(r => r.json()).then(j => j.ok, () => 'failed');
  window.__seen = localStorage.getItem('seeded');
</script></body></html>`);
fs.writeFileSync(path.join(root, 'data.json'), '{"ok":true}');
fs.mkdirSync(path.join(root, 'g', 'x'), { recursive: true });
fs.writeFileSync(path.join(root, 'g', 'x', 'index.html'), 'game');

let server;
let browser;
test.before(async () => { server = await startServer(root); browser = await launchChrome(); });
test.after(async () => { await browser.close(); await server.close(); });

test('serves index.html with text/html and a missing file with 404', async () => {
  const ok = await fetch(server.origin + '/');
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /^text\/html/);
  assert.equal((await fetch(server.origin + '/nope.css')).status, 404);
  assert.equal((await fetch(server.origin + '/../../etc/passwd')).status, 404);
});

test('blocks a non-local request and records its host', async () => {
  const page = await browser.openPage({ width: 800, height: 600, origin: server.origin });
  await page.goto('/');
  assert.equal(await page.evaluate('window.__fetched'), 'blocked');
  assert.equal(await page.evaluate('window.__local'), true);
  assert.ok(page.blocked.some(b => b.host === 'example.com'), JSON.stringify(page.blocked));
  await page.close();
});

test('seeds localStorage before the first page script runs, and sets ubg_test', async () => {
  const page = await browser.openPage({ width: 800, height: 600, origin: server.origin, seed: { seeded: 'yes' } });
  await page.goto('/');
  assert.equal(await page.evaluate('window.__seen'), 'yes');
  assert.equal(await page.evaluate("localStorage.getItem('ubg_test')"), '1');
  await page.close();
});

test('pages do not share storage', async () => {
  const a = await browser.openPage({ width: 800, height: 600, origin: server.origin, seed: { seeded: 'a' } });
  await a.goto('/');
  const b = await browser.openPage({ width: 800, height: 600, origin: server.origin });
  await b.goto('/');
  assert.equal(await b.evaluate('window.__seen'), null);
  await a.close();
  await b.close();
});

test('blockPaths fails same-origin requests under a path', async () => {
  const page = await browser.openPage({ width: 800, height: 600, origin: server.origin, blockPaths: ['/g/'] });
  await page.goto('/');
  const r = await page.evaluate("fetch('/g/x/').then(() => 'reached', () => 'blocked')");
  assert.equal(r, 'blocked');
  await page.close();
});

test('an error status a check expects can be allowed; others are still reported', async () => {
  const page = await browser.openPage({ width: 800, height: 600, origin: server.origin });
  page.allow('/no-such-page.html');
  await page.goto('/no-such-page.html');
  await page.evaluate("fetch('/also-missing.json').then(() => 1, () => 0)");
  const errs = page.errors();
  assert.ok(!errs.includes('HTTP 404 /no-such-page.html'), errs.join(', '));
  assert.ok(errs.includes('HTTP 404 /also-missing.json'), errs.join(', '));
  await page.close();
});
