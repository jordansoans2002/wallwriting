// The keyboard while presenting (docs/features/live-display.md#controls).
// Clickers send Page Up, Page Down, and B or a full stop for a black screen.
import type { LiveKey } from './live-channel'

export type LiveAction =
  | { do: 'slide'; by: 1 | -1 }
  /** The next or previous song or service slide. */
  | { do: 'item'; by: 1 | -1 }
  | { do: 'black' }
  /** A digit of a stanza number, or "c" for the chorus. */
  | { do: 'section'; typed: string }

const STEPS: Record<string, 1 | -1> = {
  ArrowRight: 1,
  ArrowDown: 1,
  PageDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
  PageUp: -1,
}

export function liveActionFor(e: LiveKey): LiveAction | null {
  // A key held down would run through the slides.
  if (e.repeat || e.altKey) return null
  if (e.ctrlKey || e.metaKey) {
    // Cmd too: macOS keeps Ctrl + ↑ / ↓ for itself.
    if (e.key === 'ArrowDown') return { do: 'item', by: 1 }
    if (e.key === 'ArrowUp') return { do: 'item', by: -1 }
    return null
  }
  const by = STEPS[e.key]
  if (by) return { do: 'slide', by }
  const key = e.key.toLowerCase()
  if (key === 'b' || key === '.') return { do: 'black' }
  if (key === 'c' || /^[0-9]$/.test(key)) return { do: 'section', typed: key }
  return null
}

/** Text boxes: keys typed there are text. */
const TEXT = 'input, textarea, select, [contenteditable="true"]'
/** Menus, dialogs and controls that use the arrow keys or letters themselves. */
const OWN_KEYS =
  '[role="dialog"], [role="menu"], [role="listbox"], [role="separator"], [role="slider"], [role="radiogroup"]'

export function isTextBox(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TEXT) !== null
}
export function usesKeysItself(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(OWN_KEYS) !== null
}
