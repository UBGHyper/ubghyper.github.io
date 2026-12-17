'use strict';
// What a search engine reads from one page: the head fields, every h1, the JSON-LD, how many words of
// content the page carries and which game pages it links to. qa-seo-parity.js compares this before and
// after the Library redesign, so the rebuild cannot quietly lose search copy.
//
// Site chrome is left out of the word count and the links, so the old top nav and the new sidebar don't
// count either way: anything marked [data-shell], .lb-side or .lb-top, and nav/header/footer elements
// that sit outside <main> (a header or breadcrumb nav inside <main> is page content). Script and style
// text never counts; <noscript> does, because it is a crawl path.

const ORIGIN = 'https://ubghyper.github.io';
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    const v = ENTITIES[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

const squash = s => s.replace(/\s+/g, ' ').trim();
const textOf = html => squash(decode(html.replace(/<[^>]*>/g, ' ')));
// An h1 as a raw-HTML reader sees it: inline tags join their text, only <br> breaks it. (textOf's spaces are right for
// word counts, but hid h1s whose two spans had lost the space between them.)
const h1TextOf = html => squash(decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')));

function attrs(tag) {
  const o = {};
  const inner = tag.replace(/^<\/?[a-zA-Z][a-zA-Z0-9-]*/, '').replace(/\/?>$/, '');
  inner.replace(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, (m, k, a, b, c) => {
    o[k.toLowerCase()] = decode(a ?? b ?? c ?? '');
    return m;
  });
  return o;
}

function normalise(v) {
  if (typeof v === 'string') return squash(v);
  if (Array.isArray(v)) return v.map(normalise);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = normalise(v[k]);
    return o;
  }
  return v;
}

// Index just past the tag that closes the element opened before `from`, counting nested same-name tags.
function findClose(html, name, from) {
  const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
  re.lastIndex = from;
  let depth = 1;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) depth--;
    else if (!m[0].endsWith('/>')) depth++;
    if (depth === 0) return re.lastIndex;
  }
  return html.length;
}

function isChrome(name, tag, inMain) {
  const a = attrs(tag);
  if ('data-shell' in a) return true;
  const cls = (a.class || '').split(/\s+/);
  if (cls.includes('lb-side') || cls.includes('lb-top')) return true;
  return !inMain && (name === 'nav' || name === 'header' || name === 'footer');
}

function stripChrome(html) {
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*>/g;
  let out = '';
  let from = 0;
  let mainDepth = 0;
  let m;
  while ((m = re.exec(html))) {
    const name = m[2].toLowerCase();
    if (name === 'main') { mainDepth += m[1] ? -1 : 1; continue; }
    if (m[1] || !isChrome(name, m[0], mainDepth > 0)) continue;
    const end = findClose(html, name, re.lastIndex);
    out += html.slice(from, m.index) + ' ';
    from = end;
    re.lastIndex = end;
  }
  return out + html.slice(from);
}

function gamePath(href, pagePath) {
  try {
    const u = new URL(href, ORIGIN + pagePath);
    if (u.origin !== ORIGIN) return null;
    return /^\/games\/[^/]+\.html$/.test(u.pathname) ? u.pathname : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} html      the page source
 * @param {string} pagePath  the page's URL path, for resolving relative links (default '/')
 */
function extractSeo(html, pagePath = '/') {
  const headEnd = html.search(/<body\b/i);
  const head = headEnd < 0 ? html : html.slice(0, headEnd);
  const titleM = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const metas = (head.match(/<meta\b[^>]*>/gi) || []).map(attrs);
  const links = (head.match(/<link\b[^>]*>/gi) || []).map(attrs);
  const meta = n => (metas.find(a => (a.name || '').toLowerCase() === n) || {}).content || '';
  const canon = links.find(a => (a.rel || '').toLowerCase().split(/\s+/).includes('canonical'));

  const jsonld = [];
  html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, at, body) => {
    if ((attrs(`<script ${at}>`).type || '').toLowerCase() !== 'application/ld+json') return m;
    try { jsonld.push(normalise(JSON.parse(body))); } catch { jsonld.push({ __invalid: squash(body) }); }
    return m;
  });

  const bodyM = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
  const body = (bodyM ? bodyM[1] : html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');

  const h1 = [];
  body.replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, (m, inner) => { h1.push(h1TextOf(inner)); return m; });

  const content = stripChrome(body);
  const text = textOf(content);
  const words = text ? text.split(' ').filter(t => /[\p{L}\p{N}]/u.test(t)).length : 0;

  const found = new Set();
  for (const tag of content.match(/<a\b[^>]*>/gi) || []) {
    const href = attrs(tag).href;
    const p = href && gamePath(href, pagePath);
    if (p) found.add(p);
  }

  return {
    title: titleM ? textOf(titleM[1]) : '',
    description: squash(meta('description')),
    canonical: canon ? canon.href.trim() : '',
    robots: squash(meta('robots')),
    h1,
    jsonld,
    words,
    gameLinks: [...found].sort(),
  };
}

module.exports = { extractSeo };
