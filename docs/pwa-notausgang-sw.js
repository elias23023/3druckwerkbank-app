// Emergency exit for the service worker (docs/PWA.md, section "Notausgang"). NOT served from here: in an emergency
// `WERKBANK_NOTAUSGANG=1 bash scripts/paket.sh <zip>` packs this file in place of the built sw.js (a copy made by hand into
// server/public/ is lost: the script lays that folder out anew) and appends, as a comment, the line of the built worker that names the
// version of the pictures (the server reads it from sw.js; this file must never name one itself). The archive is deployed, then the CDN is cleared. Every browser that still has the
// old worker fetches it at its next update check (each page load), and it removes the app's service worker for good:
// it takes over at once, deletes every cache of this origin, unregisters itself and reloads the windows it took over, which
// then come straight from the server. A page that registers sw.js again afterwards is not controlled by it, so it does not
// reload that page again (no loop); it only removes itself once more. To stop even that, remove registerServiceWorker() from src/main.tsx.
self.addEventListener('install', () => { void self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url).catch(() => {});
  })());
});
