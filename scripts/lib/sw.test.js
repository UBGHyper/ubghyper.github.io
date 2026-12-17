// sw.js: the service worker's precache list. caches.addAll() rejects the whole install if one file is missing, so a
// precached file that was deleted would stop every new service worker from installing.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const shell = JSON.parse(src.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));

test('the cache name is bumped for the Library launch', () => {
  assert.match(src, /const CACHE = 'ubghyper-v9';/);
});

test('every precached file exists', () => {
  for (const p of shell) {
    const file = p === '/' ? 'index.html' : p.slice(1);
    assert.ok(fs.existsSync(path.join(ROOT, file)), p + ' is precached but missing');
  }
});

test('the Library stylesheet, scripts and font are precached', () => {
  for (const p of ['/assets/css/library.css', '/assets/js/shell.js', '/assets/js/cards.js', '/assets/js/search-core.js', '/assets/fonts/geist-latin.woff2'])
    assert.ok(shell.includes(p), p + ' not precached');
});
