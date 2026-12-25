// The service worker: a script the browser keeps, so the site opens without internet.
// It only stores the page's own files. The page itself saves the last score (src/lib/saved-match.ts).
//
// The build (vite.config.ts) puts two lines above this text:
//   const CACHE = 'krikbuzz-<build time>'   a new name for every build
//   const FILES = ['/', '/assets/...', …]   everything the page needs

/** Slower than this counts as no internet. */
const PAGE_TIMEOUT_MS = 4000

// First visit, or a new build. If one file fails, nothing is stored and the browser tries again later.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
  // Don't wait until every open tab of the old version is closed.
  self.skipWaiting()
})

// This version takes over: delete the files of older builds.
self.addEventListener('activate', (event) => {
  event.waitUntil(deleteOldCaches().then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  // Never the API: a stored score could be mistaken for the live one.
  if (url.pathname.startsWith('/api')) return
  if (request.mode === 'navigate') event.respondWith(openPage(request))
  else if (FILES.includes(url.pathname)) event.respondWith(storedFirst(request))
  // Anything else goes to the internet as if we weren't here.
})

/** Internet first, so a new version shows at once. Every address gets the same page: React Router does the rest. */
async function openPage(request) {
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) })
    if (response.ok) return response
    // An error page, for example from the host while our server is down. The stored page is more useful.
    return (await stored('/')) ?? response
  } catch (error) {
    const page = await stored('/')
    if (page) return page
    throw error
  }
}

async function storedFirst(request) {
  return (await stored(request)) ?? fetch(request)
}

async function stored(request) {
  const cache = await caches.open(CACHE)
  return cache.match(request)
}

async function deleteOldCaches() {
  const names = await caches.keys()
  await Promise.all(names.filter((name) => name.startsWith('krikbuzz-') && name !== CACHE).map((name) => caches.delete(name)))
}
