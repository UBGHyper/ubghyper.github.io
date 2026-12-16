'use strict';
// Ad slots for pages that set-ad-units.js does not write itself (the category pages).
//
// set-ad-units.js owns every unit: it fills the <!-- UBG-AD:{placement} --> blocks in index.html and play.html,
// and the <!-- UBG-CMP --> head block (GPT, Pubfuture's loader and the empty-slot collapse). Other generators copy
// a filled block from there, so a unit id is written in one place, and `set-ad-units.js --clear` (run on the
// Render mirror) leaves them nothing to copy.
const fs = require('fs');
const path = require('path');

const SITE = path.resolve(__dirname, '..', '..');
const FILES = new Set(['index.html', 'play.html']);

function between(file, start, end, root) {
  if (!FILES.has(file)) throw new Error(`ad blocks are read from index.html or play.html, not ${file}`);
  const s = fs.readFileSync(path.join(root, file), 'utf8');
  const i = s.indexOf(start);
  if (i < 0) return '';
  const from = i + start.length;
  const j = s.indexOf(end, from);
  // A cleared placement is the start marker alone; never reach into the next block for its end.
  if (j < 0 || s.indexOf(start, from) > -1 && s.indexOf(start, from) < j) return '';
  return s.slice(from, j).trim();
}

/** The filled block of one placement, without its markers; '' when the placement is empty, cleared or absent. */
function readAdBlock(file, placement, root = SITE) {
  return between(file, `<!-- UBG-AD:${placement} -->`, `<!-- /UBG-AD:${placement} -->`, root);
}

/** The ad partner's head tags (the UBG-CMP block), without markers; '' when cleared. */
function readCmpBlock(file, root = SITE) {
  return between(file, '<!-- UBG-CMP -->', '<!-- /UBG-CMP -->', root);
}

module.exports = { readAdBlock, readCmpBlock };
