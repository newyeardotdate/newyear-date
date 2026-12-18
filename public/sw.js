// Offline-first App-Shell & Immutable Asset Service Worker for newyear.date PWA (Step 5)
// Caches the static shell, manifests, icons, and hashed /_astro/* chunks cleanly in Cache Storage
// while preserving strict 0-upload client-side tool execution offline.
const SHELL_CACHE = 'newyear-shell-v15';
const PRECACHE_URLS = [
  '/',
  '/studio',
  '/compare',
  '/ai',
  '/2027',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/og-card.svg',
  '/pdf.worker.min.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Hashed immutable Astro build chunks: Cache-first
  if (url.pathname.startsWith('/_astro/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        });
      }),
    );
    return;
  }

  // Mutable PNG/SVG/manifest assets (e.g. architecture diagram, og-card): Network-first with cache fallback
  if (
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.mjs') ||
    url.pathname.endsWith('.webmanifest')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          if (cached) return cached;
          throw new Error('Asset unavailable offline');
        }),
    );
    return;
  }

  // HTML navigations & pages: Network-first with offline cache fallback (keyed cleanly without query string)
  const navKey = url.origin + url.pathname;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok && event.request.mode === 'navigate') {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(navKey, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(navKey);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          return (await caches.match('/studio')) || (await caches.match('/'));
        }
        throw new Error('Offline and not cached');
      }),
  );
});
