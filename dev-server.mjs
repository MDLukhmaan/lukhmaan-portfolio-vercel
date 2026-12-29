// Local preview of the whole site, dashboard and API — the same code Vercel runs.
// Usage:  npm run dev   (then open http://localhost:5510 and http://localhost:5510/dashboard)
// Settings come from .env.local; data is saved in .data/ instead of the database.
import http from 'node:http';
import { promises as fs, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, 'site');
const port = +(process.argv.find(a => /^\d+$/.test(a)) || process.env.PORT || 5510);

// load .env.local
const envFile = path.join(here, '.env.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
process.env.LK_LOCAL_DATA = path.join(here, '.data');

const { default: api } = await import('./server/api.mjs');
// --static: serve the pages only (no API, so the dashboard and server email are off)
const staticOnly = process.argv.includes('--static');

// apply the headers from vercel.json, as the live site does
const headerRules = JSON.parse(readFileSync(path.join(here, 'vercel.json'), 'utf8')).headers;
const headersFor = p => Object.fromEntries(headerRules.filter(r => new RegExp(`^${r.source}$`).test(p)).flatMap(r => r.headers.map(h => [h.key, h.value])));

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ico': 'image/x-icon' };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method !== 'GET' && req.method !== 'HEAD' && !url.pathname.startsWith('/api/')) { res.writeHead(405); return res.end(); }
    if (url.pathname.startsWith('/api/') && staticOnly) {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      return res.end('<!doctype html><title>Page not found</title><h1>Page not found</h1>');
    }
    if (url.pathname.startsWith('/api/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
      const r = await api(request, { ip: req.socket.remoteAddress });
      const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; });
      res.writeHead(r.status, headers);
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith('/')) p += 'index.html';
    if (!path.extname(p)) p += '.html';                 // /dashboard -> dashboard.html (like the live rewrite)
    const file = path.join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    const data = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...headersFor(url.pathname) });
    res.end(data);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain' });
    res.end(e.code === 'ENOENT' ? '404 Not found' : 'Server error');
    if (e.code !== 'ENOENT') console.error(e);
  }
}).listen(port, '127.0.0.1', () => console.log(`Portfolio:  http://localhost:${port}\nDashboard:  http://localhost:${port}/dashboard`));
