// play-new.js — the game page (/games/{slug}.html, generated from play.html) and play.html?game={slug}.
// Game pages arrive with the game's name, banner, info, recommendations and write-up already in the HTML;
// this file starts the game, keeps the timers and playtime, and wires the controls. On play.html it also
// fills in what a generated page has baked.
// From utils.js: PT_KEY, RATING_KEY, cap, fmtTime, gameThumb, gamePlayUrl. Cards from cards.js (UBGCards).

const params  = new URLSearchParams(location.search);
// Baked /games/ pages set window.gameUrl inline before this script; play.html relies on ?game=
window.gameUrl = params.get('game') || window.gameUrl || null;
window.currentGame = null;

// camo.js owns the disguise and keeps the real title for when it is switched off.
const PLAY_TITLE = document.title || 'Play Game - UBGHyper';
if (window.initCamo) window.initCamo(PLAY_TITLE);

const $id = id => document.getElementById(id);
const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || ''); return v == null ? d : v; } catch (e) { return d; } };
const escHtml = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function setPageTitle(t) {
  if (!localStorage.getItem('ubg_camo')) document.title = t;
}

// ── Timers ────────────────────────────────────────────────────
const tabStart = Date.now();
let activeTime = 0;
let activeSegStart = document.visibilityState === 'visible' ? Date.now() : null;

function getActiveSecs() {
  return activeSegStart !== null
    ? activeTime + Math.floor((Date.now() - activeSegStart) / 1000)
    : activeTime;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (activeSegStart !== null) { activeTime += Math.floor((Date.now() - activeSegStart) / 1000); activeSegStart = null; }
    flushPlaytime();
  } else {
    activeSegStart = Date.now();
  }
});

setInterval(() => {
  const at = $id('plyActiveTime');
  const ot = $id('plyOpenTime');
  if (at) at.textContent = fmtTime(getActiveSecs());
  if (ot) ot.textContent = fmtTime(Math.floor((Date.now() - tabStart) / 1000));
}, 1000);

// ── Playtime tracking ─────────────────────────────────────────
let ptSaved = 0;

function flushPlaytime() {
  if (!window.gameUrl) return;
  const elapsed = getActiveSecs();
  const delta = elapsed - ptSaved;
  if (delta <= 0) return;
  const store = readJSON(PT_KEY, {});
  const today = new Date().toISOString().slice(0, 10);
  if (!store[window.gameUrl]) store[window.gameUrl] = {};
  store[window.gameUrl][today] = (store[window.gameUrl][today] || 0) + delta;
  try { localStorage.setItem(PT_KEY, JSON.stringify(store)); } catch (e) { /* storage full or blocked */ }
  ptSaved = elapsed;
}

setInterval(flushPlaytime, 30000);
window.addEventListener('beforeunload', flushPlaytime);
window.addEventListener('pagehide', flushPlaytime);

// ── "Your playtime" ───────────────────────────────────────────
function fmtPlaytime(s) {
  const m = Math.round(s / 60);
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60), rm = m % 60;
  return rm ? `${h}h ${rm}m` : `${h}h`;
}

function isoOf(d) { return d.toISOString().slice(0, 10); }

function computePtStats(gameData) {
  const today = new Date();
  const total = Object.values(gameData).reduce((a, b) => a + (+b || 0), 0);

  // 14-day series
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const iso = isoOf(d);
    days.push({ d, iso, secs: +gameData[iso] || 0, isToday: i === 0 });
  }

  // Streak: consecutive played days ending today (or yesterday if today untouched)
  let streak = 0;
  for (let i = 0; i < 3650; i++) {
    const iso = isoOf(new Date(Date.now() - i * 86400000));
    if ((+gameData[iso] || 0) > 0) streak++;
    else if (i === 0) continue;        // today empty doesn't break a streak yet
    else break;
  }

  // Best day (all-time)
  let best = { iso: null, secs: 0 };
  for (const [iso, secs] of Object.entries(gameData)) {
    if (+secs > best.secs) best = { iso, secs: +secs };
  }

  // Trend: this 7 days vs previous 7
  const last7  = days.slice(7).reduce((a, x) => a + x.secs, 0);
  const prev7  = days.slice(0, 7).reduce((a, x) => a + x.secs, 0);
  const trend  = prev7 > 0 ? Math.round((last7 - prev7) / prev7 * 100) : (last7 > 0 ? null : 0);

  const activeDays = Object.values(gameData).filter(s => +s > 0).length;
  return { total, days, streak, best, last7, prev7, trend, activeDays, today };
}

let ptTip = null;
function renderPlaytimeViz() {
  if (!window.gameUrl) return;
  flushPlaytime(); // so the today bar includes the current session
  const section = $id('plyChartSection');
  if (!section) return;
  const s = computePtStats(readJSON(PT_KEY, {})[window.gameUrl] || {});
  if (s.total === 0) return;           // the page already says "This is your first session"

  // Three numbers at most: total, then a streak or the best day, then the week-on-week trend.
  const chips = [`<span><b>${fmtPlaytime(s.total)}</b> total</span>`];
  if (s.streak > 1) {
    chips.push(`<span><b>${s.streak} days</b> in a row</span>`);
  } else if (s.best.secs > 0 && s.activeDays > 1) {
    const bd = new Date(s.best.iso + 'T12:00:00');
    chips.push(`<span>Best day <b>${escHtml(bd.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</b>, ${fmtPlaytime(s.best.secs)}</span>`);
  }
  if (s.trend !== null && s.trend !== 0 && s.prev7 > 0) {
    chips.push(`<span><b>${s.trend > 0 ? '+' : '−'}${Math.abs(s.trend)}%</b> vs last week</span>`);
  }

  const max = Math.max(...s.days.map(x => x.secs), 60);
  const long = d => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const short = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const cols = s.days.map(x => {
    const pct = x.secs > 0 ? Math.max(2, Math.round(x.secs / max * 100)) : 0;
    const tip = `<b>${escHtml(long(x.d))}</b><span>${x.secs > 0 ? fmtPlaytime(x.secs) : 'No play'}</span>`;
    return `<div class="lb-pt-col" data-tip="${escHtml(tip)}"><i style="height:${pct}%"></i></div>`;
  }).join('');
  const rows = s.days.slice().reverse().map(x => `<tr><td>${escHtml(long(x.d))}</td><td>${x.secs > 0 ? fmtPlaytime(x.secs) : '–'}</td></tr>`).join('');
  const range = `${short(s.days[0].d)} – ${short(s.days[13].d)}`;

  section.classList.add('has-pt');
  section.innerHTML = `
    <div class="lb-pt-head"><h2 id="ptH">Your playtime</h2><span class="lb-sample-tag">${escHtml(range)}</span></div>
    <p class="lb-pt-chips">${chips.join('')}</p>
    <div class="lb-pt-cols" role="img" aria-label="Time played each day, ${escHtml(range)}">${cols}</div>
    <div class="lb-pt-axis"><span>${escHtml(short(s.days[0].d))}</span><span>Today</span></div>
    <details class="st-table"><summary>Show as table</summary><table><thead><tr><th>Day</th><th>Played</th></tr></thead><tbody>${rows}</tbody></table></details>`;

  if (section.dataset.tipBound) return;
  section.dataset.tipBound = '1';
  // One tooltip element, as on the Stats page.
  ptTip = document.createElement('div');
  ptTip.className = 'lb-tip';
  ptTip.setAttribute('role', 'tooltip');
  ptTip.hidden = true;
  document.body.appendChild(ptTip);
  section.addEventListener('mouseover', e => {
    const c = e.target.closest('[data-tip]');
    if (!c) return;
    ptTip.innerHTML = c.dataset.tip;
    ptTip.hidden = false;
    const bar = c.querySelector('i');
    const r = (bar && bar.offsetHeight ? bar : c).getBoundingClientRect();
    ptTip.style.left = Math.max(8, Math.min(innerWidth - ptTip.offsetWidth - 8, r.left + r.width / 2 - ptTip.offsetWidth / 2)) + 'px';
    ptTip.style.top = Math.max(8, (bar && bar.offsetHeight ? r.top : c.getBoundingClientRect().bottom - 10) - ptTip.offsetHeight - 8) + 'px';
  });
  section.addEventListener('mouseleave', () => { ptTip.hidden = true; });
  addEventListener('scroll', () => { if (ptTip) ptTip.hidden = true; }, { passive: true });
}

// Keep the today bar live while playing
setInterval(() => {
  if (document.hidden) return;
  if (document.querySelector('#plyChartSection .lb-pt-cols')) renderPlaytimeViz();
}, 60000);

// ── Star ratings ──────────────────────────────────────────────
// Shared aggregate over the Firestore REST API, no SDK. The document shape is
// fixed by ratings.js and gen-ratings.js: ratings/{slug} with integer sum and
// count, updated by field-increment transforms.
const RATE_FS = 'https://firestore.googleapis.com/v1/projects';
let _rateCfg = null;

function rateTestMode() {
  // Never write to the live property from an automated or opted-out session.
  try { return localStorage.ubg_test === '1' || sessionStorage.ubg_test === '1' || navigator.webdriver; }
  catch (e) { return false; }
}

function rateCfg() {
  if (_rateCfg) return _rateCfg;
  _rateCfg = fetch('/assets/firebase-config.json')
    .then(r => r.json())
    .then(c => (c && c.projectId && c.projectId.indexOf('YOUR_') !== 0) ? c : null)
    .catch(() => null);
  return _rateCfg;
}
const rateNum = v => !v ? 0 : parseFloat(v.integerValue != null ? v.integerValue : v.doubleValue || 0) || 0;

function rateRead(cfg, slug) {
  return fetch(`${RATE_FS}/${cfg.projectId}/databases/(default)/documents/ratings/${encodeURIComponent(slug)}?key=${cfg.apiKey}`)
    .then(r => r.ok ? r.json() : null)
    .then(d => (d && d.fields) ? { sum: rateNum(d.fields.sum), count: rateNum(d.fields.count) } : { sum: 0, count: 0 })
    .catch(() => null);
}

// Always count +1 with sum +1..+5, because firestore.rules requires exactly that
// shape: `count == resource.data.count + 1`. Vote changes are therefore refused
// client-side instead, without a second write.
function rateWrite(cfg, slug, stars) {
  return fetch(`${RATE_FS}/${cfg.projectId}/databases/(default)/documents:commit?key=${cfg.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ transform: {
      document: `projects/${cfg.projectId}/databases/(default)/documents/ratings/${slug}`,
      fieldTransforms: [
        { fieldPath: 'sum',   increment: { integerValue: String(stars) } },
        { fieldPath: 'count', increment: { integerValue: '1' } },
      ] } }] }),
  }).then(r => r.ok).catch(() => false);
}

function bindStars(slug) {
  const btns = [...document.querySelectorAll('.lb-stars button[data-star]')];
  const agg  = $id('plyRateAgg');
  if (!btns.length) return;
  // Only the chosen star is "pressed"; CSS fills the lower ones (they follow it in the DOM, 5 to 1).
  const paint = n => btns.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.star === n)));
  const mine  = () => readJSON(RATING_KEY, {})[slug] || 0;
  const show  = t => { if (agg) agg.textContent = t; };
  const showAgg = r => {
    if (!r) return;
    if (r.count > 0) show(`${(r.sum / r.count).toFixed(1)} out of 5, from ${r.count} ${r.count === 1 ? 'player' : 'players'}`);
    else show('No ratings yet. Yours would be the first.');
  };

  if (mine()) { paint(mine()); show(`You rated this ${mine()} out of 5`); }
  if (!rateTestMode()) rateCfg().then(cfg => {
    if (!cfg) return;
    rateRead(cfg, slug).then(r => {
      if (!r) return;
      // A returning voter should see their own vote reflected, not just the crowd.
      if (mine() && r.count > 0)
        show(`You rated this ${mine()} out of 5. Average ${(r.sum / r.count).toFixed(1)} from ${r.count} ${r.count === 1 ? 'player' : 'players'}`);
      else if (!mine()) showAgg(r);
    });
  });

  btns.forEach(btn => btn.addEventListener('click', () => {
    const n = +btn.dataset.star, prev = mine();
    // One vote per browser. The rules allow only count+1 per write, so there is
    // no honest way to revise a vote without inflating the total.
    if (prev) { paint(prev); show(`You rated this ${prev} out of 5`); return; }

    const store = readJSON(RATING_KEY, {});
    store[slug] = n;
    try { localStorage.setItem(RATING_KEY, JSON.stringify(store)); } catch (e) { /* storage blocked */ }
    paint(n);
    show(`Thanks, ${n} out of 5 recorded`);
    if (typeof window.ubgTrack === 'function') window.ubgTrack('rate_game', { slug, stars: n });
    if (rateTestMode()) return;
    rateCfg().then(cfg => {
      if (!cfg) return;
      rateWrite(cfg, slug, n).then(ok => {
        if (ok) rateRead(cfg, slug).then(showAgg);
        else show('Saved on this device. We could not reach the ratings server.');
      });
    });
  }));
}

// ── Game info (play.html fills what a generated page has baked) ─
function fillInfo(g) {
  const tag = (g.tags || [])[0] || '';
  const setText = (id, t) => { const e = $id(id); if (e && !e.textContent.trim()) e.textContent = t; };
  const title = $id('plyGameTitle');
  if (title && !title.textContent.trim()) title.innerHTML = `${escHtml(g.name)} <span class="lb-gname-suffix">Unblocked</span>`;
  setText('plyCrumbGame', g.name);
  setText('plyCtrlTitle', g.name);
  setText('plyLoadName', g.name);
  if (tag) {
    setText('plyCtrlTag', cap(tag));
    const crumb = $id('plyCrumbTag');
    if (crumb && crumb.hidden) {
      crumb.href = `/games/cat-${encodeURIComponent(tag)}.html`;
      crumb.textContent = cap(tag);
      crumb.hidden = false;
      $id('plyCrumbSep').hidden = false;
    }
  }
  const thumb = gameThumb(g);
  for (const id of ['plyCtrlImg', 'plyLoadImg']) {
    const img = $id(id);
    if (img && !img.getAttribute('src') && thumb) { img.src = thumb; img.hidden = false; }
  }
  const bg = $id('plyLoadBg');
  if (bg && !bg.style.getPropertyValue('--thumb') && thumb) bg.style.setProperty('--thumb', `url("${thumb}")`);
  const by = $id('plyBy');
  if (by && by.hidden && g.credits) { by.textContent = g.credits; by.hidden = false; }
  setText('plyDesc', g.gamedesc || '');
  const tags = $id('plyTags');
  if (tags && !tags.children.length) {
    tags.innerHTML = (g.tags || []).map(t => `<a href="/games/cat-${encodeURIComponent(t)}.html">${escHtml(cap(t))}</a>`).join('');
  }
  // play.html has no write-up: its "Tips & FAQ" goes to the game's own page.
  const tips = $id('plyInfoLink');
  if (tips && tips.hidden) {
    tips.href = `/games/${encodeURIComponent(g.url)}.html`;
    tips.textContent = 'More info & tips';
    tips.hidden = false;
  }
  const fav = $id('plyFavBtn');
  if (fav && !fav.dataset.fav) {
    fav.dataset.fav = g.url;
    if (window.UBGShell) window.UBGShell.syncHearts($id('plyCtrlBar'));
  }
  if (g.status === 'buggy') {
    const banner = $id('plyBuggyBanner');
    if (banner) banner.hidden = false;
    const note = $id('plyBuggyText');
    if (note && g.statusnote) note.textContent = g.statusnote;
  }
}

// ── Recommendations (baked on game pages; drawn here on play.html) ─
function renderRecs(allGames, g) {
  const card = $id('plyRecCard');
  const list = $id('plyRecList');
  if (!card || !list || list.children.length || !window.UBGCards) return;
  const mine = new Set(g.tags || []);
  const recs = allGames
    .filter(r => r.url !== g.url && r.status !== 'broken')
    .map(r => ({ r, score: (r.tags || []).reduce((s, t) => s + (mine.has(t) ? 1 : 0), 0) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.r.name.localeCompare(b.r.name))
    .slice(0, 4).map(x => x.r);
  if (!recs.length) return;
  list.innerHTML = recs.map(r => window.UBGCards.rowHtml(r, { thumb: gameThumb(r), meta: window.UBGCards.tagLabel((r.tags || [])[0]) })).join('');
  card.hidden = false;
}

// ── Loading overlay ───────────────────────────────────────────
function dismissLoading() {
  const overlay = $id('plyLoading');
  if (!overlay || overlay.classList.contains('is-done')) return;
  overlay.classList.add('is-done');
  setTimeout(() => { overlay.remove(); $id('plyIframe')?.focus(); }, 450);
}

// ── Init ──────────────────────────────────────────────────────
async function initPlay() {
  if (!window.gameUrl) { location.href = '/'; return; }

  let allGames;
  try {
    allGames = await loadGamesList();
    window.currentGame = allGames.find(g => g.url === window.gameUrl);
  } catch (e) {
    console.error(e);
    dismissLoading();
    return;
  }

  if (!window.currentGame) {
    dismissLoading();
    const desc = $id('plyDesc');
    if (desc) desc.innerHTML = 'Game not found. <a class="lb-inline" href="/">Browse games</a>';
    return;
  }

  const g = window.currentGame;
  setPageTitle(`${g.name} Unblocked - UBGHyper`);
  fillInfo(g);

  // Add to recent
  const rec = readJSON('ubg_recent', []);
  try { localStorage.setItem('ubg_recent', JSON.stringify([g.url, ...(Array.isArray(rec) ? rec : []).filter(x => x !== g.url)].slice(0, 50))); } catch (e) { /* storage blocked */ }

  // Load iframe
  const iframe = $id('plyIframe');
  let loadPending = false;

  // Funnel: game_start → iframe_loaded / game_load_timeout. iframe `load` is a
  // DIAGNOSTIC only — it fires when the outer frame document loads, which proves
  // nothing about whether the game itself is playable.
  const loadStart = Date.now();
  let loadReported = false;
  window.ubgAnalytics?.startGame(window.gameUrl, {
    surface: window.ubgAnalytics.pageType,
    iframe,
    readinessClass: 'unclassified'
  });

  iframe.addEventListener('load', () => {
    if (!loadReported) {
      loadReported = true;
      window.ubgAnalytics?.iframeLoaded(window.gameUrl, Date.now() - loadStart);
    }
    if (!loadPending) return;
    loadPending = false;
    dismissLoading();
  });
  const hintTimer = setTimeout(() => { const h = $id('plyLoadHint'); if (h) h.hidden = false; }, 10000);
  setTimeout(() => {
    clearTimeout(hintTimer);
    if (!loadReported) {
      loadReported = true;
      window.ubgAnalytics?.loadTimeout(window.gameUrl, Date.now() - loadStart);
    }
    dismissLoading();
  }, 30000);
  loadPending = true;
  // Games with an `embed` field load from the partner's host; everything else from the shards.
  iframe.src = gamePlayUrl(g);

  bindStars(g.url);
  renderPlaytimeViz();
  renderRecs(allGames, g);

  // SEO
  const canonTag = $id('canonicalTag');
  if (canonTag) canonTag.href = `https://ubghyper.github.io/games/${encodeURIComponent(g.url)}.html`;
}

// ── Controls ──────────────────────────────────────────────────
function startControls() {
  initPlay();
  const iframe  = $id('plyIframe');
  const ctrlBar = $id('plyCtrlBar');
  if (!iframe || !ctrlBar) return;

  // Fullscreen. iPhone Safari has no element fullscreen at all, so the button is hidden there: focus mode
  // gives the same result.
  const fsBtn = $id('plyFullscreen');
  const canFs = !!(iframe.requestFullscreen || iframe.webkitRequestFullscreen);
  if (fsBtn && !canFs) fsBtn.hidden = true;
  if (fsBtn && canFs) {
    fsBtn.addEventListener('click', () => {
      (iframe.requestFullscreen || iframe.webkitRequestFullscreen).call(iframe);
    });
    const updateFs = () => {
      const inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      fsBtn.querySelector('span').textContent = inFs ? 'Exit' : 'Fullscreen';
      fsBtn.title = inFs ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
    };
    document.addEventListener('fullscreenchange', updateFs);
    document.addEventListener('webkitfullscreenchange', updateFs);
  }

  // Restart
  $id('plyRestart')?.addEventListener('click', () => {
    flushPlaytime();
    activeTime = 0; activeSegStart = document.visibilityState === 'visible' ? Date.now() : null; ptSaved = 0;
    iframe.src = iframe.src;
  });

  // Focus mode: the menu goes, the player takes the room, the bar fades after 3 s without movement.
  const focusBtn = $id('plyFocusBtn');
  let idle = null;
  const wake = () => {
    ctrlBar.classList.remove('is-idle');
    clearTimeout(idle);
    if (document.documentElement.classList.contains('lb-focus')) idle = setTimeout(() => ctrlBar.classList.add('is-idle'), 3000);
  };
  const applyFocus = on => {
    document.documentElement.classList.toggle('lb-focus', on);
    try { localStorage.setItem('ubg_focus', on ? '1' : '0'); } catch (e) { /* storage blocked */ }
    if (focusBtn) {
      focusBtn.setAttribute('aria-pressed', String(on));
      focusBtn.title = on ? 'Leave focus mode: bring the menu back' : 'Focus mode: hide the menu and let the game fill the space';
      focusBtn.querySelector('use')?.setAttribute('href', `#i-${on ? 'narrow' : 'wide'}`);
    }
    wake();
  };
  focusBtn?.addEventListener('click', () => applyFocus(!document.documentElement.classList.contains('lb-focus')));
  if (document.documentElement.classList.contains('lb-focus')) applyFocus(true);
  const stage = ctrlBar.parentNode;
  ['mousemove', 'touchstart', 'focusin'].forEach(ev => stage.addEventListener(ev, wake, { passive: true }));

  // Share
  const shareBtn = $id('plyShareBtn');
  shareBtn?.addEventListener('click', () => {
    const url   = location.href;
    const title = window.currentGame ? `Play ${window.currentGame.name} unblocked on UBGHyper` : 'UBGHyper';
    const shareMethod = navigator.share ? 'web_share' : 'clipboard';
    window.ubgTrack?.('share_attempt', { game_id: window.gameUrl, method: shareMethod });
    if (navigator.share) {
      navigator.share({ title, url })
        .then(() => window.ubgTrack?.('share_success', { game_id: window.gameUrl, method: shareMethod }))
        .catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        window.ubgTrack?.('share_success', { game_id: window.gameUrl, method: shareMethod });
        shareBtn.querySelector('use')?.setAttribute('href', '#i-check');
        shareBtn.setAttribute('aria-label', 'Link copied');
        setTimeout(() => {
          shareBtn.querySelector('use')?.setAttribute('href', '#i-share');
          shareBtn.setAttribute('aria-label', 'Copy link to this game');
        }, 2000);
      }).catch(() => {});
    }
  });

  // Pop-out
  $id('plyPopout')?.addEventListener('click', () => {
    if (!window.currentGame) return;
    window.open(gamePlayUrl(window.currentGame), '_blank', 'noopener');
  });

  // Known-problem banner
  $id('plyBuggyDismiss')?.addEventListener('click', () => { $id('plyBuggyBanner').hidden = true; });

  // "Tips & FAQ": scroll down to the write-up smoothly instead of jumping the player out of view.
  const tips = $id('plyInfoLink');
  const seo = $id('plySeo');
  if (tips && seo && tips.getAttribute('href') === '#plySeo') {
    tips.addEventListener('click', e => { e.preventDefault(); seo.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  // Shortcut popover
  const help = $id('plyShortcutPop');
  const helpBtn = $id('plyShortcutBtn');
  const openHelp = v => { if (!help) return; help.hidden = !v; helpBtn?.setAttribute('aria-expanded', String(v)); };
  helpBtn?.addEventListener('click', e => { e.stopPropagation(); openHelp(help.hidden); });
  document.addEventListener('click', e => { if (help && !help.hidden && !e.target.closest('.lb-help')) openHelp(false); });

  // Keyboard shortcuts: F fullscreen, R restart (` is the disguise menu, in camo.js)
  document.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') $id('plyFullscreen')?.click();
    if (e.key === 'r' || e.key === 'R') $id('plyRestart')?.click();
    if (e.key === 'Escape' && help && !help.hidden) { openHelp(false); helpBtn?.focus(); }
    if (window.gameUrl && [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startControls);
else startControls();
