/* F1 APEX Service Worker — subpath-safe (base './') offline app shell */
const CACHE_NAME = 'f1-apex-shell-__F1_APEX_BUILD_ID__';
const PRECACHE_REL_PATHS = __F1_APEX_PRECACHE__;

function toScopedUrl(relPath) {
  return new URL(relPath, self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      const urls = Array.isArray(PRECACHE_REL_PATHS)
        ? PRECACHE_REL_PATHS.map((p) => toScopedUrl(p))
        : [toScopedUrl('./'), toScopedUrl('./index.html')];
      return Promise.allSettled(
        urls.map((u) =>
          fetch(u, { cache: 'reload' }).then((res) => {
            if (res.ok) return cache.put(u, res);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (key.startsWith('f1-apex-shell-') && key !== CACHE_NAME ? caches.delete(key) : null))
      )
    ).then(() => self.clients.claim())
  );
});

function isHtmlRequest(request) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  return accept.includes('text/html') || new URL(request.url).pathname.endsWith('.html');
}

function isCacheFirstAsset(url) {
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    return true;
  }
  if (url.origin !== self.location.origin) return false;
  return (
    url.pathname.includes('/assets/') ||
    /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?|webmanifest)$/i.test(url.pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Network-First for HTML / navigation requests
  if (isHtmlRequest(request)) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(toScopedUrl('./index.html'), clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match(toScopedUrl('./index.html')))
        )
    );
    return;
  }

  // Cache-First for hashed assets, fonts, manifest and icons
  if (isCacheFirstAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        });
      })
    );
  }
});
