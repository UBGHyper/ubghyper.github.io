#!/usr/bin/env node
// Generates /games/cat-{tag}.html for every tag in games.json, plus the two lists in the sidebar that are not
// tags: /games/cat-new.html (games marked `new`) and /games/cat-fixed.html (the 30-day "Fixed" rule).
// Run with: node scripts/gen-cat-pages.js
// Re-run whenever games.json changes, and after set-ad-units.js (the ads are copied from index.html/play.html).
//
// Library layout (DESIGN.md): the shared shell from lib/shell.js, cards from assets/js/cards.js. A tag page's
// search copy is kept word for word: title, description, robots, canonical, h1, intro, About, FAQ and JSON-LD
// (scripts/qa-seo-parity.js checks it). New and Recently fixed are noindex and stay out of the sitemap:
// gen-game-pages.js lists categories from tags only.

const fs   = require('fs');
const path = require('path');
const { renderShell, MARKERS } = require('./lib/shell');
const { cardHtml, isRecentlyFixed, tagLabel } = require('../assets/js/cards');
const { readAdBlock, readCmpBlock } = require('./lib/ad-blocks');

const ROOT      = path.join(__dirname, '..');
const GAMES_JSON = path.join(ROOT, 'assets', 'games.json');
const OUT_DIR   = path.join(ROOT, 'games');
const SITE_URL  = 'https://ubghyper.github.io';
// Shard-aware game asset URLs — keep in sync with utils.js.
const SHARD_DEFAULT = 'GameList.github.io';
// `shard` may be a bare repo name or a full base URL (numbered shards live on
// another account, e.g. https://freeonlinewebtools.github.io/gamelist9.github.io).
const gameBase   = g => { const s = (g && g.shard) || SHARD_DEFAULT; return s.includes('://') ? s.replace(/\/$/, '') : `${SITE_URL}/${s}`; };
const gameFolder = g => `${gameBase(g)}/${g.url}/`;
const gameThumb  = g => (g && g.image ? `${gameFolder(g)}${g.image}` : '');
// Visible thumbnails: the small same-site copy from gen-thumbs.js (assets/thumbs; ?v= is its hash, because
// sw.js serves same-site images cache-first), else the shard's pinned jsDelivr copy, as utils.js gameThumb()
// does (github.io is blocked by most school filters). SEO metadata keeps gameThumb()'s full-size github.io URL.
const CDN_REPOS = (() => { try { return require('./cdn-repos.json'); } catch { return {}; } })();
const SMALL_THUMBS = (() => { try { return require('./thumbs-manifest.json'); } catch { return {}; } })();
const gameThumbView = g => { if (!g || !g.image) return ''; const t = SMALL_THUMBS[g.url]; if (t) return `/assets/thumbs/${encodeURIComponent(g.url)}.webp?v=${t.v}`; const s = g.shard || SHARD_DEFAULT; const b = CDN_REPOS[s.includes('://') ? s.replace(/\/$/, '').split('/').pop() : s]; return b ? `${b}/${g.url}/${g.image}` : gameThumb(g); };

// Category pages shipped untagged until GROW-001 — indexable, in the sitemap,
// and completely invisible to GA4. Same direct-gtag config as every other page
// type; direct gtag is the single GA4 configuration owner (no GTM).
const GA_ID     = 'G-VE9J0CCHWZ';

// Both rails come before the grid in the HTML (CSS puts the right one on the right): a rail parsed after the grid
// narrows it when it arrives, and a paint before that moves every row and the in-grid ad (CLS 0.28 under load).
// Ads (2026-12-15 ad review): both rails, plus the homepage unit as a row inside the grid on lists longer than
// INFEED_MIN. Each unit appears once per page. Copied from the blocks set-ad-units.js fills, so it stays the only
// owner of unit ids, and --clear (the Render mirror) leaves nothing to copy.
const INFEED_MIN = 12;
const ADS = {
  head: readCmpBlock('play.html'),
  left: readAdBlock('play.html', 'rail-left'),
  right: readAdBlock('play.html', 'rail-right'),
  infeed: readAdBlock('index.html', 'top'),
};

const all = JSON.parse(fs.readFileSync(GAMES_JSON, 'utf8'));
const games = all.filter(g => g && g.name && g.url && g.status !== 'broken');
const NOW = new Date();
fs.mkdirSync(OUT_DIR, { recursive: true });

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
const I = id => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const marked = (k, html) => MARKERS[k][0] + html + MARKERS[k][1];

const SORTS = { default: 'Popular', az: 'A–Z', new: 'Newest' };

/** One Library list page. `seo` is the head's search copy (kept verbatim for tag pages). */
function render({ file, current, seo, crumb, h1, sub, list, sorts, randomLabel, about = '', emptyText }) {
  const shell = renderShell({ current, games: all, now: NOW });
  const n = list.length;
  const cards = list.map((g, i) => cardHtml(g, { thumb: gameThumbView(g), eager: i < 12, now: NOW })).join('\n');
  const infeed = n > INFEED_MIN && ADS.infeed ? `\n<div class="lb-infeed">${ADS.infeed}</div>` : '';
  const tools = n ? `
  <div class="lb-sec lb-tools">
    <span class="lb-count">${n} ${n === 1 ? 'game' : 'games'}</span>
    <span class="lb-sp"></span>
    <div class="lb-seg" role="group" aria-label="Sort games">${sorts.map((k, i) => `<button type="button" data-sort="${k}" aria-pressed="${i === 0}">${SORTS[k]}</button>`).join('')}</div>
    <div class="lb-seg" role="group" aria-label="Card size"><button type="button" id="vGrid" aria-pressed="true" aria-label="Large tiles">${I('grid')}</button><button type="button" id="vDense" aria-pressed="false" aria-label="Small tiles">${I('dense')}</button></div>
    <button class="lb-btn" type="button" data-random>${I('shuffle')}<span>${esc(randomLabel)}</span></button>
  </div>` : `
  <p class="lb-sub lb-list-empty">${esc(emptyText)}</p>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(seo.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta name="description" content="${esc(seo.desc)}">
<meta name="robots" content="${seo.robots}">
<link rel="canonical" href="${seo.url}">
${seo.extra || ''}<link rel="icon" href="/assets/img/icon/main.svg">
<link rel="apple-touch-icon" href="/assets/img/icon/main.png">
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
<script src="/assets/js/analytics.js"></script>
${ADS.head ? ADS.head + '\n' : ''}${marked('boot', shell.boot)}
<script src="/assets/js/camo.js"></script>
</head>
<body>
${marked('skip', shell.skip)}
<div class="lb">
${marked('side', shell.side)}
<div class="lb-main">
${marked('top', shell.top)}
${marked('notice', shell.notice)}
<main class="lb-content" id="main" tabindex="-1">
  <nav class="lb-crumbs lb-page-crumbs" aria-label="Breadcrumb"><a href="/">Games</a><span>/</span><b>${esc(crumb)}</b></nav>
  <section class="lb-head lb-head-tight">
    <h1><span class="lb-h1-big">${esc(h1)}</span></h1>
    <p class="lb-h1-rest">${sub}</p>
  </section>
${tools}
  <div class="lb-rails">
${ADS.left ? ADS.left + '\n' : ''}${ADS.right ? ADS.right + '\n' : ''}<div class="lb-grid" id="gamesGrid">
${cards}${infeed}
</div>
  </div>
${about}
${marked('foot', shell.foot)}
</main>
</div>
</div>
<script src="/assets/js/search-core.js" defer></script>
<script src="/assets/js/cards.js" defer></script>
<script src="/assets/js/utils.js" defer></script>
<script src="/assets/js/shell.js" defer></script>
<script src="/assets/js/cat.js" defer></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, file), html, 'utf8');
}

// Collect all unique tags
const allTags = [...new Set(games.flatMap(g => g.tags || []))].sort();
let generated = 0;

for (const tag of allTags) {
  const tagGames = games.filter(g => (g.tags || []).includes(tag));
  if (!tagGames.length) continue;

  const capTag   = cap(tag);
  const pageUrl  = `${SITE_URL}/games/cat-${tag}.html`;
  const title    = `${capTag} Games Unblocked - Play ${tagGames.length}+ Free Online | UBGHyper`;
  // Up to three example games, but only as many as keep the description within ~155 characters
  // (longer ones are cut off in search results; seo pass 2026-11-15).
  const descBase = `Play ${tagGames.length} free unblocked ${capTag.toLowerCase()} games online at UBGHyper, no download needed. Includes `;
  let descPicks = [];
  for (const x of tagGames.slice(0, 3)) {
    if ((descBase + [...descPicks, x.name].join(', ') + ' and more.').length > 155) break;
    descPicks.push(x.name);
  }
  const desc = descPicks.length ? descBase + descPicks.join(', ') + ' and more.'
    : `Play ${tagGames.length} free unblocked ${capTag.toLowerCase()} games online at UBGHyper. No download needed, and they work at school.`;
  const heroGame = tagGames[0];
  const heroImg  = heroGame ? `${gameThumb(heroGame)}` : `${SITE_URL}/assets/img/icon/main.png`;

  const faqs = [
    { q: `What are ${capTag.toLowerCase()} games?`, a: `${capTag} games on UBGHyper are browser-based ${capTag.toLowerCase()} titles you can play instantly without downloading. We have ${tagGames.length} ${capTag.toLowerCase()} games in our library.` },
    { q: `Are these ${capTag.toLowerCase()} games unblocked at school?`, a: `Yes. All ${capTag.toLowerCase()} games on UBGHyper run in your browser and work on most school networks without installing anything.` },
    { q: `Are they free?`, a: `Yes — every ${capTag.toLowerCase()} game on UBGHyper is 100% free. No sign-up, no payment.` },
  ];

  const schemas = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "name": title,
      "description": desc,
      "url": pageUrl,
      "image": heroImg,
      "publisher": { "@type": "Organization", "name": "UBGHyper", "url": SITE_URL },
      "mainEntity": {
        "@type": "ItemList",
        "numberOfItems": tagGames.length,
        "itemListElement": tagGames.slice(0, 25).map((g, i) => ({
          "@type": "ListItem",
          "position": i + 1,
          "name": `${g.name} Unblocked`,
          "url": `${SITE_URL}/games/${encodeURIComponent(g.url)}.html`,
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "UBGHyper", "item": `${SITE_URL}/` },
        { "@type": "ListItem", "position": 2, "name": "Games", "item": `${SITE_URL}/` },
        { "@type": "ListItem", "position": 3, "name": `${capTag} Games`, "item": pageUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": faqs.map(f => ({
        "@type": "Question",
        "name": f.q,
        "acceptedAnswer": { "@type": "Answer", "text": f.a },
      })),
    },
  ].map(s => `<script type="application/ld+json">${JSON.stringify(s)}</script>`).join('\n');

  const social = `<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${pageUrl}">
<meta property="og:image" content="${esc(heroImg)}">
<meta property="og:site_name" content="UBGHyper">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(heroImg)}">
${schemas}
`;

  const faqHtml = faqs.map(f =>
    `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`
  ).join('\n    ');

  const about = `  <section class="lb-about">
    <div>
    <h2>About ${esc(capTag.toLowerCase())} games on UBGHyper</h2>
    <p>UBGHyper has <strong>${tagGames.length} unblocked ${capTag.toLowerCase()} games</strong> ready to play in your browser — no downloads, no installs. Pick a game above and start playing instantly. Every game on this page is free, runs at school, and works on Chromebooks, Windows, and Mac.</p>
    <p>Looking for something specific? Try our <a href="/">full library of unblocked games</a>, or browse <a href="/cool-ubg-games.html">Cool UBG Games</a>.</p>
    </div>
    <div class="lb-faq">
    <h2>Frequently asked questions</h2>
    ${faqHtml}
    </div>
  </section>`;

  const label = tagLabel(tag);
  const lower = label === label.toUpperCase() ? label : label.toLowerCase();
  render({
    file: `cat-${tag}.html`,
    current: `cat:${tag}`,
    seo: { title, desc, robots: 'index,follow,max-image-preview:large,max-snippet:-1', url: pageUrl, extra: social },
    crumb: label,
    h1: `${capTag} Games Unblocked`,
    sub: `${tagGames.length} free ${capTag.toLowerCase()} games &mdash; play instantly, no downloads`,
    list: tagGames,
    sorts: ['default', 'az', 'new'],
    randomLabel: `Random ${lower} game`,
    about,
  });
  generated++;
}

// The two lists that are not tags. noindex: they change every week and repeat the category pages' games.
const newGames = games.filter(g => g.new);
render({
  file: 'cat-new.html',
  current: 'cat:new',
  seo: { title: 'New Unblocked Games | UBGHyper', desc: `The newest games on UBGHyper: ${newGames.length} recently added unblocked games, free in your browser with nothing to download.`, robots: 'noindex,follow', url: `${SITE_URL}/games/cat-new.html` },
  crumb: 'New',
  h1: 'New games',
  sub: `${newGames.length} recently added ${newGames.length === 1 ? 'game' : 'games'}.`,
  list: newGames,
  sorts: ['default', 'az'],
  randomLabel: 'Random',
  emptyText: 'No new games right now.',
});
const fixedGames = games.filter(g => isRecentlyFixed(g, NOW));
render({
  file: 'cat-fixed.html',
  current: 'cat:fixed',
  seo: { title: 'Recently Fixed Games | UBGHyper', desc: 'Games on UBGHyper that were broken and work again. Each one stays on this list for 30 days after its fix.', robots: 'noindex,follow', url: `${SITE_URL}/games/cat-fixed.html` },
  crumb: 'Recently fixed',
  h1: 'Recently fixed games',
  sub: `${fixedGames.length} ${fixedGames.length === 1 ? 'game that was broken and works' : 'games that were broken and work'} again. Each keeps its Fixed label for 30 days.`,
  list: fixedGames,
  sorts: ['default', 'az'],
  randomLabel: 'Random',
  emptyText: 'No game was fixed in the last 30 days.',
});

console.log(`Generated ${generated} category pages and the New (${newGames.length}) and Recently fixed (${fixedGames.length}) lists in /games/`);
