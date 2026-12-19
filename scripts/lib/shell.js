'use strict';
// The one shell every page carries (DESIGN.md: "One shell, identical on every page"): a 244px sidebar with the
// main nav, New / Recently fixed / every category with its count, Discord, isotunnel and the backup line; and a
// 60px top bar with search, Disguise, theme and Install. It is plain HTML, so it works with scripts blocked and
// search engines see every list link. Pages only say which item is current.
//
//   renderShell({ current, currentKind, games, now }) -> { boot, skip, side, top, notice }
//     current:     'home' | 'favorites' | 'stats' | 'saves' | 'about' | 'cat:<tag>' | 'cat:new' | 'cat:fixed' | ''
//     currentKind: 'page' (default), or 'true' on a game page, where its category is a location, not the page
//   applyShell(html, parts) -> html   fills the <!-- UBG-SHELL:x --> ... <!-- /UBG-SHELL:x --> pairs
//
// Hand-made pages are filled by scripts/apply-shell.js; the generators call renderShell themselves.

const { listed, listCounts, tagCounts } = require('./lists');
const { DISCORD_MARK, ISO_MARK } = require('./brand-marks');

const DISCORD = 'https://discord.gg/HAzcYC52Vt';
const ISO = 'https://isotunnel.com/';
const EXT = 'target="_blank" rel="noopener"';
// The isotunnel announcement (2026-11-07, owner's request). Closing it sets ubg_iso_alert_1, and the boot script
// hides it before first paint on every later page. Set false to take it off every page.
const ISO_ALERT_ON = true;

const NAV = [
  ['home', '/', 'grid', 'Games'],
  ['favorites', '/favorites.html', 'heart', 'Favorites'],
  ['stats', '/stats.html', 'chart', 'Stats'],
  ['saves', '/saves.html', 'save', 'Saves'],
  ['about', '/about.html', 'info', 'About'],
];

const MARKERS = Object.fromEntries(['boot', 'skip', 'side', 'top', 'notice', 'foot'].map(k => [k, [`<!-- UBG-SHELL:${k} -->`, `<!-- /UBG-SHELL:${k} -->`]]));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const I = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

// Before first paint: the saved theme (light by default) and the announcement already closed. Focus mode is NOT
// here: it belongs to the game page (play.html's own script, 961px and wider). Applied on every page, a saved
// ubg_focus hid the sidebar sitewide and emptied the phone drawer (final review, Critical 1).
const BOOT_JS = "(function(){var d=document.documentElement,t='light';try{if(localStorage.getItem('theme')==='dark')t='dark';" +
  "if(localStorage.getItem('ubg_iso_alert_1'))d.classList.add('iso-closed');}" +
  "catch(e){}d.setAttribute('data-theme',t);})();";

// The live "Blocked at school?" line, unchanged: hidden in the HTML, shown by its own script everywhere but the
// mirror itself, and pointing at the same game page there.
const BACKUP = '<p class="ubg-backup lb-backup" hidden>Blocked at school? Try our backup site: <a href="https://ubghyper.onrender.com/">ubghyper.onrender.com</a></p>' +
  '<script>(function(){var e=document.currentScript.previousElementSibling;if(/(^|\\.)onrender\\.com$/.test(location.hostname))return;var a=e.querySelector("a");if(a&&/^\\/games\\//.test(location.pathname))a.href="https://ubghyper.onrender.com"+location.pathname;e.hidden=false})();</script>';

const FOOT = [['/', 'Games'], ['/favorites.html', 'Favorites'], ['/stats.html', 'Stats'], ['/saves.html', 'Saves'], ['/about.html', 'About'],
  ['/privacy.html', 'Privacy'], ['/contact.html', 'Contact'], ['https://github.com/UBGHyper', 'GitHub'], ['/all-games.html', 'All games A–Z']];
// The homepage's second footer row, now on every page, minus the pages named after other sites: those stay
// noindexed and unlinked (scripts/noindex-landing.js, 2026-11-25).
const NOINDEX_LANDING = require('../noindex-landing');
const FOOT_SEO = [['unblocked-games-66', 'UG 66'], ['unblocked-games-67', 'UG 67'], ['unblocked-games-76', 'UG 76'], ['unblocked-games-77', 'UG 77'],
  ['unblocked-games-6x', 'UG 6X'], ['unblocked-games-wtf', 'UG WTF'], ['unblocked-games-premium', 'UG Premium'],
  ['unblocked-games-chromebook', 'Chromebook Games'], ['github-unblocked-games', 'GitHub Unblocked'], ['game-websites', 'Game Websites'],
  ['cool-ubg-games', 'Cool UBG'], ['free-online-games', 'Free Online Games']]
  .filter(([p]) => !NOINDEX_LANDING.has(p)).map(([p, l]) => ['/' + p + '.html', l]);

function renderShell({ current = '', currentKind = 'page', games, now = new Date() }) {
  const n = listed(games).length;
  const cur = id => (id === current ? ` aria-current="${currentKind}"` : '');
  const counts = listCounts(games, now);
  const lists = [{ id: 'new', label: 'New', count: counts.new }, { id: 'fixed', label: 'Recently fixed', count: counts.fixed }].concat(tagCounts(games));

  const boot = [
    '<link rel="preload" href="/assets/fonts/geist-latin.woff2" as="font" type="font/woff2" crossorigin>',
    '<link rel="stylesheet" href="/assets/css/library.css">',
    `<script>${BOOT_JS}</script>`,
    '<script src="/assets/js/icons.js" defer></script>',
  ].join('\n');

  const skip = '<a class="lb-skip" href="#main" data-shell="skip">Skip to content</a>';

  const side = `<aside class="lb-side" id="lbSide" data-shell="side" aria-label="Sidebar">
  <a class="lb-logo" href="/"><img src="/assets/img/icon/main.svg" width="22" height="22" alt=""><span>UBGHyper</span></a>
  <nav class="lb-group" aria-label="Main">
    ${NAV.map(([id, href, icon, label]) => `<a class="lb-item" href="${href}"${cur(id)}>${I(icon)}<span>${label}</span>${
      id === 'home' ? `<span class="lb-n">${n}</span>` : id === 'favorites' ? '<span class="lb-n" data-fav-count></span>' : ''}</a>`).join('\n    ')}
  </nav>
  <nav class="lb-group lb-cats" aria-label="Categories">
    <h2>Categories</h2>
    <div class="lb-cat-list">
    ${lists.map(c => `<a class="lb-item" href="/games/cat-${c.id}.html"${cur('cat:' + c.id)}><span>${esc(c.label)}</span><span class="lb-n">${c.count}</span></a>`).join('\n    ')}
    </div>
  </nav>
  <div class="lb-side-foot">
    <a class="lb-item" href="${DISCORD}" ${EXT}>${DISCORD_MARK}<span>Discord</span></a>
    <a class="lb-item" href="${ISO}" ${EXT} data-nav="isotunnel">${ISO_MARK}<span>isotunnel</span><span class="lb-n lb-new">Out now</span></a>
    ${BACKUP}
  </div>
</aside>`;

  const placeholder = n >= 10 ? `Search ${Math.floor(n / 10) * 10}+ games` : 'Search games';
  const top = `<header class="lb-top" data-shell="top">
  <button class="lb-ibtn lb-menu" id="navHamburger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="lbSide">${I('menu')}</button>
  <form class="lb-search" action="/" role="search">
    ${I('search')}
    <label class="sr-only" for="q">Search games</label>
    <input id="q" name="q" type="search" placeholder="${placeholder}" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="lbAc">
    <kbd class="lb-kbd">/</kbd>
    <div class="lb-ac" id="lbAc" role="listbox" aria-label="Suggestions" hidden></div>
  </form>
  <div class="lb-top-end">
    <div class="lb-camo">
      <button class="lb-ibtn" type="button" id="camoBtn" aria-haspopup="true" aria-expanded="false" aria-controls="camoMenu" title="Disguise this tab (\`)" aria-label="Disguise this tab">${I('mask')}<span class="lb-camo-l">Disguise</span></button>
      <div class="lb-pop" id="camoMenu" hidden></div>
    </div>
    <button class="lb-ibtn" type="button" id="themeToggle" aria-label="Switch light or dark">${I('moon')}</button>
    <button class="lb-btn" type="button" id="installBtn" hidden>${I('download')}<span>Install app</span></button>
  </div>
</header>`;

  const notice = ISO_ALERT_ON
    ? `<div class="lb-notice" id="isoAlert" data-shell="notice" role="region" aria-label="Announcement">${ISO_MARK}<p><b>isotunnel is out now.</b> A VPN for Windows and Mac that gets you online from networks that block VPNs. Test your network free before you buy. <a href="${ISO}" ${EXT}>Get isotunnel</a></p><button class="lb-ibtn" type="button" aria-label="Close announcement">${I('x')}</button></div>`
    : '<div data-shell="notice" hidden></div>';

  // One footer on every page (the live pages had five different ones). Inside <main>, after the page's own content.
  const foot = `<footer class="lb-foot" data-shell="foot">
  <span>&copy; 2026 UBGHyper</span>
  <span class="lb-foot-links">${FOOT.map(([href, label]) => `<a href="${href}"${/^https?:/.test(href) ? ' ' + EXT : ''}>${label}</a>`).join('')}</span>
  <div class="lb-foot-seo">${FOOT_SEO.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</div>
</footer>`;

  return { boot, skip, side, top, notice, foot };
}

function applyShell(html, parts) {
  // Keep the page's own line endings: a Windows checkout is CRLF, the rendered parts are LF, and a mixed file
  // made --check report every page as stale on launch day.
  const crlf = /\r\n/.test(html);
  const eol = s => (crlf ? s.replace(/\r?\n/g, '\r\n') : s.replace(/\r\n/g, '\n'));
  let out = html;
  for (const [k, [open, close]] of Object.entries(MARKERS)) {
    const a = out.split(open).length - 1;
    const b = out.split(close).length - 1;
    const i = out.indexOf(open);
    const j = out.indexOf(close);
    if (a !== 1 || b !== 1 || j < i) throw new Error(`UBG-SHELL:${k} marker missing or doubled (${a} open, ${b} close)`);
    out = out.slice(0, i + open.length) + eol(parts[k]) + out.slice(j);
  }
  return out;
}

module.exports = { renderShell, applyShell, MARKERS, DISCORD, ISO };
