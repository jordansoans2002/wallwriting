// Installing the website as an app, when the user asks to (docs/tech/offline.md).
// Chrome and Edge say when it can be installed; other browsers never do, and
// neither does one that has it installed already.

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

const offer = shallowRef<InstallPromptEvent | null>(null)
export const canInstall = computed(() => offer.value !== null)

export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    // The app's own button instead of the browser's banner.
    e.preventDefault()
    offer.value = e as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => (offer.value = null))
}

/** Opens the browser's own question. Must be called while handling a click. */
export async function install() {
  const event = offer.value
  // Each offer works once; the browser makes another if it's turned down.
  offer.value = null
  await event?.prompt()
}
