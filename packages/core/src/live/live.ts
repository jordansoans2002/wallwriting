// What's on screen while presenting, and where Next, Previous and the other
// controls go (docs/features/live-display.md, docs/tech/live-display.md).
// Slides are laid out again on every edit, so the slide on screen is a copy, and
// its place is found again among the slides as they are now.

import { isChorusLabel } from '../lyrics/sequence'
import type { SlideLayout } from '../slides/layout'
import type { PresentationSlide } from '../slides/presentation'

/** The slide on screen, as it was when it was shown. */
export interface ShownSlide {
  slide: PresentationSlide
  /** Its place among its song's slides then, from 0. */
  index: number
  /** The text of each of its song's slides then. */
  texts: string[]
  /** The songs and service slides then, in order. */
  order: string[]
}

export interface LiveState {
  /** Null before anything is shown. */
  shown: ShownSlide | null
  /** Black screen: stays until it's turned off, whatever slide is shown. */
  black: boolean
  /** Clear text: only for the slide on screen. */
  textCleared: boolean
}

export const LIVE_START: LiveState = { shown: null, black: false, textCleared: false }

type Slides = readonly PresentationSlide[]

/** Tells slides of a song apart by their text; how they look doesn't matter. */
function textOf(slide: PresentationSlide): string {
  return JSON.stringify([slide.kind, slide.layout.boxes.map((b) => [b.role, b.paragraphs])])
}

function orderOf(slides: Slides): string[] {
  return [...new Set(slides.map((s) => s.itemId))]
}

/** Shows a slide. A place outside the presentation changes nothing. */
export function showSlide(state: LiveState, slides: Slides, at: number): LiveState {
  const slide = slides[at]
  if (!slide) return state
  const start = slides.findIndex((s) => s.itemId === slide.itemId)
  return {
    ...state,
    textCleared: false,
    shown: {
      slide,
      index: at - start,
      texts: slides.filter((s) => s.itemId === slide.itemId).map(textOf),
      order: orderOf(slides),
    },
  }
}

export interface LivePlace {
  /** Where the slide on screen is now; null when it's no longer in the presentation. */
  at: number | null
  /** Where Previous goes; null at the start. */
  previous: number | null
  /** Where Next goes; null at the end. */
  next: number | null
}

/** Finds the slide on screen among the slides as they are now. */
export function placeOf(slides: Slides, shown: ShownSlide | null): LivePlace {
  const inside = (i: number) => (i >= 0 && i < slides.length ? i : null)
  const between = (next: number): LivePlace => ({
    at: null,
    previous: inside(next - 1),
    next: inside(next),
  })
  if (!shown) return { at: null, previous: null, next: inside(0) }

  const start = slides.findIndex((s) => s.itemId === shown.slide.itemId)
  if (start < 0) {
    // Its song is gone: on to the first one after it that's still here.
    const after = shown.order.slice(shown.order.indexOf(shown.slide.itemId) + 1)
    for (const id of after) {
      const next = slides.findIndex((s) => s.itemId === id)
      if (next >= 0) return between(next)
    }
    // Nothing from then is left: another presentation is open, so start it.
    const known = slides.some((s) => shown.order.includes(s.itemId))
    return between(known ? slides.length : 0)
  }

  const now = slides.filter((s) => s.itemId === shown.slide.itemId).map(textOf)
  const index = indexAfterEdit(shown.texts, now, shown.index)
  if (index.at === null) return between(start + index.next)
  const at = start + index.at
  return { at, previous: inside(at - 1), next: inside(at + 1) }
}

/** Where a song's slide is after its slides changed; `next` is what followed it if it's gone. */
function indexAfterEdit(
  before: readonly string[],
  now: readonly string[],
  index: number,
): { at: number } | { at: null; next: number } {
  const shorter = Math.min(before.length, now.length)
  let same = 0
  while (same < shorter && before[same] === now[same]) same++
  if (index < same) return { at: index }
  let sameEnd = 0
  while (sameEnd < shorter - same && before.at(-1 - sameEnd) === now.at(-1 - sameEnd)) sameEnd++
  if (index >= before.length - sameEnd) return { at: index + now.length - before.length }

  // It's in the part that changed, which is now from `same` up to `end`.
  const end = now.length - sameEnd
  if (end === same) return { at: null, next: same }
  let nearest: number | null = null
  for (let i = same; i < end; i++) {
    if (now[i] !== before[index]) continue
    if (nearest === null || Math.abs(i - index) < Math.abs(nearest - index)) nearest = i
  }
  return { at: nearest ?? Math.min(index, end - 1) }
}

/** Next (1) or previous (-1) slide. At either end, nothing changes. */
export function stepSlide(state: LiveState, slides: Slides, by: 1 | -1): LiveState {
  const { previous, next } = placeOf(slides, state.shown)
  const to = by === 1 ? next : previous
  return to === null ? state : showSlide(state, slides, to)
}

/** A song's or service slide's first slide, after any blank before it. */
export function firstSlideOf(slides: Slides, itemId: string): number | null {
  const at = slides.findIndex((s) => s.itemId === itemId && s.kind !== 'blank')
  return at < 0 ? null : at
}

/** The first slide of the next (1) or previous (-1) song or service slide. */
export function stepItem(state: LiveState, slides: Slides, by: 1 | -1): LiveState {
  const order = orderOf(slides)
  const { at, next } = placeOf(slides, state.shown)
  const itemAt = (i: number | null) => {
    const slide = i === null ? undefined : slides[i]
    return slide ? order.indexOf(slide.itemId) : order.length
  }
  let to: number
  if (at !== null) {
    to = itemAt(at) + by
  } else {
    // Between slides: its song may still be here, or be gone.
    const own = state.shown ? order.indexOf(state.shown.slide.itemId) : -1
    to = own >= 0 ? own + by : by === 1 ? itemAt(next) : itemAt(next) - 1
  }
  const id = order[to]
  const first = id === undefined ? null : firstSlideOf(slides, id)
  return first === null ? state : showSlide(state, slides, first)
}

/**
 * The slide to go to for a typed section label: a stanza number, or "c" for the
 * chorus. In that section already, its first slide; otherwise the next one in
 * the song, or else the nearest before. Null when the song has none.
 */
export function sectionSlide(
  slides: Slides,
  shown: ShownSlide | null,
  typed: string,
): number | null {
  if (!shown) return null
  const wanted = typed.trim().toLowerCase()
  const matches = (label: string | null) =>
    label !== null &&
    (wanted === 'c' ? isChorusLabel(label) : /^\d+$/.test(wanted) && label.trim() === wanted)

  const place = placeOf(slides, shown)
  const from = place.at ?? place.next ?? slides.length
  let before: number | null = null
  let after: number | null = null
  /** The section the slide on screen is in. */
  let current: number | null = null
  slides.forEach((slide, i) => {
    if (slide.itemId !== shown.slide.itemId || slide.kind !== 'lyrics' || slide.continued) return
    if (i <= from) current = i
    if (!matches(slide.label)) return
    if (i <= from) before = i
    else after ??= i
  })
  // The blank after a song isn't in its last section, but going back to it is the same.
  if (current !== null && current === before) return before
  return after ?? before
}

/** Whether the slide on screen would look different if it were shown again. */
export function needsUpdate(state: LiveState, slides: Slides): boolean {
  const { at } = placeOf(slides, state.shown)
  if (!state.shown || at === null) return false
  return looksOf(slides[at]!.layout) !== looksOf(state.shown.slide.layout)
}

function looksOf({ width, height, background, image, shapes, boxes }: SlideLayout): string {
  return JSON.stringify([width, height, background, image, shapes, boxes])
}

/** Update display: shows the same slide as it is now. Cleared text stays cleared. */
export function updateShown(state: LiveState, slides: Slides): LiveState {
  const { at } = placeOf(slides, state.shown)
  if (at === null) return state
  return { ...showSlide(state, slides, at), textCleared: state.textCleared }
}

/** What the display draws; null for a black screen. */
export function visibleLayout(state: LiveState): SlideLayout | null {
  if (!state.shown || state.black) return null
  const { layout } = state.shown.slide
  return state.textCleared ? { ...layout, shapes: [], boxes: [] } : layout
}
