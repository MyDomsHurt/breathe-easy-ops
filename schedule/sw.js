/* Booking update notice. Does not cache the board. Bump VERSION on every deploy so an open board sees a new worker. */
const VERSION = '2026-12-10-03';
const SEEN = 'booking-sw-seen';
const NOTE = 'booking-sw-note';

function scopeUrl(name) {
  return new URL(name, self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const seen = keys.indexOf(SEEN) !== -1;
    let description = '';
    if (seen) {
      try {
        const res = await fetch(new URL('version.json', self.registration.scope), { cache: 'no-store' });
        if (res && res.ok) {
          const data = await res.json();
          const newest = data && Array.isArray(data.changes) ? data.changes[0] : null;
          description = newest && newest.description ? String(newest.description) : '';
        }
      } catch (err) {
        description = '';
      }
    }
    if (description) {
      try {
        const cache = await caches.open(NOTE);
        await cache.put(scopeUrl('pending'), new Response(description));
      } catch (err) {}
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: 'update-ready', description, version: VERSION });
      }
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const seen = await caches.open(SEEN);
      await seen.put(scopeUrl('seen'), new Response(VERSION));
    } catch (err) {}
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || data.type !== 'skip-waiting') return;
  self.skipWaiting();
});
