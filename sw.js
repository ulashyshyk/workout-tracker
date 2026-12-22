/* Keeps the whole app on the phone so it opens with no signal. The build fills in the
   file list and a version made from the files' contents. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const PREFIX = 'workout-tracker-';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PREFIX + VERSION);
    // "reload" skips the browser's own cache, which could hand back files from the last version.
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== PREFIX + VERSION);
    await Promise.all(old.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(PREFIX + VERSION);
    const saved = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
});
