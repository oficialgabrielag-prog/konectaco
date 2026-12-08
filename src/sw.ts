/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';

declare let self: ServiceWorkerGlobalScope;

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

const ASSET_CACHE = 'konecta-assets-v1';
const IMAGE_CACHE = 'konecta-images-v1';
const ACTIVE_CACHES = new Set([ASSET_CACHE, IMAGE_CACHE]);

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((cacheName) => !cacheName.startsWith('workbox-') && !ACTIVE_CACHES.has(cacheName))
          .map((cacheName) => caches.delete(cacheName))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;

  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept backend APIs, Supabase REST/Realtime/Auth, or video/audio streams
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.endsWith('.supabase.co') ||
    req.destination === 'video' ||
    req.destination === 'audio' ||
    (url.hostname === 'res.cloudinary.com' && url.pathname.includes('/video/')) ||
    /\.(mp4|mov|webm|mkv|m4v|3gp|mp3|m4a|aac|wav)$/i.test(url.pathname)
  ) {
    return;
  }

  // App navigation: Network-first with cached app shell fallback
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).catch(async () => {
        const cachedIndex = await caches.match('/index.html');
        if (cachedIndex) return cachedIndex;
        const cachedRoot = await caches.match('/');
        return cachedRoot || Response.error();
      })
    );
    return;
  }

  // Fonts and built immutable assets: Cache-first
  const isStaticAsset =
    (url.origin === self.location.origin &&
      (url.pathname.startsWith('/assets/') || /\.(?:woff2?|png|svg|ico)$/i.test(url.pathname))) ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com';

  if (isStaticAsset) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const response = await fetch(req);
        if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
          cache.put(req, response.clone()).catch(() => {});
        }
        return response;
      })
    );
    return;
  }

  // Cloudinary images & avatars: Stale-while-revalidate
  if (url.hostname === 'res.cloudinary.com' && req.destination === 'image') {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((response) => {
            if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
              cache.put(req, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || networkPromise;
      })
    );
  }
});

// Handle incoming Web Push notifications
self.addEventListener('push', (event) => {
  let data: any = { title: 'KONECTA', body: 'Tens uma nova notificação na rede KONECTA!' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const targetUrl = data.url || data.data?.url || '/';

  const options: any = {
    body: data.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || data.id || 'konecta-notification',
    renotify: true,
    silent: false,
    data: { url: targetUrl, ...(data.data || {}) },
    vibrate: [120, 60, 120],
    actions: [
      { action: 'open', title: 'Abrir' },
      { action: 'close', title: 'Fechar' }
    ]
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || 'KONECTA Angola', options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
        for (const client of windowClients) {
          client.postMessage({ type: 'KONECTA_PUSH_RECEIVED', data });
        }
      })
    ])
  );
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const urlToOpen = event.notification.data?.url || '/';
  const targetHref = new URL(urlToOpen, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (client.url === targetHref) {
          return client.focus();
        }
      }
      // Reuse an already-open KONECTA tab and navigate it to the exact target.
      const appClient = windowClients.find((client) => {
        try { return new URL(client.url).origin === self.location.origin; } catch { return false; }
      });
      if (appClient) {
        await appClient.navigate(targetHref);
        return appClient.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetHref);
    })
  );
});
