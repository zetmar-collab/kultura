import { readData, check, activeCount } from './data.js';
self.addEventListener('push', (event) => {
  const { body, id } = event.data.json();
  event.waitUntil(
    self.registration.showNotification('Kultura w Polsce', { body, icon: '/icons/icon-192.png', data: id }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/#event-' + event.notification.data));
});
const CACHE = 'kultura-v2';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'logic.js',
  'calendar.js',
  'map.js',
  'push.js',
  'cities.json',
  'border.json',
  'data.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];
const DATA = 'data/events.json';
async function events(cache) {
  const saved = await cache.match(DATA);
  const old = saved && (await readData(saved).catch(() => null));
  try {
    const res = await fetch(DATA, { cache: 'no-store', signal: AbortSignal.timeout(11000) });
    const data = check(await readData(res), activeCount(old));
    if (old && Date.parse(data.updated) < Date.parse(old.updated)) throw Error('Starsza wersja');
    const fresh = Response.json(data, { headers: { 'X-Kultura': res.headers.get('X-Kultura') || 'online' } });
    await cache.put(DATA, fresh.clone()).catch(() => {});
    return fresh;
  } catch {
    return old ? Response.json(old, { headers: { 'X-Kultura': 'offline' } }) : Response.error();
  }
}
self.addEventListener('message', (event) => {
  if (event.data?.type === 'warm') event.waitUntil(caches.open(CACHE).then(events));
});
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const key of await caches.keys()) {
        if (!/^kultura-v\d+$/.test(key) || key === CACHE) continue;
        const saved = await (await caches.open(key)).match(DATA);
        if (saved && !(await cache.match(DATA))) {
          const data = await readData(saved).catch(() => null);
          if (data) await cache.put(DATA, Response.json(data));
        }
        await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (url.pathname === '/data/events.json') return events(cache);
      try {
        const res = await fetch(req, { signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          if (SHELL.some((path) => new URL(path, self.location).pathname === url.pathname))
            await cache.put(url.pathname, res.clone()).catch(() => {});
          return res;
        }
        return (await cache.match(req, { ignoreSearch: true })) || res;
      } catch {
        return (await cache.match(req, { ignoreSearch: true })) || Response.error();
      }
    })(),
  );
});
