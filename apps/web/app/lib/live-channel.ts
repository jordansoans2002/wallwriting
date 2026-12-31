// How the operator's tab and the display window talk (docs/tech/live-display.md).
// A BroadcastChannel named after the live session, so either side can reload.
import type { SlideLayout } from '@wallwriting/core'

/** A key pressed while the display window has the focus: the operator's tab acts on it. */
export interface LiveKey {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  repeat: boolean
}

export type ToDisplay =
  /** Asks a display that's already open to say so. */
  | { type: 'hello' }
  /** What the presentation needs, loaded before it's shown. */
  | { type: 'prepare'; fonts: string[]; images: string[] }
  /** Null is a black screen. */
  | { type: 'show'; layout: SlideLayout | null; fade: boolean }
  | { type: 'close' }

export type FromDisplay =
  | { type: 'ready'; fullScreen: boolean }
  | { type: 'gone' }
  | { type: 'fullScreen'; on: boolean }
  /** The browser refused; clicking the window itself always works. */
  | { type: 'fullScreenRefused' }
  | { type: 'key'; key: LiveKey }

/** Sent with a click passed on by the operator's tab. */
export const GO_FULL_SCREEN = 'wallwriting:full-screen'
/** Sent to the tab that opened the display, so a reloaded tab can reach the window again. */
export const HERE_I_AM = 'wallwriting:display'

export const channelFor = (session: string) => new BroadcastChannel(`wallwriting:live:${session}`)

export function liveKeyOf(e: KeyboardEvent): LiveKey {
  const { key, ctrlKey, metaKey, altKey, repeat } = e
  return { key, ctrlKey, metaKey, altKey, repeat }
}
