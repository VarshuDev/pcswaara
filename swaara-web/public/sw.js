/* A1 Swaara Web — offline shell. Network-first for API & navigations,
   cache-first only for immutable fingerprinted statics. */
const SHELL = 'swaara-shell-v31';
const STATIC = ['/', '/manifest.webmanifest', '/css/app.css?v=31', '/js/lib.js?v=31', '/js/api.js?v=31', '/js/store.js?v=31', '/js/player.js?v=31', '/js/lyrics.js?v=31', '/js/views.js?v=31', '/js/vision.js?v=31', '/js/modeswitch.js?v=31', '/js/recommend.js?v=31', '/js/app.js?v=31',
  '/fonts/fraunces-latin-normal.woff2','/fonts/fraunces-latin-italic.woff2','/fonts/jbmono-latin-normal.woff2','/fonts/jbmono-latin-italic.woff2', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(STATIC).catch(() => null))); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // YouTube/LRCLIB stay direct
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); if (r.ok) caches.open(SHELL).then((cache) => cache.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  // Navigations: always try the network first so a stale shell can never strand a boot.
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then((r) => { const c = r.clone(); caches.open(SHELL).then((cache) => cache.put('/', c)); return r; })
        .catch(() => caches.match('/').then((hit) => hit || caches.match(e.request)))
    );
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(SHELL).then((cache) => cache.put(e.request, c)); } return r; })));
});
