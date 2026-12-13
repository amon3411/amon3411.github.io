// Bend tree map offline support.
// App page: network-first so updates arrive. Libraries and fonts: cache-first.
// Map tiles: cache-first from the saved offline area; new tiles are saved as you browse.
const APP = 'treemap-app-v1', LIB = 'treemap-lib-v1', TILES = 'treemap-tiles-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const LIBS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/esri-leaflet@3.0.12/dist/esri-leaflet.js'
];
const TILE_HOSTS = ['server.arcgisonline.com', 'gis.blm.gov'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(APP)).addAll(CORE);
    const lib = await caches.open(LIB);
    await Promise.all(LIBS.map(u => fetch(u, {mode: 'cors'}).then(r => r.ok && lib.put(u, r)).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => ![APP, LIB, TILES].includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  if (u.origin === location.origin) {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(APP).then(c => c.put(r, cp)); }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || caches.match('./index.html'))));
    return;
  }

  if (TILE_HOSTS.includes(u.hostname) && u.pathname.includes('/tile/')) {
    e.respondWith((async () => {
      const hit = await caches.match(u.href, {cacheName: TILES});
      if (hit) return hit;
      try {
        const res = await fetch(u.href, {mode: 'cors'});
        if (res.ok) { const cp = res.clone(); caches.open(TILES).then(c => c.put(u.href, cp)); }
        return res;
      } catch (_) {
        try { return await fetch(r); } catch (__) { return new Response('', {status: 504}); }
      }
    })());
    return;
  }

  if (u.hostname === 'unpkg.com' || /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(LIB).then(c => c.put(r, cp)); }
      return res;
    })));
  }
});
