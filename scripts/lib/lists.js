'use strict';
// The sidebar's lists: New, Recently fixed and the 20 categories, with their counts.
const { isRecentlyFixed } = require('../../assets/js/cards');

const listed = games => games.filter(g => g.status !== 'broken');
const tagLabel = t => (t === 'rpg' ? 'RPG' : t.charAt(0).toUpperCase() + t.slice(1));

function listCounts(games, now = new Date()) {
  const l = listed(games);
  return { new: l.filter(g => g.new).length, fixed: l.filter(g => isRecentlyFixed(g, now)).length };
}

/** [{ id, label, count }] for every tag a listed game carries, alphabetical by id. */
function tagCounts(games) {
  const counts = {};
  for (const g of listed(games)) for (const t of g.tags || []) counts[t] = (counts[t] || 0) + 1;
  return Object.keys(counts).sort().map(id => ({ id, label: tagLabel(id), count: counts[id] }));
}

module.exports = { listed, listCounts, tagCounts, tagLabel };
