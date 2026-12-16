'use strict';
// Headless Chrome over the DevTools protocol, for local checks that must never touch the network.
//
// Fails closed twice over:
//   1. Chrome starts with a dead proxy (127.0.0.1:9). Loopback is the only thing Chrome sends direct, so any
//      request to any other host fails at the network layer, including ones made by iframes or workers.
//   2. Every request of a page is paused with Fetch: only the page's own origin continues. Anything else is
//      failed at once (no proxy timeout) and recorded in page.blocked with net-guard's verdict on its host.
//
//   const browser = await launchChrome();
//   const page = await browser.openPage({ width, height, origin, seed, blockPaths, mobile });
//   await page.goto('/games/Drive-Mad.html'); await page.evaluate('document.title'); page.errors(); page.blocked
//   await page.close(); await browser.close();
//
// Each page gets its own browser context, so storage never leaks from one check to the next. `seed` is written
// to localStorage before the page's first script runs; ubg_test=1 is always set (analytics.js test mode).

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { classify } = require('./net-guard');

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const KEYS = {
  Tab: { code: 'Tab', windowsVirtualKeyCode: 9 },
  Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
  Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  ArrowDown: { code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowUp: { code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  '/': { code: 'Slash', windowsVirtualKeyCode: 191, text: '/' },
  '`': { code: 'Backquote', windowsVirtualKeyCode: 192, text: '`' },
};

function pageScript(seed) {
  return `(() => {
  try {
    if (!sessionStorage.getItem('__qaSeeded')) {
      const s = ${JSON.stringify(seed || {})};
      for (const k of Object.keys(s)) localStorage.setItem(k, s[k]);
      sessionStorage.setItem('__qaSeeded', '1');
    }
    localStorage.setItem('ubg_test', '1');
  } catch (e) {}
  if (window !== window.top) return;
  window.__cls = 0; window.__clsSrc = [];
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__cls += e.value;
        for (const s of e.sources || []) {
          const n = s.node;
          if (n && n.nodeType === 1) window.__clsSrc.push(e.value.toFixed(4) + ' ' + n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.classList.length ? '.' + [...n.classList].join('.') : '') + ' y' + Math.round(s.previousRect.y) + '>' + Math.round(s.currentRect.y));
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch (e) {}
  document.addEventListener('DOMContentLoaded', () => { window.__themeAtDcl = document.documentElement.getAttribute('data-theme'); });
})();`;
}

async function launchChrome() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ubg-cdp-'));
  const proc = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    '--proxy-server=http://127.0.0.1:9', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--disable-domain-reliability', '--metrics-recording-only', '--hide-scrollbars', '--mute-audio',
    'about:blank',
  ], { stdio: 'ignore' });

  const portFile = path.join(dir, 'DevToolsActivePort');
  let lines = null;
  for (let i = 0; i < 120 && !lines; i++) {
    try { const t = fs.readFileSync(portFile, 'utf8').trim().split('\n'); if (t.length >= 2) lines = t; } catch { /* not yet */ }
    if (!lines) await sleep(125);
  }
  if (!lines) { proc.kill(); throw new Error('Chrome did not start (no DevToolsActivePort)'); }

  const ws = new WebSocket(`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });

  let nextId = 0;
  const pending = new Map();
  const sessions = new Map(); // sessionId -> handler(method, params)
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej, method } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(`${method}: ${m.error.message}`)); else res(m.result);
    } else if (m.method && m.sessionId && sessions.has(m.sessionId)) {
      sessions.get(m.sessionId)(m.method, m.params);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++nextId;
    pending.set(id, { res, rej, method });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });

  async function openPage({ width, height, origin, seed = {}, blockPaths = [], mobile = width < 600 }) {
    const { browserContextId } = await send('Target.createBrowserContext', { disposeOnDetach: true });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    const events = [];
    const allowed = new Set(); // same-origin paths whose error status a check expects
    const blocked = [];
    const waiters = [];

    sessions.set(sessionId, (method, params) => {
      if (method === 'Fetch.requestPaused') {
        let u = null;
        try { u = new URL(params.request.url); } catch { /* unparsable */ }
        const own = u && u.origin === origin && !blockPaths.some(p => u.pathname.startsWith(p));
        if (own) s('Fetch.continueRequest', { requestId: params.requestId }).catch(() => {});
        else {
          const host = u ? u.hostname : params.request.url.slice(0, 60);
          if (!(u && u.origin === origin)) blocked.push({ host, url: params.request.url, verdict: classify(host).category });
          s('Fetch.failRequest', { requestId: params.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
        }
        return;
      }
      events.push({ method, params });
      for (const w of waiters.slice()) if (w.method === method) { waiters.splice(waiters.indexOf(w), 1); w.res(params); }
    });

    await s('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable'].map(m => s(m)));
    await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await s('Page.addScriptToEvaluateOnNewDocument', { source: pageScript(seed) });

    const waitFor = (method, timeout) => new Promise((res, rej) => {
      const w = { method, res };
      waiters.push(w);
      setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); rej(new Error(`timed out waiting for ${method}`)); } }, timeout);
    });

    const page = {
      origin, events, blocked,
      send: s,
      async goto(p, { settle = 700, timeout = 20000 } = {}) {
        events.length = 0;
        const loaded = waitFor('Page.loadEventFired', timeout);
        const r = await s('Page.navigate', { url: origin + p });
        if (r.errorText) throw new Error(`navigate ${p}: ${r.errorText}`);
        await loaded;
        await sleep(settle);
      },
      async evaluate(expression) {
        const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error('evaluate: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
        return r.result.value;
      },
      async key(k) {
        const d = KEYS[k] || { code: k, windowsVirtualKeyCode: 0, text: k };
        await s('Input.dispatchKeyEvent', { type: 'keyDown', key: k, ...d });
        await s('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: d.code, windowsVirtualKeyCode: d.windowsVirtualKeyCode });
        await sleep(40);
      },
      async type(text) {
        for (const ch of text) await s('Input.dispatchKeyEvent', { type: 'char', text: ch });
        await sleep(40);
      },
      async tap(selector) {
        const box = await page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null;
          const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
        if (!box) throw new Error(`tap: no ${selector}`);
        for (const type of ['mousePressed', 'mouseReleased']) await s('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
        await sleep(60);
      },
      /** Expect an error status for this path (a check that opens a missing page on purpose). */
      allow(p) { allowed.add(p); },
      /** Exceptions, console.error calls, JS/security log errors, and same-origin responses >= 400. */
      errors() {
        const out = [];
        for (const { method, params } of events) {
          if (method === 'Runtime.exceptionThrown') out.push('EXC ' + (params.exceptionDetails.exception?.description || params.exceptionDetails.text).split('\n')[0]);
          else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') out.push('CONSOLE ' + params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 160));
          else if (method === 'Log.entryAdded' && params.entry.level === 'error' && params.entry.source !== 'network') out.push('LOG ' + params.entry.text.slice(0, 160));
          else if (method === 'Network.responseReceived' && params.response.status >= 400 && params.response.url.startsWith(origin) && !allowed.has(params.response.url.slice(origin.length))) out.push(`HTTP ${params.response.status} ${params.response.url.slice(origin.length)}`);
        }
        return [...new Set(out)];
      },
      async close() {
        sessions.delete(sessionId);
        await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      },
    };
    return page;
  }

  return {
    openPage,
    async close() {
      await send('Browser.close').catch(() => {});
      try { ws.close(); } catch { /* closed */ }
      await new Promise(r => { if (proc.exitCode !== null) r(); else { proc.once('exit', r); setTimeout(r, 3000); } });
      try { proc.kill(); } catch { /* gone */ }
      for (let i = 0; i < 5; i++) {
        try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(300); }
      }
    },
  };
}

module.exports = { launchChrome };
