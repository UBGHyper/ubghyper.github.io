#!/usr/bin/env node
'use strict';
// Fills the Library shell into the hand-made pages (the generators render it themselves).
//
//   node scripts/apply-shell.js           rewrite every page that carries the UBG-SHELL markers
//   node scripts/apply-shell.js --check   exit 1 if any of them is out of date (run after a games.json change:
//                                         the sidebar carries the category counts)
//
// A page joins when its Library rebuild adds the five marker pairs (see MARKERS in lib/shell.js): boot right
// after the analytics.js tag in <head>, then skip, side, top and notice in <body>.

const fs = require('fs');
const path = require('path');
const { renderShell, applyShell, MARKERS } = require('./lib/shell');

const SITE = path.resolve(__dirname, '..');

// page -> the sidebar item it marks as current ('' for none)
const PAGES = {
  'index.html': 'home',
  'favorites.html': 'favorites',
  'stats.html': 'stats',
  'saves.html': 'saves',
  'about.html': 'about',
  'contact.html': '',
  'privacy.html': '',
  '404.html': '',
  'cool-ubg-games.html': '',
  'free-online-games.html': '',
  'play.html': '',
};

function main() {
  const check = process.argv.includes('--check');
  const games = JSON.parse(fs.readFileSync(path.join(SITE, 'assets', 'games.json'), 'utf8'));
  const stale = [];
  const pending = [];
  let done = 0;
  for (const [file, current] of Object.entries(PAGES)) {
    const full = path.join(SITE, file);
    const html = fs.readFileSync(full, 'utf8');
    if (!html.includes(MARKERS.boot[0])) { pending.push(file); continue; }
    const out = applyShell(html, renderShell({ current, games }));
    done++;
    if (out === html) continue;
    if (check) stale.push(file);
    else fs.writeFileSync(full, out);
  }
  if (pending.length) console.log(`not on the Library shell yet: ${pending.join(', ')}`);
  if (check && stale.length) {
    console.log(`FAIL shell out of date: ${stale.join(', ')} (run node scripts/apply-shell.js)`);
    process.exit(1);
  }
  console.log(check ? `shell up to date (${done} pages)` : `shell applied (${done} pages)`);
}

if (require.main === module) main();
module.exports = { PAGES };
