// saves.js — the Saves page: every game save in this browser's localStorage, to view, edit, back up and restore.
// The rules (site keys, formats, Cookie Clicker, the backup format) are in saves-core.js.
(function () {
  'use strict';
  const C = window.UBGSaves;
  const $ = id => document.getElementById(id);
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  let saves = {};       // game saves: key -> value
  let site = {};        // the site's own keys, shown read-only
  let sel = null;
  let tab = null;
  let q = '';
  const closed = new Set();

  function readAll() {
    saves = {};
    site = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      (C.isSiteKey(k) ? site : saves)[k] = localStorage.getItem(k);
    }
  }
  const valueOf = k => (k in saves ? saves[k] : site[k]);
  const isSite = k => !(k in saves) && k in site;

  let statusTimer = null;
  function say(msg, kind) {
    const el = $('svStatus');
    el.innerHTML = msg;
    el.classList.toggle('lb-danger', kind === 'err');
    el.hidden = false;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { el.hidden = true; }, 6000);
  }

  // ── List ───────────────────────────────────────────────────
  function item(k) {
    const v = valueOf(k);
    return `<button class="sv-item" type="button" data-key="${E(k)}"${k === sel ? ' aria-current="true"' : ''}>` +
      `<span class="sv-k">${E(k)}</span><span class="sv-m">${C.FMT_LABEL[C.detectFmt(v)]}, ${C.fmtSize(v)}</span></button>`;
  }
  function group(kind, name, label, keys, icon) {
    const open = q || !closed.has(name);
    return `<div class="sv-group" data-group="${kind}" data-name="${E(name)}">
      <button class="sv-gh" type="button" data-toggle="${E(name)}" aria-expanded="${open ? 'true' : 'false'}"><span class="sv-noart">${I(icon)}</span><span class="sv-gname">${E(label)}</span><span class="sv-gn">${keys.length}</span>${I('down').replace('class="i"', 'class="i sv-chev"')}</button>
      ${open ? `<div class="sv-items">${keys.map(item).join('')}</div>` : ''}
    </div>`;
  }
  function renderList() {
    const all = Object.keys(saves).length + Object.keys(site).length;
    $('svPanel').hidden = !all;
    $('svEmpty').hidden = !!all;
    if (!all) return;
    const match = k => !q || k.toLowerCase().includes(q) || String(valueOf(k) || '').toLowerCase().includes(q);
    const gameKeys = Object.keys(saves).sort().filter(match);
    const siteKeys = Object.keys(site).sort().filter(match);
    let html = '';
    if (!Object.keys(saves).length) html += '<p class="sv-none">No game saves yet. Games save here as you play.</p>';
    const groups = C.groupKeys(gameKeys);
    const names = [...groups.keys()].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
    for (const g of names) html += group('game', 'g:' + g, g || 'Other saves', groups.get(g), 'file');
    if (siteKeys.length) html += group('site', 'site', 'Site data (not in backups)', siteKeys, 'shield');
    if (q && !gameKeys.length && !siteKeys.length) html = `<p class="sv-none">No save matches “${E(q)}”.</p>`;
    $('svGroups').innerHTML = html;
    const n = Object.keys(saves).length;
    $('svTotal').textContent = `${n} game save${n === 1 ? '' : 's'}, ${C.fmtSize(Object.entries(saves).map(([k, v]) => k + v).join(''))} in all`;
    $('exportBtn').disabled = !n;
  }

  // ── Editor ─────────────────────────────────────────────────
  // Views for each format, first is the default. A view's `edit` says how to turn its text back into the stored value.
  function views(k) {
    const v = valueOf(k);
    const fmt = C.detectFmt(v);
    if (fmt === 'encoded') {
      const dec = C.ccDecode(v);
      const cc = C.parseCookieClicker(dec);
      const out = [];
      if (cc) out.push({ id: 'Editor', cc });
      if (dec !== null) out.push({ id: 'Decoded', text: dec, edit: t => C.ccEncode(t, v) });
      out.push({ id: 'Raw', text: v, edit: t => t });
      return out;
    }
    if (fmt === 'b64') {
      let d = null;
      try { d = atob(v.trim()); } catch (e) { /* not Base64 after all */ }
      if (d !== null && C.isPrintable(d)) return [{ id: 'Decoded', text: d, edit: t => btoa(t) }, { id: 'Raw', text: v, edit: t => t }];
      if (d !== null) return [{ id: 'Raw', text: v, edit: t => t, note: 'Binary data, probably a Flash save (Ruffle). Edit the Base64 to change it.' }, { id: 'Hex', text: C.hexDump(d), readOnly: true }];
    }
    if (fmt === 'urlenc') {
      let d = v;
      try { d = decodeURIComponent(v); } catch (e) { /* leave as is */ }
      if (d !== v) return [{ id: 'Decoded', text: d, edit: t => encodeURIComponent(t) }, { id: 'Raw', text: v, edit: t => t }];
    }
    if (fmt === 'hash') {
      const kind = v.length === 32 ? 'MD5' : v.length === 40 ? 'SHA-1' : 'SHA-256';
      return [{ id: 'Raw', text: v, readOnly: true, note: `${kind} checksum the game made itself as an anti-tamper check. It isn't your progress, and changing it breaks the save, so it is read-only here.` }];
    }
    if (fmt === 'json') {
      let pretty = v;
      try { pretty = JSON.stringify(JSON.parse(v), null, 2); } catch (e) { /* keep */ }
      return [{ id: 'Formatted', text: pretty, json: true, edit: t => JSON.stringify(JSON.parse(t)) }, { id: 'Raw', text: v, edit: t => t }];
    }
    return [{ id: 'Text', text: v, edit: t => t }];
  }

  function bodyHtml(view, k) {
    if (view.cc) {
      return `<div class="sv-fields">
          <label><span>Bakery name</span><input class="sv-in" id="ccName" value="${E(view.cc.name)}" spellcheck="false"></label>
          <label><span>Cookies in bank</span><input class="sv-in" id="ccCookies" inputmode="decimal" value="${E(view.cc.cookies)}" spellcheck="false"></label>
          <label><span>Cookies baked, all time</span><input class="sv-in" id="ccBaked" inputmode="decimal" value="${E(view.cc.cookiesBaked)}" spellcheck="false"></label>
        </div>
        <p class="sv-note">Cookie Clicker shows a save integrity notice after an edited save loads. That's normal: your changes apply.</p>`;
    }
    const ro = view.readOnly || isSite(k);
    return `<textarea class="sv-code${view.id === 'Hex' ? ' sv-hex' : ''}" id="svText" spellcheck="false" autocomplete="off" aria-label="${E(k)}"${ro ? ' readonly' : ''}>${E(view.text)}</textarea>` +
      (view.json ? '<p class="sv-note" id="svJson">Valid JSON.</p>' : '') +
      (view.note ? `<p class="sv-note">${E(view.note)}</p>` : '') +
      (isSite(k) ? '<p class="sv-note">The site\'s own data (favorites, playtime, settings). Backups leave it out. Change it from Favorites or Stats.</p>' : '');
  }

  function renderEditor(confirmDelete) {
    const ed = $('svEditor');
    if (sel === null || valueOf(sel) === undefined) { ed.innerHTML = '<p class="sv-none">Pick a save on the left to see what is in it.</p>'; return; }
    const k = sel;
    const vs = views(k);
    if (!vs.some(v => v.id === tab)) tab = vs[0].id;
    const view = vs.find(v => v.id === tab);
    const v = valueOf(k);
    const locked = isSite(k);
    const canSave = !locked && (view.cc || (view.edit && !view.readOnly));
    ed.innerHTML = `
      <div class="sv-ed-head">
        <div class="sv-ed-title"><h2>${E(k)}</h2><p>${C.FMT_LABEL[C.detectFmt(v)]}, ${C.fmtSize(v)}</p></div>
        <div class="sv-ed-actions">${confirmDelete
          ? '<span class="sv-confirm">Delete this save? It can\'t be undone.</span><button class="lb-btn" type="button" data-act="nodel">Cancel</button><button class="lb-btn lb-danger-btn" type="button" data-act="del">Delete</button>'
          : `<button class="lb-btn" type="button" data-act="copy">${I('copy')}<span>Copy</span></button>${locked ? '' : `<button class="lb-btn" type="button" data-act="askdel">${I('trash')}<span>Delete</span></button>`}`}</div>
      </div>
      ${vs.length > 1 ? `<div class="lb-seg sv-tabs" role="group" aria-label="View">${vs.map(x => `<button type="button" data-tab="${x.id}" aria-pressed="${x.id === tab}">${x.id}</button>`).join('')}</div>` : ''}
      <div class="sv-ed-body">${bodyHtml(view, k)}</div>
      <div class="sv-ed-foot"><span class="sv-saved" id="svSaved" role="status"></span>${canSave ? '<button class="lb-btn solid" type="button" data-act="save">Save changes</button>' : ''}</div>`;
  }

  function store(k, value) {
    try { localStorage.setItem(k, value); } catch (e) { say('Storage is full: the change wasn\'t saved.', 'err'); return false; }
    saves[k] = value;
    return true;
  }

  function commit() {
    const k = sel;
    const view = views(k).find(v => v.id === tab);
    let next;
    if (view.cc) {
      const name = $('ccName').value.trim();
      const cookies = $('ccCookies').value.trim() || '0';
      const baked = $('ccBaked').value.trim() || '0';
      if (!/^[\d.e+]+$/i.test(cookies) || !/^[\d.e+]+$/i.test(baked)) { say('Cookies must be a number.', 'err'); return false; }
      next = C.ccEncode(C.ccRebuild(view.cc, name, cookies, baked), valueOf(k));
    } else {
      try { next = view.edit($('svText').value); } catch (e) { next = null; }
    }
    if (next === null || next === undefined) { say(view.json ? 'That isn\'t valid JSON yet.' : 'That couldn\'t be encoded (it has characters the save format can\'t hold).', 'err'); return false; }
    if (!store(k, next)) return false;
    renderList();
    renderEditor();
    $('svSaved').textContent = view.cc ? 'Saved. Reload Cookie Clicker to see it.' : 'Saved';
    return true;
  }

  // ── Backup ─────────────────────────────────────────────────
  function exportAll() {
    readAll();
    const data = C.exportData(saves);
    const n = Object.keys(data).length;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = C.backupName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    // Some games keep a login in their save data, so a backup can let someone into an account.
    say(`Exported ${n} save${n !== 1 ? 's' : ''} to <b>${E(a.download)}</b>. Keep the file private: it can include game logins.`);
  }

  async function importFile(file) {
    if (file.size > C.MAX_IMPORT_BYTES) { say('That file is too big to be a UBGHyper backup.', 'err'); return; }
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
    readAll();
    const plan = C.planImport(data, saves);
    if (!plan) { say('Import failed: not a valid UBGHyper backup.', 'err'); return; }
    if (!plan.entries.length) { say('No game saves found in that file.', 'err'); return; }
    const n = plan.entries.length;
    const msg = `Restore ${n} save${n !== 1 ? 's' : ''} from "${file.name}"?` +
      (plan.overwrites ? `\n\n${plan.overwrites} of them will replace saves you already have.` : '') +
      '\n\nOnly import backups you made yourself. A file from someone else can change your saves.';
    if (!confirm(msg)) return;
    let count = 0;
    try {
      for (const [k, v] of plan.entries) { localStorage.setItem(k, v); count++; }
    } catch (e) {
      readAll(); renderList(); renderEditor();
      say(`Storage is full: restored ${count} of ${n} saves.`, 'err');
      return;
    }
    readAll(); renderList(); renderEditor();
    say(`Restored ${count} save${count !== 1 ? 's' : ''}` + (plan.skipped ? ` (skipped ${plan.skipped} non-save entr${plan.skipped !== 1 ? 'ies' : 'y'}).` : '.'));
  }

  function bindDrop() {
    const overlay = $('svDrop');
    let depth = 0;
    const hide = () => { depth = 0; overlay.hidden = true; };
    window.addEventListener('dragenter', e => {
      if (!e.dataTransfer || !e.dataTransfer.types || !Array.from(e.dataTransfer.types).includes('Files')) return;
      depth++;
      overlay.hidden = false;
    });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) overlay.hidden = true; });
    window.addEventListener('dragover', e => e.preventDefault());
    window.addEventListener('drop', async e => {
      e.preventDefault();
      hide();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      if (!file.name.endsWith('.json') && file.type !== 'application/json') { say('Only .json backup files can be imported.', 'err'); return; }
      await importFile(file);
    });
  }

  // ── Events ─────────────────────────────────────────────────
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-toggle]');
    if (t) { const n = t.dataset.toggle; if (closed.has(n)) closed.delete(n); else closed.add(n); renderList(); return; }
    const it = e.target.closest('[data-key]');
    if (it) { sel = it.dataset.key; tab = null; renderList(); renderEditor(); return; }
    const tb = e.target.closest('[data-tab]');
    if (tb) { tab = tb.dataset.tab; renderEditor(); return; }
    if (e.target.closest('#importBtn, #importBtn2')) { $('svFile').click(); return; }
    if (e.target.closest('#exportBtn')) { exportAll(); return; }
    const a = e.target.closest('[data-act]');
    if (!a || sel === null) return;
    const act = a.dataset.act;
    if (act === 'copy') {
      const box = $('svText');
      try { await navigator.clipboard.writeText(box ? box.value : valueOf(sel)); say('Copied to clipboard.'); } catch (err) { say('Copy failed: select the text and copy it yourself.', 'err'); }
    } else if (act === 'askdel') renderEditor(true);
    else if (act === 'nodel') renderEditor();
    else if (act === 'del') {
      const k = sel;
      try { localStorage.removeItem(k); } catch (err) { /* blocked */ }
      readAll();
      const keys = Object.keys(saves).sort();
      sel = keys[0] || null;
      tab = null;
      renderList();
      renderEditor();
      say(`Deleted <b>${E(k)}</b>.`);
    } else if (act === 'save') commit();
  });
  document.addEventListener('input', e => {
    if (e.target.closest('#svEditor')) { const s = $('svSaved'); if (s) s.textContent = ''; }
    if (e.target.id === 'svText' && $('svJson')) {
      const btn = document.querySelector('[data-act="save"]');
      try { JSON.parse(e.target.value); $('svJson').textContent = 'Valid JSON.'; $('svJson').classList.remove('lb-danger'); if (btn) btn.disabled = false; }
      catch (err) { $('svJson').textContent = 'Not valid JSON yet: ' + err.message.replace(/^JSON\.parse: /, ''); $('svJson').classList.add('lb-danger'); if (btn) btn.disabled = true; }
    }
  });

  function init() {
    $('svFilter').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); renderList(); });
    $('svFile').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await importFile(f); });
    bindDrop();
    // A game open in another tab saving (or anything clearing storage): refresh the list. The editor is redrawn
    // only if its save is gone, so an edit in progress is never wiped.
    window.addEventListener('storage', () => {
      readAll();
      renderList();
      if (sel !== null && valueOf(sel) === undefined) { sel = Object.keys(saves).sort()[0] || null; tab = null; renderEditor(); }
    });
    readAll();
    sel = Object.keys(saves).sort()[0] || null;
    renderList();
    renderEditor();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
