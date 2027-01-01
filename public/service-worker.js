/**
 * মেঘনা ফটোস্ট্যাট ও অনলাইন — Service Worker V6
 * - Offline shell caching
 * - Google Fonts caching (Hind Siliguri + IBM Plex Mono)
 * - Network-first with timeout for navigation (avoids hanging on slow 3G)
 * - Controlled update via SKIP_WAITING message
 */
const CACHE = 'meghna-hisab-pro-v6';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/aistudio/favicon_50dfdc48.png',
  '/assets/aistudio/icon-192_b1d485bd.png',
  '/assets/aistudio/icon-512_952233bf.png',
  '/assets/aistudio/icon-192-maskable_40d7b0a8.png',
  '/assets/aistudio/icon-512-maskable_23ca7538.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await Promise.allSettled(SHELL.map((url) => cache.add(url)));
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function fetchWithTimeout(request, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Network timeout')), timeoutMs);
    fetch(request)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Never cache Google Apps Script API responses in Service Worker
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com')) {
    return;
  }

  // Cache-first for Google Fonts (for crisp offline Bengali typography)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request)
            .then((res) => {
              if (res && (res.ok || res.type === 'opaque')) {
                const clone = res.clone();
                caches.open(CACHE).then((c) => c.put(event.request, clone));
              }
              return res;
            })
            .catch(() => cached)
      )
    );
    return;
  }

  // Navigation: network-first with 4.5s timeout fallback to cached shell
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetchWithTimeout(event.request, 4500)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/')))
    );
    return;
  }

  // Same-origin static assets: stale-while-revalidate
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE).then((c) => c.put(event.request, clone));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
