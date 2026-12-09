// The site is static files, plus one small job: Horse Reality's picture server
// is slow and does not let other sites keep copies, so game pictures are fetched
// here once, kept in Cloudflare's cache, and served from the herd book's own address.
// Only horse pictures (/gimg/<size>/<id>.png) go through; it is not a general proxy.
const PIC = /^\/gimg\/(small|medium|large)\/([a-z0-9]{20,160}\.png)$/

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const m = PIC.exec(url.pathname)
    if (!m) return env.ASSETS.fetch(request)
    if (request.method !== 'GET') return new Response(null, { status: 405 })
    const key = new Request(url.origin + url.pathname)
    const cache = caches.default
    const hit = await cache.match(key)
    if (hit) return hit
    // the picture server refuses requests that do not name their client
    const up = await fetch(`https://horse-img.horsereality.com/${m[1]}/${m[2]}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; HerdBookPictures/1.0)', accept: 'image/png,image/*' },
    })
    if (!up.ok) return new Response(null, { status: up.status === 404 ? 404 : 502 })
    const res = new Response(up.body, {
      headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' },
    })
    ctx.waitUntil(cache.put(key, res.clone()))
    return res
  },
}
