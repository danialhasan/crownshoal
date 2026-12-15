const base = self.registration.scope
const prefix = 'crownshoal:' + base + ':'
const cacheName = prefix + '##HASH##'
const paths = '##ASSETS##'
const files = paths.map((path) => new URL(path, base).href)
const allowed = new Set(files)
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.addAll(files.map((url) => new Request(url, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})
// Cache only this build's static files. The game keeps saves in a separate
// IndexedDB database. Shared rooms open on their own host outside this scope.
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  url.hash = ''
  // The launcher may add a source query or a local game fragment.
  // Normalize only document navigations to the two exact shell routes.
  const shell = new URL('index.html', base).href
  if (req.mode === 'navigate') {
    const clean = new URL(url)
    clean.search = ''
    if (clean.href === base || clean.href === shell) url.search = ''
  }
  const target = url.href === base ? shell : url.href
  if (!allowed.has(target)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match(target)) ?? fetch(req)
    })(),
  )
})
