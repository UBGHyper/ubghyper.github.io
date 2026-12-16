// shell.js — what the Library shell does (scripts/lib/shell.js renders its HTML): search suggestions, the "/" key,
// the favourites count and the install button. Loaded deferred on every page, after search-core.js.
// Owned elsewhere, once each: the phone menu, the disguise menu and the announcement (camo.js), the theme
// button (utils.js).
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tagName = t => (t === 'rpg' ? 'RPG' : String(t).charAt(0).toUpperCase() + String(t).slice(1));
  const gamePage = g => `/games/${encodeURIComponent(g.url)}.html`;

  // ── Favourites count in the sidebar ────────────────────────
  function favCount() {
    const el = document.querySelector('[data-fav-count]');
    if (!el) return;
    let n = 0;
    try {
      const list = JSON.parse(localStorage.getItem('ubg_fav') || localStorage.getItem('favorites') || '[]');
      n = Array.isArray(list) ? list.length : 0;
    } catch (e) { /* unreadable: show nothing */ }
    el.textContent = n ? String(n) : '';
  }

  // ── Search suggestions ─────────────────────────────────────
  let gamesP = null;
  const games = () => gamesP || (gamesP = fetch('/assets/games.json')
    .then(r => r.json()).then(all => all.filter(g => g.status !== 'broken')).catch(() => { gamesP = null; return []; }));

  function mountSearch() {
    const input = $('q');
    const box = $('lbAc');
    const form = input && input.form;
    if (!input || !box || !form || input.dataset.bound) return;
    input.dataset.bound = '1';
    let active = -1;
    let seq = 0;

    const hl = (name, q) => {
      const i = name.toLowerCase().indexOf(q.toLowerCase());
      return i < 0 ? E(name) : `${E(name.slice(0, i))}<mark>${E(name.slice(i, i + q.length))}</mark>${E(name.slice(i + q.length))}`;
    };
    const thumb = g => (typeof window.gameThumb === 'function' && g.image ? window.gameThumb(g) : '');
    const close = () => {
      box.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    };
    const render = async () => {
      const q = input.value.trim();
      const mine = ++seq;
      if (!q) { close(); return; }
      const list = await games();
      if (mine !== seq) return; // a newer keystroke won
      const S = window.UBGSearch;
      const items = S ? S.suggest(q, list, 6) : [];
      const dym = items.length || !S ? null : S.didYouMean(q, list);
      box.innerHTML = items.length
        ? items.map((g, i) => {
          const src = thumb(g);
          return `<a role="option" id="ac${i}" class="lb-ac-row" href="${gamePage(g)}" aria-selected="false">` +
            `${src ? `<img src="${E(src)}" alt="" width="36" height="36" loading="lazy" decoding="async">` : '<span class="lb-ac-img"></span>'}` +
            `<span class="lb-ac-name">${hl(g.name, q)}</span><span class="lb-ac-tag">${E(tagName((g.tags || [])[0] || ''))}</span></a>`;
        }).join('') + `<a class="lb-ac-all" href="/?q=${encodeURIComponent(q)}">See every game matching “${E(q)}”</a>`
        : `<p class="lb-ac-none">No game called “${E(q)}”.${dym ? ` Did you mean <a href="${gamePage(dym)}">${E(dym.name)}</a>?` : ' Try a shorter name.'}</p>`;
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    };
    const move = k => {
      const rows = [...box.querySelectorAll('.lb-ac-row')];
      if (!rows.length) return;
      active = (active + k + rows.length) % rows.length;
      rows.forEach((r, i) => r.setAttribute('aria-selected', String(i === active)));
      input.setAttribute('aria-activedescendant', rows[active].id);
    };

    input.addEventListener('focus', () => { games(); if (input.value.trim()) render(); }, { passive: true });
    input.addEventListener('input', render);
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (box.hidden) render(); else move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Escape') { if (!box.hidden) { e.preventDefault(); close(); } }
      else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        location.href = box.querySelectorAll('.lb-ac-row')[active].getAttribute('href');
      }
    });
    form.addEventListener('submit', close);
    document.addEventListener('click', e => { if (!e.target.closest('.lb-search')) close(); });
  }

  // "/" jumps to search, unless the visitor is typing somewhere.
  function bindSlash() {
    document.addEventListener('keydown', e => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const q = $('q');
      if (!q) return;
      e.preventDefault();
      q.focus();
    });
  }

  // ── Install: only shown once the browser offers it ─────────
  function bindInstall() {
    const btn = $('installBtn');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    let deferred = null;
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferred = e;
      btn.hidden = false;
    });
    btn.addEventListener('click', () => {
      if (!deferred) { btn.hidden = true; return; }
      deferred.prompt();
      Promise.resolve(deferred.userChoice).finally(() => { deferred = null; btn.hidden = true; });
    });
    window.addEventListener('appinstalled', () => { deferred = null; btn.hidden = true; });
  }

  // ── Hearts ─────────────────────────────────────────────────
  // The one owner of every [data-fav] button (cards, rows, the player). A page that reacts to a change, like the
  // favourites page's Undo, listens for 'ubg:fav' on document instead of binding its own click handler.
  function readFavs() {
    try {
      const l = JSON.parse(localStorage.getItem('ubg_fav') || localStorage.getItem('favorites') || '[]');
      return Array.isArray(l) ? l : [];
    } catch (e) { return []; }
  }
  // Generated pages can't know what a visitor saved: mark their hearts from storage.
  function syncHearts(root) {
    const saved = new Set(readFavs());
    (root || document).querySelectorAll('[data-fav]').forEach(b => b.setAttribute('aria-pressed', String(saved.has(b.dataset.fav))));
  }
  function toggleFav(url, surface) {
    const list = readFavs();
    const i = list.indexOf(url);
    const on = i < 0;
    if (on) list.push(url); else list.splice(i, 1);
    try { localStorage.setItem('ubg_fav', JSON.stringify(list)); } catch (e) { /* storage full or blocked */ }
    // utils.js keeps its own copy for the pages that still read it
    if (typeof favSet !== 'undefined' && favSet instanceof Set) { if (on) favSet.add(url); else favSet.delete(url); }
    document.querySelectorAll('[data-fav]').forEach(b => { if (b.dataset.fav === url) b.setAttribute('aria-pressed', String(on)); });
    favCount();
    if (window.ubgTrack) window.ubgTrack(on ? 'favorite_add' : 'favorite_remove', { game_id: url, surface });
    document.dispatchEvent(new CustomEvent('ubg:fav', { detail: { url, on } }));
    return on;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-fav]');
    if (!b || !b.dataset.fav) return;
    e.preventDefault();
    const where = b.closest('[data-fav-surface]');
    toggleFav(b.dataset.fav, where ? where.dataset.favSurface : 'grid');
  });

  // ── "On this page" (About, Contact, Privacy) ───────────────
  // Marks the last section whose top has passed just under the top bar. A section reached through a link stays
  // marked while it is on screen: on a short page the last sections can never scroll up to the top bar.
  function bindToc() {
    const links = [...document.querySelectorAll('.ab-toc a[href^="#"]')];
    const secs = links.map(a => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
    if (!secs.length) return;
    let pinned = null;
    const onScreen = el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; };
    const spy = () => {
      if (pinned && !onScreen(pinned)) pinned = null;
      let cur = secs[0];
      for (const s of secs) if (s.getBoundingClientRect().top <= 120) cur = s;
      if (pinned) cur = pinned;
      links.forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + cur.id));
    };
    const pin = () => {
      const t = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      pinned = secs.includes(t) ? t : null;
      spy();
    };
    addEventListener('scroll', spy, { passive: true });
    addEventListener('hashchange', pin);
    pin();
  }

  favCount();
  syncHearts();
  bindToc();
  window.addEventListener('storage', e => { if (e.key === 'ubg_fav' || e.key === 'favorites') { favCount(); syncHearts(); } });
  mountSearch();
  bindSlash();
  bindInstall();
  window.UBGShell = { favCount, syncHearts, toggleFav, readFavs };
})();
