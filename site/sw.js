/* Site cache. Pages, styles, scripts and content: network first, so published changes show at once.
   Images, fonts files and the resume: served from cache, refreshed in the background.
   The API and the dashboard are never cached. Change VERSION to clear old caches. */
const VERSION = 'lk-v14';
const CORE = ['/', '/index.html', '/about.html', '/work.html', '/experience.html', '/contact.html',
  '/assets/style.css?v=14', '/assets/upgrade.js?v=14', '/assets/render.js?v=14', '/assets/main.js?v=14', '/assets/face.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(CORE.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  if (/^\/(api|dashboard|assets\/dashboard)/.test(url.pathname) || url.searchParams.has('preview')) return;

  const save = async res => {
    if (res.status === 200 && !/no-store/.test(res.headers.get('Cache-Control') || '')) {
      const c = await caches.open(VERSION); await c.put(req, res.clone());
    }
    return res;
  };
  const fresh = fetch(req).then(save);
  if (/\.(png|jpe?g|webp|gif|svg|ico|woff2?|pdf)$/i.test(url.pathname)) {
    e.respondWith(caches.match(req).then(hit => hit || fresh));
    e.waitUntil(fresh.catch(() => {}));
  } else {
    e.respondWith(fresh.catch(async () => (await caches.match(req)) || (req.mode === 'navigate' && await caches.match('/index.html')) || Response.error()));
  }
});
