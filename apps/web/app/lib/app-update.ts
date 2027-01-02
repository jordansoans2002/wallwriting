// Starts the service worker (service-worker/sw.js), which keeps the app's files
// so the site opens without internet, and tells when a new version is ready
// (docs/tech/offline.md).

/** How often a tab left open looks for a new version. */
const CHECK_MS = 60 * 60 * 1000

/** A new version has been downloaded and is waiting. */
export const updateReady = ref(false)

let registration: ServiceWorkerRegistration | null = null

export async function startServiceWorker(url: string) {
  const { serviceWorker } = navigator
  // Plain http, e.g. `make preview` opened on a phone, has none.
  if (!serviceWorker) return
  const firstVisit = !serviceWorker.controller
  if (firstVisit) {
    serviceWorker.addEventListener('controllerchange', () => void keepUsedFonts(), { once: true })
  }
  const reg = await serviceWorker.register(url, { updateViaCache: 'none' })
  registration = reg
  const check = () => (updateReady.value = !!reg.waiting && !!reg.active)
  const follow = () => reg.installing?.addEventListener('statechange', check)
  check()
  follow()
  reg.addEventListener('updatefound', follow)
  // Fails without internet: the next one will do.
  setInterval(() => void reg.update().catch(() => {}), CHECK_MS)
}

/** Fonts loaded before the service worker started are asked for again, so it keeps them. */
async function keepUsedFonts() {
  const urls = performance
    .getEntriesByType('resource')
    .map((e) => e.name)
    .filter((url) => url.startsWith(`${location.origin}/fonts/`))
  for (const url of new Set(urls)) await fetch(url).catch(() => {})
}

/** Changes to the new version and reloads; false if a display window is open. */
export function applyUpdate(): Promise<boolean> {
  const waiting = registration?.waiting
  if (!waiting) {
    // Another tab has done it already.
    location.reload()
    return Promise.resolve(true)
  }
  return new Promise((resolve) => {
    const { serviceWorker } = navigator
    serviceWorker.addEventListener(
      'controllerchange',
      () => {
        resolve(true)
        location.reload()
      },
      { once: true },
    )
    serviceWorker.addEventListener('message', (e) => {
      if (e.data === 'wallwriting:update-refused') resolve(false)
    })
    waiting.postMessage('wallwriting:update')
  })
}
