/* The production build prepends a manifest with the exact bytes of this release. */
const nameForVersion = manifest.namespace + manifest.version
const listed = new Map(manifest.files.map((item) => [item.path, item]))
const inFlight = new Map()
const digest = async (bytes) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

async function verify(file, res) {
  if (!res?.ok || res.status !== 200) return
  const body = await res.arrayBuffer()
  if (body.byteLength !== file.bytes || (await digest(body)) !== file.hash) return
  const headers = new Headers(res.headers)
  headers.delete('content-encoding')
  headers.delete('content-length')
  headers.set('X-Workshop-Hash', file.hash)
  return new Response(body, { headers })
}

async function obtain(file, requireStorage, previous = []) {
  const cache = await caches.open(nameForVersion)
  const found = await verify(file, await cache.match(file.path))
  if (found) return found
  let response
  for (const old of previous) {
    response = await verify(file, await old.match(file.path))
    if (response) break
  }
  if (!response) {
    response = await verify(file, await fetch(file.path, { cache: 'no-cache' }))
    if (!response) throw new Error('version')
  }
  try {
    await cache.put(file.path, response.clone())
  } catch (error) {
    if (requireStorage) throw error
    // A quota failure may prevent caching, but the verified bytes can still be used online.
  }
  return response
}

function serve(file, strict = false) {
  const key = file.path + ':' + strict
  if (!inFlight.has(key)) {
    const task = obtain(file, strict).finally(() => inFlight.delete(key))
    inFlight.set(key, task)
  }
  return inFlight.get(key).then((response) => response.clone())
}

async function prepare() {
  const keys = (await caches.keys()).filter((k) => k.startsWith(manifest.namespace) && k !== nameForVersion)
  const previous = await Promise.all(keys.map((k) => caches.open(k)))
  try {
    // Keep the older worker alive if even one required file is missing.
    const base = manifest.files.filter((f) => f.base)
    for (let i = 0; i < base.length; i += 4)
      await Promise.all(base.slice(i, i + 4).map((f) => obtain(f, true, previous)))
    // Optional downloads are carried forward only when their bytes are unchanged.
    const target = await caches.open(nameForVersion)
    for (const file of manifest.files.filter((f) => !f.base)) {
      for (const old of previous) {
        const verified = await verify(file, await old.match(file.path))
        if (verified) {
          try {
            await target.put(file.path, verified)
          } catch {
            /* re-check space from the download panel */
          }
          break
        }
      }
    }
  } catch (error) {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
    for (const client of clients)
      client.postMessage({ problem: error.name === 'QuotaExceededError' ? 'space' : 'base' })
    throw error
  }
}
self.addEventListener('install', (event) => event.waitUntil(prepare()))
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const key of await caches.keys()) {
        if (key.startsWith(manifest.namespace) && key !== nameForVersion) await caches.delete(key)
      }
    })(),
  ),
)
self.addEventListener('message', (event) => {
  if (event.data === 'activate') event.waitUntil(self.skipWaiting())
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname === '/' ? '/index.html' : url.pathname
  if (path === '/resources.json') {
    event.respondWith(Response.json(manifest, { headers: { 'Cache-Control': 'no-store' } }))
    return
  }
  const file = listed.get(path)
  if (!file) return
  event.respondWith(
    serve(file, request.headers.get('X-Workshop-Download') === '1').catch((error) => {
      const status = error.name === 'QuotaExceededError' ? 507 : error.message === 'version' ? 409 : 503
      return new Response(null, { status })
    }),
  )
})
