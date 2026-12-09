// Keeps a copy of each game picture the herd book has shown, so it appears at once
// next time, even if Horse Reality's picture server is slow or down.
// It handles ONLY /gimg/ pictures. The app's own files never go through it, so an
// update to the herd book always arrives as normal.
const STORE = 'hb-game-pictures-v1'
const MAX = 5000 // oldest copies are dropped past this many (~60 MB of small/medium pictures)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/gimg/')) return
  e.respondWith((async () => {
    const store = await caches.open(STORE)
    const hit = await store.match(url.pathname)
    if (hit) return hit
    const res = await fetch(e.request)
    if (res.ok) {
      e.waitUntil((async () => {
        await store.put(url.pathname, res.clone())
        const keys = await store.keys()
        for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) await store.delete(k)
      })())
    }
    return res
  })())
})
