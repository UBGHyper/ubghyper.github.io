// search-core.js — game search shared by the top bar, the homepage grid and the 404 page (window.UBGSearch),
// and loaded by Node for its tests. No DOM here.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UBGSearch = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const curr = [i];
      for (let j = 1; j <= b.length; j++) {
        curr.push(Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      }
      prev = curr;
    }
    return prev[b.length];
  }

  // 0: the name starts with the query, 1: a word in it does, 2: the name contains it, 3: a tag starts with it.
  function rank(g, q) {
    const n = norm(g.name);
    if (n.startsWith(q)) return 0;
    if (n.split(/[\s\-:.]+/).some(w => w.startsWith(q))) return 1;
    if (n.includes(q)) return 2;
    if ((g.tags || []).some(t => String(t).toLowerCase().startsWith(q))) return 3;
    return -1;
  }

  /** Up to n games for what has been typed, best first; ties by name. */
  function suggest(q, games, n = 6) {
    q = norm(q);
    if (!q) return [];
    return games
      .map(g => [rank(g, q), g])
      .filter(([r]) => r >= 0)
      .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name))
      .slice(0, n)
      .map(([, g]) => g);
  }

  /** The game whose name is closest to a query that matched nothing, or null if none is close enough. */
  function didYouMean(q, games) {
    q = norm(q);
    if (!q) return null;
    const reach = Math.max(2, Math.floor(q.length / 3));
    let best = null;
    let bestD = Infinity;
    for (const g of games) {
      const d = levenshtein(q, norm(g.name));
      if (d < bestD || (d === bestD && best && g.name.localeCompare(best.name) < 0)) { best = g; bestD = d; }
    }
    return bestD <= reach ? best : null;
  }

  // The 404 page's guess at a dead or renamed game URL (the May 2026 slug change 404'd ~200 indexed game URLs).
  // Same rule the live 404 page used: share of the typed words found in a game's name or slug, filler words dropped.
  const slugNorm = s => {
    let t = String(s || '');
    try { t = decodeURIComponent(t); } catch (e) { /* a malformed escape: use the raw text */ }
    return t.toLowerCase()
      .replace(/\.html?$/, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b(unblocked|game|games|play|online|free|the|new)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  };
  const slugTokens = s => slugNorm(s).split(' ').filter(t => t.length > 1 || /[0-9]/.test(t)); // keep digits for sequels

  /** { game, score, cleaned } for the last part of a URL path; score is 0..1 and the caller decides how sure is sure. */
  function guessFromPath(path, games) {
    const seg = String(path || '').split('/').filter(Boolean).pop() || '';
    const attempt = slugTokens(seg);
    const cleaned = slugNorm(seg);
    if (!attempt.length) return { game: null, score: 0, cleaned };
    let best = null;
    let bestScore = 0;
    let bestSize = Infinity;
    for (const g of games) {
      const gt = new Set([...slugTokens(g.url), ...slugTokens(g.name)]);
      if (!gt.size) continue;
      let shared = 0;
      for (const t of attempt) if (gt.has(t)) shared++;
      const score = shared / attempt.length;
      // higher score wins; on a tie the most exact match (fewest extra words)
      if (score > bestScore || (score === bestScore && gt.size < bestSize)) { bestScore = score; bestSize = gt.size; best = g; }
    }
    return { game: bestScore > 0 ? best : null, score: bestScore, cleaned };
  }

  return { norm, levenshtein, suggest, didYouMean, guessFromPath };
});
