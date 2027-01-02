// The service worker: keeps the app's own files in the browser, so the site
// opens without internet (docs/tech/offline.md). build.mjs writes the lists in.
// Presentations, presets and images aren't here: they're in IndexedDB.
/* global __APP_FILES__, __OTHER_FONTS__ */

/** Path → SHA-256 of every file the app needs, kept as soon as the site is opened. */
const APP_FILES = __APP_FILES__
/** The same for the other fonts, each kept the first time it's used. */
const OTHER_FONTS = __OTHER_FONTS__

// Files are stored under their contents' hash, so a new version only downloads
// what changed, and two versions never mix.
const CACHE = 'wallwriting-files'
const ALL = { ...APP_FILES, ...OTHER_FONTS }
const keyOf = (path) => `${path}?sha256=${encodeURIComponent(ALL[path])}`

/** Downloads a file and keeps it. Fails if it isn't the one this version lists. */
async function download(cache, path) {
  const response = await fetch(path, { cache: 'no-cache', integrity: `sha256-${ALL[path]}` })
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  // A new response: browsers refuse a redirected one for a page.
  const type = response.headers.get('content-type') ?? ''
  const kept = new Response(await response.blob(), { headers: { 'content-type': type } })
  await cache.put(keyOf(path), kept.clone())
  return kept
}

// All or nothing: if a file can't be fetched, the version in use stays, and the
// browser tries again later. What was downloaded is still there then.
async function install() {
  const cache = await caches.open(CACHE)
  await Promise.all(
    Object.keys(APP_FILES).map(async (path) => {
      if (!(await cache.match(keyOf(path)))) await download(cache, path)
    }),
  )
}

/** This version takes over: files only older ones used are deleted. */
async function activate() {
  const cache = await caches.open(CACHE)
  const wanted = new Set(Object.keys(ALL).map((path) => new URL(keyOf(path), location.origin).href))
  for (const request of await cache.keys()) {
    if (!wanted.has(request.url)) await cache.delete(request)
  }
  // On the first visit, the open page starts using it straight away.
  await self.clients.claim()
}

/** The listed file an address stands for: `/` is `/index.html`. */
function pathOf(url) {
  const { pathname } = url
  return [pathname, `${pathname.replace(/\/$/, '')}/index.html`].find((p) => Object.hasOwn(ALL, p))
}

/** The kept copy first, even when online: trying a weak connection first could hang. */
async function answer(request, path) {
  try {
    const cache = await caches.open(CACHE)
    return (await cache.match(keyOf(path))) ?? (await download(cache, path))
  } catch {
    // Not the listed file (a newer version was deployed), or no room to keep it.
    return fetch(request)
  }
}

/** Takes over now, unless a display window is open: a service may be going on. */
async function updateNow(client) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (windows.some((w) => new URL(w.url).pathname.startsWith('/display'))) {
    client.postMessage('wallwriting:update-refused')
  } else {
    await self.skipWaiting()
  }
}

self.addEventListener('install', (e) => e.waitUntil(install()))
self.addEventListener('activate', (e) => e.waitUntil(activate()))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const path = pathOf(url)
  if (path) e.respondWith(answer(e.request, path))
})
self.addEventListener('message', (e) => {
  if (e.data === 'wallwriting:update') e.waitUntil(updateNow(e.source))
})
