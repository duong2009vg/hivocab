// HiVocab Service Worker — PWA Cache Engine
const CACHE_NAME = 'hivocab-shell-v69';
const ARENA_ASSET_CACHE = 'hivocab-arena-assets-v1';
const ARENA_R2_HOST = 'pub-cacd93fa272d490a875125df96a7ffdb.r2.dev';
const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/logo-mark.svg',
  '/themes.css'
];

// Các domain CDN/external — để browser tự xử lý, không intercept
const BYPASS_HOSTS = [
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdn.payos.vn',
  'static.cloudflareinsights.com',
  'accounts.google.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME && key !== ARENA_ASSET_CACHE).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event?.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.cache === 'only-if-cached' && event.request.mode !== 'same-origin') return;

  let url;
  try {
    url = new URL(event.request.url);
  } catch (e) {
    return; // URL không hợp lệ, bỏ qua
  }

  // Bỏ qua chrome-extension và non-http URLs
  if (!url.protocol.startsWith('http')) return;

  // Bỏ qua CDN và external domains — để browser xử lý trực tiếp
  if (BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) return;

  // Cache-First for immutable R2 Vocab Battle fighter sprites, portraits, maps & frame JSON
  if (
    url.hostname === ARENA_R2_HOST &&
    url.pathname.startsWith('/bvn/') &&
    (url.pathname.endsWith('.png') || url.pathname.endsWith('.webp') || url.pathname.endsWith('.json'))
  ) {
    event.respondWith(
      caches.open(ARENA_ASSET_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((networkRes) => {
            if (networkRes && networkRes.ok) {
              cache.put(event.request, networkRes.clone()).catch(() => {});
            }
            return networkRes;
          });
        })
      )
    );
    return;
  }

  // Bỏ qua các API requests, version.json và Supabase để luôn nhận dữ liệu mới nhất
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/version.json' ||
    url.hostname.includes('supabase.co')
  ) return;

  // Bỏ qua Cloudflare analytics
  if (url.hostname.includes('cloudflareinsights.com')) return;

  // Bỏ qua /assets/ của Vite (đã có content hash, tránh lỗi cross-world service worker resource mismatch)
  if (url.pathname.startsWith('/assets/')) return;

  // Bỏ qua media / audio / video / Range requests để trình duyệt xử lý native range streams (tránh lỗi 503 Service Worker)
  if (
    event.request.destination === 'audio' ||
    event.request.destination === 'video' ||
    event.request.headers.has('range') ||
    url.pathname.startsWith('/data/sound/') ||
    url.pathname.endsWith('.mp3') ||
    url.pathname.endsWith('.wav') ||
    url.pathname.endsWith('.ogg') ||
    url.pathname.endsWith('.mp4') ||
    url.pathname.endsWith('.webm')
  ) {
    return;
  }

  // Xử lý các tài nguyên cùng origin
  if (url.origin === self.location.origin) {
    const isNavigationRequest = event.request.mode === 'navigate'
      || event.request.destination === 'document'
      || event.request.headers.get('accept')?.includes('text/html');

    const offlineResponse = () => new Response(
      'Không thể kết nối mạng. Vui lòng tải lại trang.',
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      },
    );

    // 1. Navigation requests (HTML documents): LUÔN ưu tiên mạng với cache: 'no-store'
    // để trình duyệt luôn nhận file index.html mới nhất, tránh tình trạng chunk hash bị lệch sau khi deploy
    if (isNavigationRequest) {
      const fallbackToShell = (networkResponse) => caches.match(event.request)
        .then((cached) => cached || caches.match('/'))
        .then((shell) => shell || networkResponse || offlineResponse());

      event.respondWith(
        fetch(event.request.url, { cache: 'no-store', credentials: 'same-origin' })
          .then((networkResponse) => {
            const cacheControl = networkResponse?.headers?.get('Cache-Control') || '';
            const hasSensitiveParams = Boolean(url.search) || url.pathname === '/app' || url.pathname === '/login' || url.pathname === '/admin' || url.pathname.startsWith('/admin/');
            if (
              networkResponse &&
              networkResponse.status >= 200 &&
              networkResponse.status < 300 &&
              !/no-store/i.test(cacheControl) &&
              !hasSensitiveParams
            ) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, responseClone);
              }).catch(() => {});
            }
            // A transient 5xx from Pages/Cloudflare should not replace the
            // already cached SPA shell and make every hash route unusable.
            if (!networkResponse || networkResponse.status >= 500) {
              return fallbackToShell(networkResponse);
            }
            return networkResponse;
          })
          .catch(() => fallbackToShell())
      );
      return;
    }

    // 2. Non-hashed CSS/JS (auto-stamped with ?v=<buildId>): Network-First with cache fallback
    // để tránh lệch CSS cũ với JS mới sau mỗi lần deploy gây lỗi giao diện
    const isCodeOrStyleAsset =
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.js');
    if (isCodeOrStyleAsset) {
      event.respondWith(
        fetch(event.request, { cache: 'no-cache', credentials: 'same-origin' })
          .then((networkResponse) => {
            const ct = networkResponse?.headers?.get('Content-Type') || '';
            if (
              networkResponse &&
              networkResponse.status === 200 &&
              networkResponse.type !== 'opaque' &&
              !ct.toLowerCase().includes('text/html')
            ) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, responseClone);
              }).catch(() => {});
            }
            return networkResponse;
          })
          .catch(() => caches.match(event.request).then((cached) => cached || offlineResponse()))
      );
      return;
    }

    // 3. Static visual assets (SVG, icons, fonts, manifest): Stale-While-Revalidate (never cache HTML fallback as asset)
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        const fetchPromise = fetch(event.request).then((networkResponse) => {
          const ct = networkResponse?.headers?.get('Content-Type') || '';
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type !== 'opaque' &&
            !ct.toLowerCase().includes('text/html')
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              return cache.put(event.request, responseClone);
            }).catch(() => {});
          }
          return networkResponse;
        }).catch(() => {
          if (cachedResponse) return cachedResponse;
          return offlineResponse();
        });

        return cachedResponse || fetchPromise;
      })
    );
  }
});
