// saves-core.js — the Saves page's rules, shared with its tests (window.UBGSaves in the browser). No DOM here.
// The backup format is v1: a flat JSON object of localStorage key -> string, game saves only.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UBGSaves = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A backup only ever holds game saves: Export leaves out the site's own keys. Import used to write every key
  // in the file, so a "save file" passed around on Discord could plant site data, e.g. a ubg_pt entry whose name
  // the Stats page then rendered as HTML (fixed 2026-10-24), or turn site settings on and off. Site keys in a
  // file are skipped, never written.
  const SYSTEM_KEYS = new Set([
    'theme', 'ubg_fav', 'favorites', 'ubg_pt', 'ubg_recent', 'ubg_camo', 'ubg_filter', 'ubg_stats', 'ubg_focus', 'ubg_ratings', 'ubg_gamesData',
  ]);
  const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
  const isSiteKey = k => SYSTEM_KEYS.has(k) || /^ubg[_-]/i.test(k) || k === 'theme' || k === 'favorites';

  function exportData(store) {
    const out = {};
    for (const [k, v] of Object.entries(store)) if (!isSiteKey(k) && typeof v === 'string') out[k] = v;
    return out;
  }
  const backupName = (d = new Date()) => `ubghyper-saves-${d.toISOString().slice(0, 10)}.json`;

  /** { entries: [[key, value]], skipped, overwrites } for a parsed backup file, or null if it isn't one. */
  function planImport(data, existing) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const entries = Object.entries(data).filter(([k, v]) => typeof v === 'string' && k && !isSiteKey(k));
    return {
      entries,
      skipped: Object.keys(data).length - entries.length,
      overwrites: entries.filter(([k]) => Object.prototype.hasOwnProperty.call(existing || {}, k)).length,
    };
  }

  // ── Cookie Clicker ─────────────────────────────────────────
  // 2.x stores escape(utf8_to_b64(save) + '!END!'). Older saves end in ';!END!;' around plain Base64.
  const LEGACY_END = ';!END!;';
  function ccDecode(value) {
    const v = String(value || '');
    if (v.includes(LEGACY_END)) {
      try {
        const b = atob(v.split(LEGACY_END)[0].trim());
        try { return unescape(b); } catch (e) { return b; }
      } catch (e) { return null; }
    }
    let u;
    try { u = unescape(v).trim(); } catch (e) { return null; }
    if (!/!END!$/.test(u)) return null;
    const raw = u.slice(0, -5);
    try { return decodeURIComponent(escape(atob(raw))); } catch (e) {
      try { return atob(raw); } catch (e2) { return null; }
    }
  }
  /** Encodes an edited save the way `original` was stored, so the game reads it back. */
  function ccEncode(text, original) {
    try {
      if (String(original || '').includes(LEGACY_END)) return btoa(escape(text)) + LEGACY_END;
      return escape(btoa(unescape(encodeURIComponent(text))) + '!END!');
    } catch (e) { return null; }
  }
  // Fields: version | (spare) | run: start;legacy start;last opened;bakery name;seed;appearance | prefs |
  //         misc: cookies in bank;cookies baked all time;… | buildings | …
  function parseCookieClicker(decoded) {
    if (!decoded) return null;
    const parts = String(decoded).split('|');
    if (parts.length < 5 || !/^[\d.]+$/.test(parts[0])) return null;
    const run = parts[2].split(';');
    const misc = parts[4].split(';');
    if (run.length < 4 || misc.length < 2 || !/^[\d.e+-]+$/i.test(misc[0]) || !/^[\d.e+-]+$/i.test(misc[1])) return null;
    return { version: parts[0], name: run[3], cookies: misc[0], cookiesBaked: misc[1], parts };
  }
  function ccRebuild(info, name, cookies, cookiesBaked) {
    const parts = info.parts.slice();
    const run = parts[2].split(';');
    const misc = parts[4].split(';');
    run[3] = String(name).replace(/[;|]/g, '');          // the save's own separators
    misc[0] = String(cookies);
    misc[1] = String(cookiesBaked);
    parts[2] = run.join(';');
    parts[4] = misc.join(';');
    return parts.join('|');
  }

  // ── Formats ────────────────────────────────────────────────
  function detectFmt(value) {
    if (!value) return 'empty';
    if (value.includes(LEGACY_END)) return 'encoded';
    try { if (/!END!$/.test(unescape(value).trim())) return 'encoded'; } catch (e) { /* not escaped text */ }
    const v = value.trim();
    if (v !== '' && !isNaN(v)) return 'number';   // before JSON, which would also accept it
    try { JSON.parse(v); return 'json'; } catch (e) { /* not JSON */ }
    if (/^[0-9a-f]{32}$|^[0-9a-f]{40}$|^[0-9a-f]{64}$/i.test(v)) return 'hash';
    if (/%[0-9A-Fa-f]{2}/.test(v)) {
      try { if (decodeURIComponent(v) !== v) return 'urlenc'; } catch (e) { /* malformed */ }
    }
    if (v.length >= 20 && v.length % 4 === 0 && /^[A-Za-z0-9+/]+=*$/.test(v)) return 'b64';
    return 'raw';
  }
  const FMT_LABEL = {
    encoded: 'Cookie Clicker save', json: 'JSON', number: 'Number', b64: 'Base64', hash: 'ID or checksum',
    urlenc: 'URL-encoded', raw: 'Text', empty: 'Empty',
  };

  function isPrintable(str) {
    const n = Math.min(str.length, 512);
    let p = 0;
    for (let i = 0; i < n; i++) {
      const c = str.charCodeAt(i);
      if ((c >= 32 && c < 127) || c === 9 || c === 10 || c === 13) p++;
    }
    return n === 0 || p / n > 0.85;
  }
  function hexDump(str) {
    const MAX = 384, len = Math.min(str.length, MAX);
    const lines = [];
    for (let i = 0; i < len; i += 16) {
      const bytes = [];
      for (let j = i; j < Math.min(i + 16, len); j++) bytes.push(str.charCodeAt(j));
      const hex = bytes.map(b => b.toString(16).padStart(2, '0')).join(' ');
      const ascii = bytes.map(b => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
      lines.push(`${i.toString(16).padStart(6, '0')}  ${hex.padEnd(47)}  ${ascii}`);
    }
    if (str.length > MAX) lines.push(`\n… ${str.length - MAX} more bytes`);
    return lines.join('\n');
  }
  function fmtSize(str) {
    const b = new Blob([str || '']).size;
    return b < 1024 ? b + ' B' : (b / 1024).toFixed(1) + ' KB';
  }

  // Keys that share a prefix ("RetroBowl.0.a", "RetroBowl.0.b") form a group; '' holds the rest.
  function groupKeys(keys) {
    const PREFIX_RE = /^([A-Za-z][A-Za-z0-9]{2,})[._\-/]/;
    const raw = new Map();
    for (const key of keys) {
      const m = key.match(PREFIX_RE);
      const g = m ? m[1].toLowerCase() : '';
      if (!raw.has(g)) raw.set(g, []);
      raw.get(g).push(key);
    }
    const result = new Map([['', []]]);
    for (const [g, ks] of raw) {
      if (g && ks.length >= 2) result.set(g, ks);
      else result.get('').push(...ks);
    }
    if (!result.get('').length) result.delete('');
    return result;
  }

  return {
    SYSTEM_KEYS, MAX_IMPORT_BYTES, isSiteKey, exportData, backupName, planImport,
    ccDecode, ccEncode, parseCookieClicker, ccRebuild, detectFmt, FMT_LABEL, isPrintable, hexDump, fmtSize, groupKeys,
  };
});
