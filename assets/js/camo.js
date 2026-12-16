// camo.js — tab disguise, the phone menu and the announcement bar, for the Library shell (scripts/lib/shell.js).
// Loaded in <head>, straight after the shell's boot block, so a saved disguise is applied before the page paints.
// Keyboard shortcut: backtick ` opens the disguise menu.

const CAMO_KEY = 'ubg_camo';
const ICON_LINK = document.querySelector('link[rel="icon"]');
// What to put back when the disguise is turned off: this page's own title and icon, read before anything changes them.
const ORIG_FAVICON = ICON_LINK ? ICON_LINK.getAttribute('href') : '/assets/img/icon/main.png';
let ORIG_TITLE = document.title;

const PRESETS = [
  { id: 'classroom', group: 'School', label: 'Google Classroom', title: 'Classroom',                     favicon: 'https://ssl.gstatic.com/classroom/favicon.png' },
  { id: 'khan',      group: 'School', label: 'Khan Academy',     title: 'Khan Academy',                  favicon: 'https://cdn.kastatic.org/images/favicon.ico' },
  { id: 'docs',      group: 'School', label: 'Google Docs',      title: 'Document - Google Docs',        favicon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico' },
  { id: 'desmos',    group: 'School', label: 'Desmos',           title: 'Desmos | Graphing Calculator',  favicon: 'https://www.desmos.com/favicon.ico' },
  { id: 'slides',    group: 'School', label: 'Google Slides',    title: 'Presentation - Google Slides',  favicon: 'https://ssl.gstatic.com/docs/presentations/images/favicon5.ico' },
  // Microsoft (requested by players, 2026-10-24). Microsoft's own icons (Word/PowerPoint/Outlook from its
  // Fluent brand-icon CDN; Microsoft 365's tab icon is now the Copilot logo), copied into /assets/img/camo/
  // so they come from our own origin and still show where a filter blocks office.net.
  { id: 'm365',       group: 'Microsoft', label: 'Microsoft 365', title: 'Home | Microsoft 365',  favicon: '/assets/img/camo/m365.ico' },
  { id: 'outlook',    group: 'Microsoft', label: 'Outlook',       title: 'Mail - Outlook',        favicon: '/assets/img/camo/outlook.svg' },
  { id: 'word',       group: 'Microsoft', label: 'Word',          title: 'Document1.docx',        favicon: '/assets/img/camo/word.svg' },
  { id: 'powerpoint', group: 'Microsoft', label: 'PowerPoint',    title: 'Presentation1.pptx',    favicon: '/assets/img/camo/powerpoint.svg' },
];

const ICON = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const typing = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

// ── Apply / remove ───────────────────────────────────────────
function applyCamo(preset) {
  document.title = preset.title;
  if (ICON_LINK) ICON_LINK.href = preset.favicon;
  localStorage.setItem(CAMO_KEY, JSON.stringify(preset));
  syncBtn(true, preset.id);
}

function removeCamo(origTitle) {
  document.title = origTitle || ORIG_TITLE;
  if (ICON_LINK) ICON_LINK.setAttribute('href', ORIG_FAVICON);
  localStorage.removeItem(CAMO_KEY);
  syncBtn(false, null);
}

// A keyboard hint is only useful where a keyboard exists. Evaluated once at load
// rather than per call, since the input method does not change mid-session.
const KEY_HINT = window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches
  ? '' : ' (`)';

function syncBtn(active, activeId) {
  const btn = document.getElementById('camoBtn');
  if (btn) {
    btn.classList.toggle('is-on', active);
    btn.title = (active ? 'Disguise on: change or turn off' : 'Disguise this tab') + KEY_HINT;
  }
  const menu = document.getElementById('camoMenu');
  if (!menu) return;
  menu.querySelectorAll('[data-camo]').forEach(el => {
    if (el.dataset.camo === 'off') el.hidden = !active;
    else if (el.dataset.camo === activeId) el.setAttribute('aria-current', 'true');
    else el.removeAttribute('aria-current');
  });
}

// ── Disguise menu (the shell's #camoBtn + #camoMenu) ─────────
// Labels only: no favicons in the menu, so opening it never contacts Google, Khan Academy or Desmos.
function initCamo(origTitle) {
  if (origTitle) ORIG_TITLE = origTitle;
  const btn = document.getElementById('camoBtn');
  const menu = document.getElementById('camoMenu');
  if (!btn || !menu || btn.dataset.bound) return;
  btn.dataset.bound = '1';

  const groups = [...new Set(PRESETS.map(p => p.group))];
  menu.innerHTML = '<p class="lb-pop-h">Disguise this tab</p>' +
    groups.map(g => `<p class="lb-pop-g">${g}</p>` + PRESETS.filter(p => p.group === g).map(p =>
      `<button class="lb-pop-item" type="button" data-camo="${p.id}"><span>${p.label}</span>${ICON('check')}</button>`).join('')).join('') +
    '<button class="lb-pop-item lb-pop-off" type="button" data-camo="off" hidden><span>Turn off</span></button>' +
    (KEY_HINT ? '<p class="lb-pop-note">Press <kbd>`</kbd> to open this menu.</p>' : '');

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(CAMO_KEY) || 'null'); } catch (e) { /* ignore */ }
  syncBtn(!!saved, saved && saved.id);

  const items = () => [...menu.querySelectorAll('[data-camo]')].filter(b => !b.hidden);
  const setOpen = (open, focusBtn) => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) (menu.querySelector('[data-camo][aria-current]') || items()[0]).focus();
    else if (focusBtn) btn.focus();
  };

  btn.addEventListener('click', e => { e.stopPropagation(); setOpen(menu.hidden); });
  menu.addEventListener('click', e => {
    const item = e.target.closest('[data-camo]');
    if (!item) return;
    if (item.dataset.camo === 'off') removeCamo();
    else { const p = PRESETS.find(x => x.id === item.dataset.camo); if (p) applyCamo(p); }
    setOpen(false, true);
  });
  document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('.lb-camo')) setOpen(false); });
  document.addEventListener('keydown', e => {
    if (e.key === '`' && !e.ctrlKey && !e.altKey && !e.metaKey && !typing(e.target)) {
      e.preventDefault();
      setOpen(menu.hidden);
    } else if (!menu.hidden && e.key === 'Escape') {
      e.preventDefault();
      setOpen(false, true);
    } else if (!menu.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const list = items();
      const i = list.indexOf(document.activeElement);
      list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus();
    }
  });
}

// ── Phone menu (the shell's #navHamburger opens .lb-side as a drawer below 960px) ──
// The single owner of the menu button: it was once bound here AND in app.js / favorites.js / play-new.js, so
// each tap toggled twice and the menu never opened (2026-10-24). Bound once, guarded.
function bindNavHamburger() {
  const ham = document.getElementById('navHamburger');
  const side = document.querySelector('.lb-side');
  if (!ham || !side || ham.dataset.bound) return;
  ham.dataset.bound = '1';
  const root = document.documentElement;
  const isOpen = () => root.classList.contains('lb-drawer');
  const focusables = () => [...side.querySelectorAll('a[href], button:not([disabled])')].filter(e => e.getBoundingClientRect().width > 0);
  const set = (open, restoreFocus) => {
    root.classList.toggle('lb-drawer', open);
    ham.setAttribute('aria-expanded', String(open));
    ham.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    ham.innerHTML = ICON(open ? 'x' : 'menu');
    if (open) { const f = side.querySelector('[aria-current]') || focusables()[0]; if (f) f.focus(); }
    else if (restoreFocus) ham.focus();
  };
  ham.addEventListener('click', e => { e.stopPropagation(); set(!isOpen(), true); });
  document.addEventListener('click', e => { if (isOpen() && !e.target.closest('.lb-side, #navHamburger')) set(false, false); });
  document.addEventListener('keydown', e => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); set(false, true); return; }
    if (e.key !== 'Tab') return;
    const f = focusables();
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (!side.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}

// ── Auto-apply on page load (re-applies after navigation) ───
(function () {
  const saved = localStorage.getItem(CAMO_KEY);
  if (!saved) return;
  try {
    // Prefer the current preset by id, so an icon or title change reaches people who already had it on
    // (the first Microsoft icons were hand-drawn stand-ins, 2026-10-24).
    // Only a known preset is ever applied: the stored object is browser data anyone can plant, and its
    // favicon URL would otherwise load from any server (leaking the visitor's IP to it).
    const s = JSON.parse(saved);
    const p = PRESETS.find(x => x.id === (s && s.id));
    if (!p) { localStorage.removeItem(CAMO_KEY); return; }
    if (s.title !== p.title || s.favicon !== p.favicon) localStorage.setItem(CAMO_KEY, JSON.stringify(p));
    document.title = p.title;
    if (ICON_LINK) ICON_LINK.href = p.favicon;
  } catch { localStorage.removeItem(CAMO_KEY); }
})();

// ── isotunnel launch announcement (owner's request, 2026-11-07) ─────
// The shell renders the bar as static HTML under the top bar; the boot script hides it before first paint once
// closed (html.iso-closed), so it never shifts the page. Closing it is remembered. To take it off, set
// ISO_ALERT_ON = false in scripts/lib/shell.js; to show a new message to people who closed the old one, bump
// the key here and in the shell's boot script.
const ISO_ALERT_KEY = 'ubg_iso_alert_1';
function bindIsoAlert() {
  const bar = document.getElementById('isoAlert');
  if (!bar || bar.dataset.bound) return;
  bar.dataset.bound = '1';
  const btn = bar.querySelector('button');
  if (btn) btn.addEventListener('click', () => {
    document.documentElement.classList.add('iso-closed');
    try { localStorage.setItem(ISO_ALERT_KEY, '1'); } catch (e) { /* private mode: closes for this page only */ }
    const main = document.getElementById('main');
    if (main) main.focus({ preventScroll: true });
  });
}

function startShell() {
  initCamo();
  bindNavHamburger();
  bindIsoAlert();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startShell);
else startShell();
