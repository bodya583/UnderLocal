// Appended to the installed P16 worker only during the local pilot.
// Never navigate to a URL from a notification payload.
self.addEventListener('notificationclick', (event) => {
  if (event.notification.tag !== 'fynway-catalogue') return;
  event.notification.close();
  const id = event.notification.data?.id;
  event.waitUntil(
    (async () => {
      let target = '/explore';
      if (
        typeof id === 'string' &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
          id,
        )
      ) {
        try {
          const result = await fetch('/api/places/' + id, {
            credentials: 'omit',
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(4500),
          });
          if (result.ok && (await result.json()).data?.id === id)
            target = '/places/' + id;
        } catch {
          /* Offline or unavailable targets return to the P16 shell. */
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
