'use strict';
// node --test scripts/lib/library-css.test.js — the Library stylesheet, its fonts and icons (DESIGN.md)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SITE = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(SITE, p), 'utf8');
const css = () => read('assets/css/library.css');

// Every rule as { sel, body }, at-rule wrappers flattened (good enough for this stylesheet's shape).
function rules(src) {
  const out = [];
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean))) out.push({ sel: m[1].trim().replace(/^@media[^{]*$/, '').trim(), body: m[2] });
  return out;
}
const tokenBlock = (src, theme) => {
  const r = rules(src).find(x => x.sel === `html[data-theme="${theme}"]`);
  assert.ok(r, `no html[data-theme="${theme}"] block`);
  return Object.fromEntries([...r.body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim().toLowerCase()]));
};

const TOKENS = {
  '--bg': ['#ffffff', '#161618'], '--side': ['#f8f8f9', '#121214'], '--ink': ['#18181b', '#ececef'],
  '--ink-2': ['#52525b', '#b4b4bd'], '--ink-3': ['#71717a', '#8b8b95'], '--line': ['#e8e8eb', '#27272b'],
  '--hover': ['#f0f0f2', '#202024'], '--press': ['#e6e6ea', '#2a2a2f'], '--accent': ['#e8661c', '#f37b32'],
  '--accent-ink': ['#c2410c', '#f37b32'], '--ok': ['#15803d', '#4ade80'], '--warn': ['#b45309', '#fbbf24'],
  '--discord': ['#5865f2', '#7984f5'], '--iso': ['#0f7c8c', '#1fa0b0'], '--iso-ink': ['#0b6672', '#3fbfce'],
};

test('every DESIGN.md token has its light and dark value', () => {
  const light = tokenBlock(css(), 'light');
  const dark = tokenBlock(css(), 'dark');
  for (const [k, [l, d]] of Object.entries(TOKENS)) {
    assert.equal(light[k], l, `light ${k}`);
    assert.equal(dark[k], d, `dark ${k}`);
  }
});

test('no external url() or @import', () => {
  const src = css();
  assert.doesNotMatch(src, /url\(\s*['"]?(https?:)?\/\//i);
  assert.doesNotMatch(src, /fonts\.googleapis|fonts\.gstatic/i);
  assert.doesNotMatch(src, /@import/i);
});

test('Geist faces are optional and same-origin, and the font file is real woff2', () => {
  const faces = css().match(/@font-face\s*\{[^}]*\}/g) || [];
  const geist = faces.filter(f => /font-family:\s*['"]?Geist['"]?\s*;/.test(f));
  assert.ok(geist.length >= 1, 'no Geist @font-face');
  for (const f of geist) {
    assert.match(f, /font-display:\s*optional/);
    const src = f.match(/url\(['"]?([^'")]+)['"]?\)/)[1];
    assert.match(src, /^\/assets\/fonts\/[a-z0-9-]+\.woff2$/);
    const buf = fs.readFileSync(path.join(SITE, src));
    assert.equal(buf.subarray(0, 4).toString('latin1'), 'wOF2', src);
  }
  assert.ok(fs.existsSync(path.join(SITE, 'assets/fonts/OFL-Geist.txt')), 'licence file');
});

// Hover is a colour change only: the card's thumbnail hairline turning orange is an inset ring, which is a border, not a shadow.
test('no hover transform, and no drop shadow on cards', () => {
  for (const r of rules(css())) {
    if (r.sel.includes(':hover')) assert.doesNotMatch(r.body, /(^|;|\s)transform\s*:/, r.sel);
    if (r.sel.includes('.lb-card')) for (const [, v] of r.body.matchAll(/box-shadow\s*:\s*([^;]+)/g)) assert.ok(v.split(/,(?![^(]*\))/).every(p => /\binset\b/.test(p) || /^\s*none\s*$/.test(p)), r.sel + ': ' + v);
  }
});

test('no lab-only classes are left', () => {
  assert.doesNotMatch(css(), /\.lab-|data-lab/);
});

const LIBRARY_ICONS = ['search', 'mask', 'moon', 'sun', 'download', 'heart', 'shuffle', 'expand', 'restart', 'share', 'external',
  'help', 'star', 'left', 'right', 'down', 'menu', 'play', 'x', 'home', 'chart', 'save', 'info', 'clock', 'chat', 'shield', 'sparkle',
  'check', 'grid', 'dense', 'wide', 'upload', 'copy', 'trash', 'table', 'file', 'alert', 'narrow', 'puzzle', 'history', 'folder',
  'link', 'sliders'];

test('icons.js defines the 43 Library icons and none of the old ones', () => {
  const src = read('assets/js/icons.js');
  for (const n of LIBRARY_ICONS) assert.ok(src.includes(`id="i-${n}"`), `i-${n}`);
  assert.equal((src.match(/id="icon-[a-z0-9-]+"/g) || []).length, 0, 'old icon-* symbols');
});

// Task 13: the old look is gone, so a stale page that still asked for these files would get a 404 (qa-links checks pages).
test('the old stylesheets, scripts and font are deleted', () => {
  for (const p of ['assets/css/redesign.css', 'assets/css/style.css', 'assets/js/render.js', 'assets/js/play.js', 'assets/fonts/inter-latin.woff2'])
    assert.ok(!fs.existsSync(path.join(SITE, p)), p + ' still exists');
});

test('focus mode hides the sidebar only at 961px and wider, so the phone drawer always works', () => {
  const src = css().replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal((src.match(/html\.lb-focus \.lb-side\b/g) || []).length, 1, 'one focus-mode sidebar rule');
  const at = src.indexOf('html.lb-focus .lb-side');
  const open = src.lastIndexOf('@media (min-width: 961px) {', at);
  assert.ok(open >= 0, 'inside @media (min-width: 961px)');
  const between = src.slice(open, at);
  assert.equal((between.match(/\{/g) || []).length - (between.match(/\}/g) || []).length, 1, 'the media block is still open at the rule');
});

test('a closed announcement is hidden before first paint', () => {
  const r = rules(css());
  assert.ok(r.some(x => x.sel.split(',').map(s => s.trim()).includes('html.iso-closed #isoAlert') && /display\s*:\s*none/.test(x.body)), 'html.iso-closed #isoAlert');
});
