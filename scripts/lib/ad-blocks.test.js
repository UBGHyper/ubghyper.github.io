// Tests for scripts/lib/ad-blocks.js: category pages copy their ad slots from index.html / play.html,
// so set-ad-units.js stays the only owner of every unit (and --clear on the mirror clears them too).
// Run: node --test scripts/lib/ad-blocks.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readAdBlock, readCmpBlock } = require('./ad-blocks');

function site(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ubg-adblocks-'));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
}

const RAIL = '<aside class="ad-rail ad-rail-left"><div class="ad-aads"><div id="pf-1-1"></div></div></aside>';
const PAGE = [
  '<head><!-- UBG-CMP -->\n<script async src="gpt.js"></script>\n<!-- /UBG-CMP --></head>',
  `<body><!-- UBG-AD:rail-left -->${RAIL}<!-- /UBG-AD:rail-left -->`,
  '<!-- UBG-AD:top -->',
  '<!-- UBG-AD:strip --><!-- /UBG-AD:strip --></body>',
].join('\n');

test('returns the block between markers', () => {
  const root = site({ 'play.html': PAGE });
  assert.equal(readAdBlock('play.html', 'rail-left', root), RAIL);
  assert.equal(readCmpBlock('play.html', root), '<script async src="gpt.js"></script>');
});

test("returns '' for an empty or missing placement", () => {
  const root = site({ 'play.html': PAGE });
  assert.equal(readAdBlock('play.html', 'top', root), '', 'cleared: a marker with no end marker');
  assert.equal(readAdBlock('play.html', 'strip', root), '', 'empty block');
  assert.equal(readAdBlock('play.html', 'sidebar', root), '', 'no marker at all');
  assert.equal(readCmpBlock('play.html', site({ 'play.html': '<head><!-- UBG-CMP --></head>' })), '', 'cleared CMP');
});

test('never returns the markers themselves', () => {
  const root = site({ 'play.html': PAGE });
  for (const p of ['rail-left', 'top', 'strip', 'sidebar']) assert.doesNotMatch(readAdBlock('play.html', p, root), /UBG-AD|UBG-CMP/);
  assert.doesNotMatch(readCmpBlock('play.html', root), /UBG-AD|UBG-CMP/);
});

test('only index.html and play.html can be read', () => {
  assert.throws(() => readAdBlock('about.html', 'top'), /index\.html or play\.html/);
});
