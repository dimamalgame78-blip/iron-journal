// Service worker: the app works offline after the first visit.
// Bump VERSION on every release so phones pick up the new files.
const VERSION = 'v1';
const CORE = `core-${VERSION}`, IMG = 'img-v1', FONTS = 'fonts-v1';
const CORE_FILES = ['./', 'index.html', 'app.js', 'exdb.js', 'foods.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const IMG_FILES = [];
for (const set of ['a', 'b']) for (let i = 0; i <= 24; i++) IMG_FILES.push(`img/${set}${String(i).padStart(2, '0')}.jpg`);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(CORE)).addAll(CORE_FILES);
    // Exercise photos (~15 MB): try to have them all for the gym, but do not fail the install over them.
    const img = await caches.open(IMG);
    await Promise.allSettled(IMG_FILES.map(async f => { if (!(await img.match(f))) await img.add(f); }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![CORE, IMG, FONTS].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts: serve from cache, refresh in the background.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(FONTS), hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })());
    return;
  }
  if (url.origin !== location.origin) return;

  // Exercise photos: cache first.
  if (url.pathname.includes('/img/')) {
    e.respondWith((async () => {
      const c = await caches.open(IMG), hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r;
    })());
    return;
  }

  // App files: network first (so updates arrive), cache when offline or slow.
  e.respondWith((async () => {
    const c = await caches.open(CORE);
    try {
      const r = await Promise.race([fetch(req), timeout(4000)]);
      if (r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
    }
  })());
});
