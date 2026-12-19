// The server injects shell and version from the built public offline entry.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        shell.map(
          (url) =>
            new Request(url, {
              cache: 'reload',
              credentials: 'omit',
              redirect: 'error',
            }),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('fynway-shell-') && key !== version)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const cached = (path) => caches.match(path, { cacheName: version });
  if (
    req.mode === 'navigate' &&
    ['/', '/explore', '/saved'].includes(url.pathname)
  ) {
    // Always try the actual URL. Offline, only read the fixed shell, never store search URLs.
    event.respondWith(
      fetch(req).catch(async () => {
        const page = await cached('/offline.html');
        return page || Response.error();
      }),
    );
  } else if (!url.search && shell.includes(url.pathname)) {
    event.respondWith(cached(url.pathname).then((hit) => hit || fetch(req)));
  }
});
