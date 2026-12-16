// stats.js — draws the Stats page from stats-core.js. Plain DOM and CSS: no chart library.
// Needs utils.js (gameThumb, loadGamesList) and shell.js (UBGShell.readFavs).
(function () {
  'use strict';
  const S = window.UBGStats;
  const $ = id => document.getElementById(id);
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const D = k => new Date(k + 'T00:00:00Z');
  const long = k => D(k).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const short = k => D(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const fmtAxis = m => (m === 0 ? '0' : m < 60 ? m + 'm' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : ''));

  function readPt() {
    try { return JSON.parse(localStorage.getItem('ubg_pt') || '{}') || {}; } catch (e) { return {}; }
  }

  function tiles(s) {
    $('tTotal').textContent = S.fmt(s.totalSecs / 60);
    $('tGames').textContent = String(s.gamesPlayed);
    $('tStreak').textContent = s.streak === 1 ? '1 day' : s.streak + ' days';
    $('tStreakNote').textContent = s.streak ? 'Played every day since ' + short(s.streakSince) : 'Play today to start one';
    $('tFavs').textContent = String(UBGShell.readFavs().length);
  }

  function columns(s) {
    const days = s.last14;
    const max = Math.max(1, ...days.map(d => d.min));
    const step = max > 120 ? 60 : max > 30 ? 30 : 10;
    const top = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = 0; v <= top; v += step) ticks.push(v);
    const iMax = days.findIndex(d => d.min === max);
    const avg = Math.round(days.reduce((a, d) => a + d.min, 0) / 14);
    $('avg14').textContent = 'Average ' + S.fmt(avg) + ' a day';
    $('cols').setAttribute('aria-label', 'Minutes played on each of the last 14 days.' +
      (iMax >= 0 ? ' Most was ' + S.fmt(max) + ' on ' + long(days[iMax].date) + '.' : ''));
    $('cols').innerHTML =
      '<div class="st-grid">' + ticks.map(v => `<div class="st-gl${v === 0 ? ' st-base' : ''}" style="bottom:${(v / top) * 100}%"><span>${fmtAxis(v)}</span></div>`).join('') + '</div>' +
      '<div class="st-plot">' + days.map((d, i) => `
        <div class="st-col" data-tip="${E(`<b>${long(d.date)}</b><span>${d.min ? S.fmt(d.min) : 'No play'}</span>`)}">
          ${i === iMax ? `<span class="st-val" style="bottom:${(d.min / top) * 100}%">${S.fmt(d.min)}</span>` : ''}
          <span class="st-bar" style="height:${(d.min / top) * 100}%"></span>
        </div>`).join('') + '</div>' +
      '<div class="st-x">' + days.map((d, i) => {
        const dd = D(d.date).getUTCDate();
        return `<span${i % 2 ? ' class="st-odd"' : ''}>${i === 0 || dd === 1 ? short(d.date) : dd}</span>`;
      }).join('') + '</div>';
    $('colsTable').innerHTML = '<thead><tr><th scope="col">Day</th><th scope="col">Playtime</th></tr></thead><tbody>' +
      days.map(d => `<tr><td>${long(d.date)}</td><td>${S.fmt(d.min)}</td></tr>`).join('') + '</tbody>';
  }

  function categories(s) {
    const rows = s.cats;
    const cmax = Math.max(1, ...rows.map(c => c.secs));
    $('cats').setAttribute('aria-label', 'Share of playtime by category. ' + rows.map(c => `${c.label} ${c.pct}%`).join(', '));
    $('cats').innerHTML = rows.map(c => `
      <div class="st-hrow" data-tip="${E(`<b>${E(c.label)}</b><span>${S.fmt(c.secs / 60)}, ${c.pct}% of playtime</span>`)}">
        <span class="st-hlab">${E(c.label)}</span>
        <span class="st-htrack"><span class="st-hbar" style="width:${(c.secs / cmax) * 82}%"></span><span class="st-hval">${c.pct}%</span></span>
      </div>`).join('');
    $('catsTable').innerHTML = '<thead><tr><th scope="col">Category</th><th scope="col">Playtime</th><th scope="col">Share</th></tr></thead><tbody>' +
      rows.map(c => `<tr><td>${E(c.label)}</td><td>${S.fmt(c.secs / 60)}</td><td>${c.pct}%</td></tr>`).join('') + '</tbody>';
  }

  function heatmap(s) {
    const months = [];
    let last = -1;
    for (let w = 0; w < 12; w++) {
      const m = D(s.heat[w * 7].date).getUTCMonth();
      months.push(m !== last ? D(s.heat[w * 7].date).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) : '');
      last = m;
    }
    const DOW = ['Mon', '', 'Wed', '', 'Fri', '', ''];
    let cells = '';
    for (let r = 0; r < 7; r++) {
      cells += `<span class="st-dow">${DOW[r]}</span>`;
      for (let w = 0; w < 12; w++) {
        const c = s.heat[w * 7 + r];
        cells += c.future ? '<i class="st-future"></i>'
          : `<i class="st-c${c.bin}" data-tip="${E(`<b>${long(c.date)}</b><span>${c.min ? S.fmt(c.min) : 'No play'}</span>`)}"></i>`;
      }
    }
    const past = s.heat.filter(c => !c.future);
    $('heat').setAttribute('aria-label', `Daily playtime over the last 12 weeks. You played on ${past.filter(c => c.min).length} of ${past.length} days.`);
    $('heat').innerHTML = '<span></span>' + months.map(m => `<span class="st-mon">${m}</span>`).join('') + cells;
  }

  function topGames(s) {
    $('top').innerHTML = '<thead><tr><th scope="col"><span class="sr-only">Rank</span></th><th scope="col">Game</th><th scope="col" class="st-hide-s">Category</th><th scope="col" class="st-hide-s">Last played</th><th scope="col" class="st-num">Playtime</th></tr></thead><tbody>' +
      s.top.map((t, i) => {
        const thumb = gameThumb(t.game);
        return `<tr>
        <td class="st-rank">${i + 1}</td>
        <td><a class="st-game" href="/games/${encodeURIComponent(t.game.url)}.html">${thumb ? `<img src="${E(thumb)}" alt="" width="28" height="28" loading="lazy" onerror="this.remove()">` : ''}<span>${E(t.game.name)}</span></a></td>
        <td class="st-hide-s">${E(S.tagLabel((t.game.tags || [])[0]))}</td>
        <td class="st-hide-s">${t.last}</td>
        <td class="st-num">${S.fmt(t.secs / 60)}</td></tr>`;
      }).join('') +
      (s.otherCount ? `<tr class="st-rest"><td></td><td>${s.otherCount} other game${s.otherCount === 1 ? '' : 's'}</td><td class="st-hide-s"></td><td class="st-hide-s"></td><td class="st-num">${S.fmt(s.otherSecs / 60)}</td></tr>` : '') +
      '</tbody>';
  }

  // One tooltip element that follows the hovered mark.
  function bindTip() {
    const tip = $('stTip');
    document.addEventListener('mouseover', e => {
      const t = e.target.closest('[data-tip]');
      if (!t) { tip.hidden = true; return; }
      tip.innerHTML = t.dataset.tip;
      tip.hidden = false;
      const r = (t.querySelector('.st-bar, .st-hbar') || t).getBoundingClientRect();
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
      if (t.classList.contains('st-hrow')) { x = r.right + 10; y = r.top + r.height / 2 - h / 2; }
      tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px';
      tip.style.top = Math.max(8, y) + 'px';
    });
    document.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
  }

  const CLEAR_ASK = 'Stats are stored in this browser only. <button type="button" class="lb-link-btn" id="stClear">Clear stats</button>';
  function bindClear() {
    document.addEventListener('click', e => {
      const row = $('stClearRow');
      if (e.target.closest('#stClear')) row.innerHTML = 'Clear all playtime on this device? This can\'t be undone. <button type="button" class="lb-link-btn" id="stClearNo">Cancel</button> <button type="button" class="lb-link-btn lb-danger" id="stClearYes">Clear stats</button>';
      else if (e.target.closest('#stClearNo')) row.innerHTML = CLEAR_ASK;
      else if (e.target.closest('#stClearYes')) {
        try { localStorage.removeItem('ubg_pt'); } catch (err) { /* storage blocked */ }
        $('stFull').hidden = true;
        $('stEmpty').hidden = false;
      }
    });
  }

  async function init() {
    const pt = readPt();
    let games = [];
    try { games = (await loadGamesList()).filter(g => g && g.name && g.url); } catch (e) { /* names and categories need it; the rest doesn't */ }
    const s = S.summarize(pt, games);
    if (!s.totalSecs) { $('stFull').hidden = true; $('stEmpty').hidden = false; return; }
    $('stFull').hidden = false;
    $('stEmpty').hidden = true;
    tiles(s);
    columns(s);
    categories(s);
    heatmap(s);
    topGames(s);
  }

  bindTip();
  bindClear();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
