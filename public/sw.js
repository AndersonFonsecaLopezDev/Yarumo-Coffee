// Service Worker para Yarumo Coffee
// Versión 5: Cachés separados (páginas, estáticos e imágenes) con Network-First para navegación pública.
// Excluye expresamente /staff, APIs, Auth, peticiones RSC y llamadas REST autenticadas.
const PAGE_CACHE = 'yarumo-cache-v5'
const STATIC_CACHE = 'yarumo-static-v5'
const IMAGE_CACHE = 'yarumo-images-v5'
const ACTIVE_CACHES = new Set([PAGE_CACHE, STATIC_CACHE, IMAGE_CACHE])
const MAX_IMAGE_ENTRIES = 80

const PRECACHE_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/yarumo-logo.webp',
  '/yarumo-logo.avif',
  '/yarumo-cover-cafe.webp',
  '/icon-32.png',
  '/icon-192.png',
  '/icon-512.png',
]

// Poda FIFO para mantener el caché de imágenes bajo el límite configurado
async function pruneCacheEntries(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName)
    const keys = await cache.keys()
    if (keys.length > maxEntries) {
      const countToDelete = keys.length - maxEntries
      for (let i = 0; i < countToDelete; i++) {
        await cache.delete(keys[i])
      }
    }
  } catch {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then(async (cache) => {
        await Promise.allSettled(
          PRECACHE_ASSETS.map(async (asset) => {
            try {
              const res = await fetch(asset)
              if (res && res.status === 200) {
                await cache.put(asset, res)
              }
            } catch {}
          }),
        )
      })
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!ACTIVE_CACHES.has(key)) {
              return caches.delete(key)
            }
          }),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event

  // 1. Solo cachear peticiones GET sobre HTTP(S)
  if (request.method !== 'GET') return

  let url
  try {
    url = new URL(request.url)
  } catch {
    return
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return
  }

  const isSameOrigin = url.origin === self.location.origin
  const isSupabaseHost = url.hostname.endsWith('.supabase.co')

  // 2. EXCLUSIÓN ESTRICTA: Rutas de administración, autenticación y endpoints de API
  if (
    url.pathname.startsWith('/staff') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth') ||
    url.pathname.includes('/auth/')
  ) {
    return
  }

  // 3. EXCLUSIÓN ESTRICTA: Llamadas a APIs de Supabase (REST, Auth, Realtime)
  if (
    isSupabaseHost &&
    (url.pathname.startsWith('/rest/v1') ||
      url.pathname.startsWith('/auth/v1') ||
      url.pathname.startsWith('/realtime/v1'))
  ) {
    return
  }

  // 4. Si la petición incluye cabecera Authorization, no cachear
  if (request.headers.has('authorization')) {
    return
  }

  // 5. Estrategia por tipo de recurso:
  const is3dModelAsset =
    url.pathname.endsWith('.glb') ||
    url.pathname.endsWith('.usdz') ||
    url.pathname.includes('/storage/v1/object/public/product-models/')

  if (is3dModelAsset) {
    return
  }

  const isImageAsset =
    (isSameOrigin &&
      (url.pathname.endsWith('.webp') ||
        url.pathname.endsWith('.avif') ||
        url.pathname.endsWith('.png') ||
        url.pathname.endsWith('.jpg') ||
        url.pathname.endsWith('.jpeg') ||
        url.pathname.endsWith('.svg'))) ||
    (isSupabaseHost && url.pathname.startsWith('/storage/v1/object/public/'))

  const isStaticBundle =
    isSameOrigin &&
    (url.pathname.startsWith('/_next/static/') || url.pathname.endsWith('.woff2'))

  // A. Bundles estáticos inmutables e imágenes: Cache-First con fallback a red
  if (isStaticBundle || isImageAsset) {
    const targetCacheName = isImageAsset ? IMAGE_CACHE : STATIC_CACHE
    event.respondWith(
      caches.open(targetCacheName).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached

        try {
          const networkRes = await fetch(request)
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone()
            event.waitUntil(
              cache
                .put(request, clone)
                .then(() =>
                  isImageAsset ? pruneCacheEntries(IMAGE_CACHE, MAX_IMAGE_ENTRIES) : undefined,
                ),
            )
          }
          return networkRes
        } catch {
          return cached || new Response('', { status: 503 })
        }
      }),
    )
    return
  }

  // B. Navegación HTML a páginas públicas (excluyendo payloads RSC de Next.js App Router)
  const isPublicPage =
    isSameOrigin &&
    request.mode === 'navigate' &&
    !request.headers.has('RSC') &&
    !url.searchParams.has('_rsc') &&
    (url.pathname === '/' || url.pathname === '/recomendaciones' || url.pathname.startsWith('/producto/'))

  if (isPublicPage) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone()
            event.waitUntil(
              caches.open(PAGE_CACHE).then((cache) => cache.put(request, responseClone)),
            )
          }
          return networkResponse
        })
        .catch(async () => {
          const cache = await caches.open(PAGE_CACHE)
          const cachedResponse = await cache.match(request)
          if (cachedResponse) {
            return cachedResponse
          }
          const rootFallback = await cache.match('/')
          if (rootFallback) return rootFallback
          return new Response('Sin conexión', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        }),
    )
  }
})

