// favorites.js — the Favorites page. Needs utils.js (gameThumb, loadGamesList), cards.js and shell.js.
// The hearts belong to shell.js: this page listens for 'ubg:fav' to drop a removed card and offer Undo.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const playUrl = url => '/games/' + encodeURIComponent(url) + '.html';
  let byUrl = null;
  let listed = [];
  let sort = 'recent';
  let order = [];       // ubg_fav as last drawn (oldest first), to put an undone favourite back where it was
  let removed = null;

  function playedSecs() {
    let pt = {};
    try { pt = JSON.parse(localStorage.getItem('ubg_pt') || '{}') || {}; } catch (e) { /* unreadable */ }
    return url => Object.values(pt[url] || {}).reduce((a, v) => a + (typeof v === 'number' && v > 0 ? v : 0), 0);
  }

  function render() {
    order = UBGShell.readFavs();
    const list = order.map(u => byUrl[u]).filter(Boolean);
    if (sort === 'recent') list.reverse();
    else if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'played') { const p = playedSecs(); list.sort((a, b) => p(b.url) - p(a.url)); }

    $('favFull').hidden = !list.length;
    $('favEmpty').hidden = !!list.length;
    if (!list.length && order.length) $('favEmptyMsg').textContent = 'Your saved games are no longer available.';
    $('favCount').textContent = list.length + (list.length === 1 ? ' game' : ' games');
    $('gamesGrid').innerHTML = list.map((g, i) => UBGCards.cardHtml(g, { thumb: gameThumb(g), fav: true, eager: i < 12 })).join('');
    $('gamesGrid').removeAttribute('aria-busy');
    document.querySelectorAll('[data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === sort)));
  }

  function undo() {
    if (!removed) return;
    const list = UBGShell.readFavs();
    if (!list.includes(removed.url)) list.splice(Math.min(removed.at, list.length), 0, removed.url);
    try { localStorage.setItem('ubg_fav', JSON.stringify(list)); } catch (e) { /* storage blocked */ }
    if (typeof favSet !== 'undefined' && favSet instanceof Set) favSet.add(removed.url);
    if (window.ubgTrack) window.ubgTrack('favorite_add', { game_id: removed.url, surface: 'favorites_page' });
    removed = null;
    $('favUndo').hidden = true;
    UBGShell.favCount();
    render();
  }

  document.addEventListener('ubg:fav', e => {
    const { url, on } = e.detail;
    if (on || !byUrl) return;
    removed = { url, at: order.indexOf(url) };
    const g = byUrl[url];
    $('favUndo').innerHTML = `Removed ${E(g ? g.name : url)} from favorites. <button type="button" class="lb-link-btn" id="favUndoBtn">Undo</button>`;
    $('favUndo').hidden = false;
    render();
  });

  document.addEventListener('click', e => {
    const s = e.target.closest('[data-sort]');
    if (s) { sort = s.dataset.sort; render(); return; }
    if (e.target.closest('#favUndoBtn')) { undo(); return; }
    if (e.target.closest('#favRandom')) {
      const list = UBGShell.readFavs().filter(u => byUrl && byUrl[u]);
      if (list.length) location.href = playUrl(list[Math.floor(Math.random() * list.length)]);
      return;
    }
    if (e.target.closest('#favPick') && listed.length) location.href = playUrl(listed[Math.floor(Math.random() * listed.length)].url);
  });

  async function init() {
    try {
      listed = (await loadGamesList()).filter(g => g && g.name && g.url && g.status !== 'broken');
    } catch (e) {
      $('gamesGrid').innerHTML = '<p class="lb-undo">Couldn\'t load the game list. Please refresh the page.</p>';
      return;
    }
    byUrl = {};
    for (const g of listed) byUrl[g.url] = g;
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
