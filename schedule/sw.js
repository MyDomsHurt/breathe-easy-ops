/* Booking update notice. Build 1. A new deploy bumps this line so open boards install the worker. Does not cache the board. */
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
      const cache = await caches.open(NOTE);
      await cache.put(scopeUrl('pending'), new Response(description));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    let description = '';
    try {
      const cache = await caches.open(NOTE);
      const hit = await cache.match(scopeUrl('pending'));
      if (hit) {
        description = String(await hit.text() || '').trim();
        await cache.delete(scopeUrl('pending'));
      }
    } catch (err) {
      description = '';
    }
    try {
      const seen = await caches.open(SEEN);
      await seen.put(scopeUrl('seen'), new Response('1'));
    } catch (err) {}
    await self.clients.claim();
    if (!description) return;
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({ type: 'update-ready', description });
    }
  })());
});
