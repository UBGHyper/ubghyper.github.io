// stats-core.js — the Stats page's numbers from playtime in ubg_pt ({ slug: { 'YYYY-MM-DD' (UTC): seconds } }).
// window.UBGStats in the browser; loaded by Node for its tests. No DOM here.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UBGStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 864e5;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const keyOf = t => new Date(t).toISOString().slice(0, 10);
  const timeOf = k => Date.parse(k + 'T00:00:00Z');
  const tagLabel = t => (!t ? 'Other' : t === 'rpg' ? 'RPG' : t.charAt(0).toUpperCase() + t.slice(1));

  function fmt(min) {
    min = Math.round(min);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }

  // Minutes in a day -> heatmap shade 0..5 (the legend runs "No play" to "60+ min").
  const heatBin = m => (!m ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 45 ? 3 : m < 60 ? 4 : 5);

  function lastPlayedLabel(dateKey, now = new Date()) {
    const d = Math.round((timeOf(keyOf(now)) - timeOf(dateKey)) / DAY);
    if (d <= 0) return 'Today';
    if (d === 1) return 'Yesterday';
    if (d < 7) return d + ' days ago';
    return new Date(timeOf(dateKey)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  // ubg_pt is browser data anyone can plant (an imported save file, any game on this origin): keep only
  // date keys with a positive number of seconds.
  function clean(pt) {
    const out = {};
    if (!pt || typeof pt !== 'object') return out;
    for (const [slug, days] of Object.entries(pt)) {
      if (!days || typeof days !== 'object') continue;
      for (const [k, v] of Object.entries(days)) {
        if (!DATE_RE.test(k) || typeof v !== 'number' || !isFinite(v) || v <= 0) continue;
        (out[slug] = out[slug] || {})[k] = v;
      }
    }
    return out;
  }

  /** Everything the Stats page draws. Games not on the site are counted in totals but never named. */
  function summarize(ptRaw, games, now = new Date(), topN = 8) {
    const pt = clean(ptRaw);
    const byUrl = {};
    for (const g of games || []) if (g && g.url) byUrl[g.url] = g;
    const todayKey = keyOf(now);
    const today = timeOf(todayKey);

    const daily = {};
    const perGame = [];
    let totalSecs = 0;
    for (const [slug, days] of Object.entries(pt)) {
      let secs = 0;
      let last = '';
      for (const [k, v] of Object.entries(days)) {
        daily[k] = (daily[k] || 0) + v;
        secs += v;
        if (k > last) last = k;
      }
      totalSecs += secs;
      perGame.push({ slug, secs, last, game: byUrl[slug] || null });
    }
    perGame.sort((a, b) => b.secs - a.secs);

    // A streak that hasn't been played yet today still counts up to yesterday.
    let streak = 0;
    for (let i = daily[todayKey] ? 0 : 1; i < 3650 && daily[keyOf(today - i * DAY)]; i++) streak++;
    const startOff = daily[todayKey] ? 0 : 1;
    const streakSince = streak ? keyOf(today - (startOff + streak - 1) * DAY) : null;

    const last14 = [];
    for (let i = 13; i >= 0; i--) {
      const k = keyOf(today - i * DAY);
      last14.push({ date: k, min: Math.round((daily[k] || 0) / 60) });
    }

    const listed = perGame.filter(p => p.game);
    const top = listed.slice(0, topN).map(p => ({ game: p.game, secs: p.secs, last: lastPlayedLabel(p.last, now) }));
    const shown = new Set(top.map(t => t.game.url));
    const rest = perGame.filter(p => !p.game || !shown.has(p.slug)); // unlisted, or past the top N
    const otherSecs = rest.reduce((a, p) => a + p.secs, 0);

    const catSecs = {};
    for (const p of perGame) {
      const label = p.game ? tagLabel((p.game.tags || [])[0]) : 'Other';
      catSecs[label] = (catSecs[label] || 0) + p.secs;
    }
    let cats = Object.entries(catSecs).filter(([l]) => l !== 'Other').sort((a, b) => b[1] - a[1]);
    let other = catSecs.Other || 0;
    if (cats.length > 5) { other += cats.slice(5).reduce((a, c) => a + c[1], 0); cats = cats.slice(0, 5); }
    if (other) cats.push(['Other', other]);
    cats = cats.map(([label, secs]) => ({ label, secs, pct: totalSecs ? Math.round((secs / totalSecs) * 100) : 0 }));
    const drift = 100 - cats.reduce((a, c) => a + c.pct, 0);
    if (cats.length && totalSecs && drift) cats[0].pct += drift;

    // 12 weeks, Monday first: columns are weeks, rows are weekdays.
    const dow = (new Date(today).getUTCDay() + 6) % 7;
    const first = today - (dow + 77) * DAY;
    const heat = [];
    for (let i = 0; i < 84; i++) {
      const t = first + i * DAY;
      const k = keyOf(t);
      const min = Math.round((daily[k] || 0) / 60);
      heat.push({ date: k, min, bin: heatBin(min), future: t > today });
    }

    return {
      totalSecs, gamesPlayed: perGame.length, streak, streakSince, last14, top,
      otherSecs, otherCount: rest.length, cats, heat,
    };
  }

  return { summarize, fmt, heatBin, lastPlayedLabel, tagLabel };
});
