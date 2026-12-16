#!/usr/bin/env node
'use strict';
// SEO parity guard for the Library redesign.
//
//   node scripts/qa-seo-parity.js --snapshot [--root <dir>]   record every page's search-facing content
//   node scripts/qa-seo-parity.js [--only <glob,glob>]        compare this checkout against the record
//
// Pages: every <loc> in sitemap.xml plus the noindexed landing pages in scripts/noindex-landing.js.
// A page passes when its title, description, canonical, robots, h1s and JSON-LD are unchanged, it keeps at
// least 97% of its words, and it still links to every game page it linked to before (see lib/seo-extract.js).
//
// The record (scripts/seo-baseline.json) is git-ignored: it is taken from main, and before the merge it is
// taken again from main's latest checkout with --root, because the daily ratings bot changes game pages'
// JSON-LD. A failure here means search copy was lost: restore it, never re-snapshot to make it pass.

const fs = require('fs');
const path = require('path');
const { extractSeo } = require('./lib/seo-extract');

const SITE = path.resolve(__dirname, '..');
const ORIGIN = 'https://ubghyper.github.io';
const WORD_FLOOR = 0.97;

function arg(name) {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
}

function pagesOf(root) {
  const xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const files = new Set();
  for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    let p = loc.trim().replace(ORIGIN, '');
    if (p === '' || p.endsWith('/')) p += 'index.html';
    files.add(p.replace(/^\//, ''));
  }
  const noindex = require(path.join(root, 'scripts', 'noindex-landing.js'));
  for (const slug of noindex) files.add(`${slug}.html`);
  return [...files].sort();
}

function globRe(globs) {
  const parts = globs.split(',').map(g => g.trim()).filter(Boolean).map(g =>
    g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*'));
  return new RegExp(`^(?:${parts.join('|')})$`);
}

function read(root, file) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) return null;
  return extractSeo(fs.readFileSync(full, 'utf8'), '/' + file.replace(/(^|\/)index\.html$/, '$1'));
}

const show = v => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 160 ? s.slice(0, 157) + '...' : s;
};

function compare(file, before, after) {
  const out = [];
  if (!after) return [`${file}: page is missing`];
  for (const k of ['title', 'description', 'canonical', 'robots', 'h1']) {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) out.push(`${file}: ${k}: ${show(before[k])} -> ${show(after[k])}`);
  }
  if (JSON.stringify(before.jsonld) !== JSON.stringify(after.jsonld)) {
    const n = Math.max(before.jsonld.length, after.jsonld.length);
    for (let i = 0; i < n; i++) {
      const a = JSON.stringify(before.jsonld[i]);
      const b = JSON.stringify(after.jsonld[i]);
      if (a === b) continue;
      let j = 0;
      while (a && b && a[j] === b[j]) j++;
      out.push(`${file}: jsonld[${i}]: ${show((a || 'none').slice(Math.max(0, j - 40)))} -> ${show((b || 'none').slice(Math.max(0, j - 40)))}`);
    }
  }
  if (after.words < Math.floor(before.words * WORD_FLOOR)) out.push(`${file}: words: ${before.words} -> ${after.words}`);
  const lost = before.gameLinks.filter(l => !after.gameLinks.includes(l));
  if (lost.length) out.push(`${file}: gameLinks: lost ${lost.length} (${show(lost.join(' '))})`);
  return out;
}

function main() {
  const baselineFile = arg('--baseline') || path.join(SITE, 'scripts', 'seo-baseline.json');
  if (process.argv.includes('--snapshot')) {
    const root = path.resolve(arg('--root') || SITE);
    const record = {};
    for (const f of pagesOf(root)) {
      const r = read(root, f);
      if (!r) { console.error(`missing in ${root}: ${f}`); process.exit(1); }
      record[f] = r;
    }
    fs.writeFileSync(baselineFile, JSON.stringify(record));
    console.log(`snapshot: ${Object.keys(record).length} pages from ${root} -> ${path.relative(SITE, baselineFile)}`);
    return;
  }
  if (!fs.existsSync(baselineFile)) { console.error('no baseline: run with --snapshot first'); process.exit(1); }
  const record = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
  const only = arg('--only');
  const re = only ? globRe(only) : null;
  const files = Object.keys(record).filter(f => !re || re.test(f));
  if (!files.length) { console.error(`no baseline pages match ${only}`); process.exit(1); }
  const problems = [];
  const failed = new Set();
  for (const f of files) {
    const diffs = compare(f, record[f], read(SITE, f));
    if (diffs.length) { failed.add(f); problems.push(...diffs); }
  }
  if (!problems.length) { console.log(`PASS ${files.length} pages`); return; }
  problems.forEach(p => console.log(p));
  console.log(`FAIL ${problems.length} differences in ${failed.size} of ${files.length} pages`);
  process.exit(1);
}

if (require.main === module) main();
module.exports = { compare, pagesOf, globRe };
