// cards.js — game card helpers shared by the page generators (Node) and the browser (window.UBGCards).
// One copy of each rule, so a card or a badge can never differ between a generated page and a redrawn grid.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UBGCards = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A game marked `fixed: "YYYY-MM-DD"` shows as recently fixed for 30 days (it was broken, or replaced with a
  // working copy). Never while it is buggy or broken.
  const FIXED_DAYS = 30;

  function isRecentlyFixed(g, now = new Date()) {
    if (!g || !g.fixed || g.status === 'buggy' || g.status === 'broken') return false;
    const t = Date.parse(g.fixed + 'T00:00:00Z');
    return !isNaN(t) && (now.getTime() - t) / 864e5 <= FIXED_DAYS;
  }

  return { FIXED_DAYS, isRecentlyFixed };
});
