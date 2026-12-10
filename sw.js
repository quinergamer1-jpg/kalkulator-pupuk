const CACHE_NAME = 'clipsmart-pupuk-v39';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './spray.html',
  './spray-calculator.html',
  './spray.css',
  './spray.js',
  './spray-calculator.js',
  './manifest.json',
  './logo.png',
  './welcome.mp3',
  './icon-192-v3.png',
  './icon-512-v3.png',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'
];

async function reportCacheWriteFailure(error) {
  console.error('Gagal memperbarui cache offline:', error);
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
    clients.forEach((client) => client.postMessage({ type: 'CACHE_WRITE_FAILED' }));
  } catch (notificationError) {
    console.error('Gagal memberi tahu aplikasi tentang cache offline:', notificationError);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(ASSETS_TO_CACHE.map((url) => cache.add(url)));
    }).then(async (results) => {
      const failedAssets = results
        .map((result, index) => result.status === 'rejected' ? ASSETS_TO_CACHE[index] : null)
        .filter(Boolean);
      if (failedAssets.length) {
        console.error('Beberapa aset gagal disimpan untuk penggunaan offline:', failedAssets);
        const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
        clients.forEach((client) => client.postMessage({
          type: 'CACHE_ASSET_FAILED',
          assets: failedAssets
        }));
      }
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin === self.location.origin && requestUrl.pathname.endsWith('/welcome.mp3')) {
    event.respondWith(
      fetch(event.request, { cache: 'reload' }).then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          const responseToCache = networkResponse.clone();
          event.waitUntil(
            caches.open(CACHE_NAME)
              .then((cache) => cache.put(event.request, responseToCache))
              .catch(reportCacheWriteFailure)
          );
        }
        return networkResponse;
      }).catch(async (error) => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) return cachedResponse;
        throw error;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const cloned = networkResponse.clone();
          event.waitUntil(
            caches.open(CACHE_NAME)
              .then((cache) => cache.put(event.request, cloned))
              .catch(reportCacheWriteFailure)
          );
        }
        return networkResponse;
      }).catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
