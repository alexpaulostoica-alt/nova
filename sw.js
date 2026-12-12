// Nova's service worker: keeps a copy of the app so it opens without internet.
// The app itself is fetched fresh when online (so updates arrive) and from the copy when offline.
// Versioned libraries and fonts from jsDelivr never change, so they are kept after the first download, in a cache of their own
// that updates of the app leave alone. Images from Pollinations are left to the browser: passed through here, the service
// refuses them, and the browser keeps them by itself (they come marked to be kept for a year).
// Everything else (the one-time download of Aurora AI, which the app stores itself) goes straight to the network.
// The page itself gets two headers that let it share memory between threads, so Aurora AI on the processor
// can use several cores at once ('credentialless' keeps libraries and downloads from other sites working).
const CACHE = 'nova-v11', LIB = 'nova-lib';
const isolated = res => {
  if (!res || !res.status) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
};
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => /^nova-v/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    const page = req.mode === 'navigate';
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return page ? isolated(res) : res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('index.html')).then(r => page ? isolated(r) : r)));
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(LIB).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});