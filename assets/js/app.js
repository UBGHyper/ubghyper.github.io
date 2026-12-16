// app.js — the homepage: the "All games" grid (search, sort, card size, Random) and the "Continue playing" row.
// Cards come from cards.js (UBGCards.cardHtml), search ranking from search-core.js (UBGSearch), the games list
// and thumbnails from utils.js. The top bar's suggestion box is shell.js's; this file only filters the grid.
//
// The grid's last child is the in-grid ad row (.lb-infeed, placed in grid row 3 by CSS). Redraws remove only
// .lb-card children and insert the new cards in front of it: moving or recreating it would reload the ad.

// Old category links (/?cat=racing) go to the category page, which now holds that list.
(function () {
  const cat = new URLSearchParams(location.search).get('cat');
  if (cat && /^[a-z0-9-]{1,40}$/.test(cat)) location.replace(`/games/cat-${cat}.html`);
})();

(function () {
  'use strict';
  const grid = document.getElementById('gamesGrid');
  if (!grid) return;
  const infeed = grid.querySelector(':scope > .lb-infeed');
  const $ = id => document.getElementById(id);
  const C = window.UBGCards;
  const S = window.UBGSearch;

  let allGames = [];
  let sort = 'default';
  let query = '';

  const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || ''); return v == null ? d : v; } catch (e) { return d; } };
  const favs = () => new Set(window.UBGShell ? window.UBGShell.readFavs() : readJSON('ubg_fav', []));
  const pageOf = g => `/games/${encodeURIComponent(g.url)}.html`;

  // ── Sort ──────────────────────────────────────────────────
  function sorted(list) {
    if (sort === 'az') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'played') {
      const pt = readJSON('ubg_pt', {});
      const total = g => Object.values(pt[g.url] || {}).reduce((x, y) => x + (+y || 0), 0);
      return [...list].sort((a, b) => total(b) - total(a));
    }
    if (sort === 'new') return [...list].sort((a, b) => (b.new ? 1 : 0) - (a.new ? 1 : 0));
    return list;
  }

  // ── Grid ──────────────────────────────────────────────────
  function columns() {
    return getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  }
  // Fewer than two full rows: the ad row falls in after the cards instead of leaving an empty row above it.
  function fitInfeed() {
    grid.classList.toggle('lb-few', grid.querySelectorAll(':scope > .lb-card').length < 2 * columns());
  }

  function render() {
    const q = query.trim();
    const shown = sorted(q ? (S ? S.suggest(q, allGames, Infinity) : allGames) : allGames);
    const saved = favs();
    const now = new Date();
    const tpl = document.createElement('template');
    tpl.innerHTML = shown.map((g, i) => C.cardHtml(g, { thumb: gameThumb(g), fav: saved.has(g.url), eager: i < 12, now })).join('');
    grid.querySelectorAll(':scope > .lb-card').forEach(c => c.remove());
    grid.insertBefore(tpl.content, infeed);
    grid.removeAttribute('aria-busy');
    fitInfeed();

    $('resultsCount').textContent = `${shown.length} game${shown.length === 1 ? '' : 's'}`;
    $('gridTitle').textContent = q ? `Games matching “${q}”` : 'All games';
    const empty = $('gridEmpty');
    empty.hidden = shown.length > 0;
    if (!shown.length) {
      const dym = S && S.didYouMean(q, allGames);
      const msg = $('gridEmptyMsg');
      msg.textContent = dym ? 'Did you mean ' : 'Try a different search.';
      if (dym) {
        const a = document.createElement('a');
        a.className = 'lb-inline';
        a.href = pageOf(dym);
        a.textContent = dym.name;
        msg.append(a, '?');
      }
    }
  }

  // ── Continue playing ─────────────────────────────────────
  // index.html drew the row before first paint from the slugs alone; this puts in the icons and categories and
  // drops games that are no longer listed.
  function renderRecent() {
    const shelf = $('recentShelf');
    const track = $('recentTrack');
    const recent = readJSON('ubg_recent', []);
    const byUrl = new Map(allGames.map(g => [g.url, g]));
    const games = (Array.isArray(recent) ? recent : []).map(u => byUrl.get(u)).filter(Boolean).slice(0, 12);
    if (!games.length) { shelf.hidden = true; return; }
    track.innerHTML = games.map(g => C.rowHtml(g, { thumb: gameThumb(g), meta: C.tagLabel((g.tags || [])[0]) })).join('');
    shelf.hidden = false;
    track.classList.toggle('is-more', track.scrollWidth > track.clientWidth + 1);
  }
  $('recentClear').addEventListener('click', () => {
    try { localStorage.removeItem('ubg_recent'); } catch (e) { /* storage blocked */ }
    $('recentShelf').hidden = true;
  });

  // ── Search (the top bar's box filters this grid) ─────────
  function setQuery(q) {
    query = q;
    const p = new URLSearchParams(location.search);
    p.delete('search');
    if (q.trim()) p.set('q', q.trim()); else p.delete('q');
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
    if (allGames.length) render();
  }
  const input = $('q');
  if (input) {
    let timer = null;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => setQuery(input.value), 110);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.defaultPrevented && input.value) { input.value = ''; setQuery(''); }
    });
    if (input.form) input.form.addEventListener('submit', e => {
      e.preventDefault();
      clearTimeout(timer);
      setQuery(input.value);
      input.blur();
      grid.scrollIntoView({ block: 'nearest' });
    });
  }
  $('gridClear').addEventListener('click', () => {
    if (input) { input.value = ''; input.focus(); }
    setQuery('');
  });

  // ── Sort, card size, Random ──────────────────────────────
  const press = (group, btn) => group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  document.addEventListener('click', e => {
    const s = e.target.closest('.lb-tools [data-sort]');
    if (s) {
      press(s.parentNode, s);
      sort = s.dataset.sort;
      if (allGames.length) render();
      return;
    }
    const size = e.target.closest('#vGrid, #vDense');
    if (size) {
      const dense = size.id === 'vDense';
      grid.classList.toggle('dense', dense);
      press(size.parentNode, size);
      fitInfeed();
      return;
    }
    if (e.target.closest('[data-random]')) pickRandom();
  });

  // Weighted toward the visitor's three most-played categories once they have played for a minute or so.
  function pickRandom() {
    if (!allGames.length) return;
    const pt = readJSON('ubg_pt', {});
    const byUrl = new Map(allGames.map(g => [g.url, g]));
    const score = {};
    let total = 0;
    for (const [url, days] of Object.entries(pt)) {
      const g = byUrl.get(url);
      if (!g || !days || typeof days !== 'object') continue;
      const sum = Object.values(days).reduce((a, b) => a + (+b || 0), 0);
      total += sum;
      (g.tags || []).forEach(t => { score[t] = (score[t] || 0) + sum; });
    }
    let pool = allGames;
    if (total > 60 && Object.keys(score).length) {
      const top = Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
      const inTop = allGames.filter(g => (g.tags || []).some(t => top.includes(t)));
      if (inTop.length && Math.random() < 0.7) pool = inTop;
    }
    location.assign(pageOf(pool[Math.floor(Math.random() * pool.length)]));
  }

  let resizeTimer = null;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fitInfeed, 150); }, { passive: true });

  // ── Boot ─────────────────────────────────────────────────
  const params = new URLSearchParams(location.search);
  query = params.get('q') || params.get('search') || '';
  if (query && input) input.value = query;

  loadGamesList().then(list => {
    allGames = list.filter(g => g && g.name && g.url && g.status !== 'broken');
    if (params.has('search')) setQuery(query); else render();
    renderRecent();
  }, () => {
    grid.querySelectorAll(':scope > .lb-card').forEach(c => c.remove());
    grid.removeAttribute('aria-busy');
    $('gridEmpty').hidden = false;
    $('gridEmpty').querySelector('h2').textContent = 'The games list did not load';
    $('gridEmptyMsg').textContent = 'Check your connection and refresh the page.';
    $('gridClear').hidden = true;
  });

  // Offline shell (sw.js is network-first for pages, so deploys stay instant). Only the homepage registers it.
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  }
})();
