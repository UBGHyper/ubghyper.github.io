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

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);
  const tagLabel = (t) => (!t ? '' : t === 'rpg' ? 'RPG' : t.charAt(0).toUpperCase() + t.slice(1));
  const pageHref = (g) => '/games/' + encodeURIComponent(g.url) + '.html';

  // One flag at most, so the meta line never wraps: Fixed beats New.
  function flagHtml(g, now) {
    if (isRecentlyFixed(g, now)) return '<span class="lb-flag fixed">Fixed</span>';
    if (g.new) return '<span class="lb-flag">New</span>';
    return '';
  }

  /** A grid card. The heart sits beside the link, never inside it (a button in a link is invalid and eats the click).
   *  thumb comes from the caller: gameThumb(g) in the browser, gameThumbView(g) in the generators. */
  function cardHtml(g, { thumb = '', fav = false, eager = false, now = new Date() } = {}) {
    const img = thumb
      ? '<img src="' + esc(thumb) + '" alt="" width="200" height="200" loading="' + (eager ? 'eager' : 'lazy') + '" decoding="async" onerror="this.remove()">'
      : '';
    return '<div class="lb-card">'
      + '<a href="' + pageHref(g) + '">'
      + '<span class="lb-thumb">' + img + '</span>'
      + '<span class="lb-name">' + esc(g.name) + '</span>'
      + '<span class="lb-meta">' + esc(tagLabel((g.tags || [])[0])) + flagHtml(g, now) + '</span>'
      + '</a>'
      + '<button class="lb-fav" type="button" data-fav="' + esc(g.url) + '" aria-pressed="' + (fav ? 'true' : 'false') + '" aria-label="Add ' + esc(g.name) + ' to favorites">'
      + '<svg class="i" aria-hidden="true"><use href="#i-heart"/></svg></button>'
      + '</div>';
  }

  /** The compact row for "Continue playing" and "More like this": a small icon, the name, one meta line. */
  function rowHtml(g, { thumb = '', meta = '' } = {}) {
    const ic = thumb
      ? '<img src="' + esc(thumb) + '" alt="" width="44" height="44" loading="lazy" decoding="async" onerror="this.remove()">'
      : '<span class="lb-row-ic"></span>';
    return '<a class="lb-row" href="' + pageHref(g) + '">' + ic
      + '<div><b>' + esc(g.name) + '</b><span>' + esc(meta) + '</span></div></a>';
  }

  return { FIXED_DAYS, isRecentlyFixed, tagLabel, cardHtml, rowHtml };
});
