'use strict';
// A tiny static file server for local checks: serves a folder on 127.0.0.1 the way GitHub Pages would
// (folder -> index.html, unknown path -> 404.html with status 404). Never leaves the machine.
//
//   const { origin, close } = await startServer(root)
//   node scripts/lib/static-server.js [root] [port]     (CLI, for looking at a checkout in a browser)

const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

function resolveFile(root, urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch { return null; }
  const full = path.resolve(root, '.' + path.posix.normalize('/' + p));
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  try {
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      const idx = path.join(full, 'index.html');
      return fs.existsSync(idx) ? idx : null;
    }
    return st.isFile() ? full : null;
  } catch {
    return null;
  }
}

function startServer(root, port = 0) {
  root = path.resolve(root);
  const server = http.createServer((req, res) => {
    const file = resolveFile(root, req.url);
    const notFound = path.join(root, '404.html');
    const send = (status, f) => {
      res.writeHead(status, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(f).pipe(res);
    };
    if (file) return send(200, file);
    if (fs.existsSync(notFound) && /\.html?$|\/$|^[^.]*$/.test(req.url.split('?')[0])) return send(404, notFound);
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const origin = `http://127.0.0.1:${server.address().port}`;
      resolve({ origin, close: () => new Promise(r => server.close(() => r())) });
    });
  });
}

if (require.main === module) {
  const root = process.argv[2] || path.resolve(__dirname, '..', '..');
  startServer(root, +(process.argv[3] || 5700)).then(s => console.log(`serving ${root} at ${s.origin}`));
}

module.exports = { startServer };
