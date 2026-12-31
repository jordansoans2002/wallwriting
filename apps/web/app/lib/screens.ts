// The connected screens, and opening a window on one of them
// (docs/tech/live-display.md#opening-full-screen-on-a-chosen-screen).
// Chrome and Edge only; TypeScript doesn't know the Window Management API yet.

export interface ScreenInfo {
  label: string
  left: number
  top: number
  width: number
  height: number
  isPrimary: boolean
  /** The screen this window is on. */
  isCurrent: boolean
}
interface ScreenDetailed extends Omit<ScreenInfo, 'isCurrent'> {
  availLeft: number
  availTop: number
}
interface ScreenDetails extends EventTarget {
  screens: ScreenDetailed[]
  currentScreen: ScreenDetailed
}
type ScreensWindow = Window & { getScreenDetails?: () => Promise<ScreenDetails> }

export const canListScreens = () => 'getScreenDetails' in window

/** The connected screens. Asks permission the first time; throws if refused. */
export async function listScreens(): Promise<ScreenInfo[]> {
  const details = await (window as ScreensWindow).getScreenDetails?.()
  if (!details) return []
  return details.screens.map((s) => ({
    label: s.label,
    left: s.left,
    top: s.top,
    width: s.width,
    height: s.height,
    isPrimary: s.isPrimary,
    isCurrent: s === details.currentScreen,
  }))
}

/** Opens a window covering a screen; without one, a smaller window to drag. */
export function openWindowOn(url: string, name: string, screen: ScreenInfo | null): Window | null {
  const place = screen
    ? `left=${screen.left},top=${screen.top},width=${screen.width},height=${screen.height}`
    : 'width=960,height=540'
  return window.open(url, name, `popup,${place}`)
}

/**
 * Passes this window's click or key press on to another window of the app, so
 * it can go full-screen. Must be called while handling the click.
 */
export function passClickTo(target: Window, message: unknown) {
  const options: WindowPostMessageOptions & { delegate: string } = {
    targetOrigin: window.location.origin,
    delegate: 'fullscreen',
  }
  target.postMessage(message, options)
}
