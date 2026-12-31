// Service slides (docs/features/service-slides.md): slides for the parts of a
// service that aren't songs. A preset keeps each slide's design; a presentation
// keeps its own copy of the designs, with that week's details and positions.
// The functions here return new lists and leave the ones given as they were.

import { z } from 'zod'
import type { Presentation, SongItem } from './presentation'

const share = z.number().min(0).max(1)
const colour = z.string().regex(/^[0-9A-Fa-f]{6}$/, 'six hex digits')

const textBoxSchema = z.object({
  id: z.string().min(1),
  /** Labels the box in the Slides panel and in warnings; never on the slide. */
  name: z.string(),
  /** Place and size as shares of the slide, so they hold when the aspect ratio changes. */
  x: share,
  y: share,
  width: share,
  height: share,
  /** Changes each week: its text is the presentation's detail, not `text`. */
  weekly: z.boolean(),
  /** What it says, when it doesn't change each week. */
  text: z.string(),
  /** Shown before the detail, e.g. "Read by". */
  prefix: z.string(),
  /** The default for the text's script when unset, as for `lineSpacing`. */
  font: z.string().min(1).optional(),
  /** Points. */
  size: z.number().min(1).max(400),
  /** A multiple of the font size, e.g. 1.2. */
  lineSpacing: z.number().min(0.5).max(5).optional(),
  colour,
  bold: z.boolean(),
  italic: z.boolean(),
  align: z.enum(['left', 'center', 'right']),
  anchor: z.enum(['top', 'middle', 'bottom']),
})

const imageSchema = z.object({
  /** Where the platform keeps the image. Slides can share one. */
  id: z.string().min(1),
  /** The image's size in pixels. */
  width: z.number().positive(),
  height: z.number().positive(),
  /** Where it sits when it's larger or smaller than the slide: 0 lines up the left or top edges, 1 the right or bottom. */
  focusX: share,
  focusY: share,
  /** Its size: 1, when unset, just fills the slide; smaller leaves the background colour showing. */
  scale: z.number().positive().max(10).optional(),
})

const designSchema = z.object({
  id: z.string().min(1),
  /** Shown in lists and the export popup; never on the slide. */
  name: z.string(),
  /** Fills the slide; null for the preset's background colour. */
  image: imageSchema.nullable(),
  boxes: z.array(textBoxSchema),
})

/** Drops the `undefined` zod adds to optional fields, which are left out instead. */
type Exact<T> = { [K in keyof T]: Exclude<T[K], undefined> }

export type ServiceTextBox = Exact<z.infer<typeof textBoxSchema>>
export type ServiceImage = Exact<z.infer<typeof imageSchema>>
/** How a slide looks: what a preset keeps. */
export interface ServiceSlideDesign {
  id: string
  name: string
  image: ServiceImage | null
  boxes: ServiceTextBox[]
}

/** A slide's place among the songs. */
export interface ServicePosition {
  /** The song it follows; null for the start of the presentation. */
  after: string | null
  /** Its place among the slides that follow the same song, from 0. */
  order: number
}

/** A slide in a presentation. */
export interface ServiceSlide {
  id: string
  /** The preset slide it was copied from; null for one added in this presentation. */
  presetSlideId: string | null
  /** A second use of a slide in this presentation; goes with Clear songs and details. */
  duplicate: boolean
  /** Whether this presentation changed the design from the preset's. */
  changed: boolean
  design: ServiceSlideDesign
  /** This week's text, by box id, for the boxes that change each week. */
  details: Record<string, string>
  /** Where it comes among the songs; null until the user places it. */
  position: ServicePosition | null
  /** Left out of this service. It keeps its position, to go back to when it's shown again. */
  hidden?: boolean
}

/** A copy that shares nothing with the design given (which may be a Vue proxy). */
function copyDesign(design: ServiceSlideDesign): ServiceSlideDesign {
  return {
    ...design,
    image: design.image && { ...design.image },
    boxes: design.boxes.map((b) => ({ ...b })),
  }
}

/** Checks a design read from a file; null if it isn't one. */
export function readServiceSlideDesign(data: unknown): ServiceSlideDesign | null {
  const read = designSchema.safeParse(data)
  if (!read.success) return null
  const ids = new Set(read.data.boxes.map((b) => b.id))
  return ids.size === read.data.boxes.length ? (read.data as ServiceSlideDesign) : null
}

/** A preset's slides, copied into a presentation: nothing filled in, and not placed. */
export function serviceSlidesFrom(
  designs: readonly ServiceSlideDesign[],
  newId: () => string,
): ServiceSlide[] {
  return designs.map((design) => ({
    id: newId(),
    presetSlideId: design.id,
    duplicate: false,
    changed: false,
    design: copyDesign(design),
    details: {},
    position: null,
  }))
}

/**
 * What a box says: its prefix and detail together, or its own text. Empty for a
 * box that changes each week and isn't filled in, so its prefix never shows alone.
 */
export function serviceBoxText(slide: Pick<ServiceSlide, 'details'>, box: ServiceTextBox): string {
  if (!box.weekly) return box.text
  const detail = slide.details[box.id] ?? ''
  if (!detail.trim()) return ''
  if (!box.prefix.trim()) return detail
  // A space between, unless the prefix brings its own or ends with a new line.
  return /\s$/.test(box.prefix) ? box.prefix + detail : `${box.prefix} ${detail}`
}

/** The boxes that change each week and aren't filled in. */
export function unfilledBoxes(slide: Pick<ServiceSlide, 'design' | 'details'>): ServiceTextBox[] {
  return slide.design.boxes.filter((b) => b.weekly && !slide.details[b.id]?.trim())
}

/** Something the user made in this presentation, which the preset can't bring back. */
export function hasServiceWork(slide: ServiceSlide): boolean {
  return (
    slide.presetSlideId === null ||
    slide.duplicate ||
    slide.changed ||
    // A preset's slides begin shown, but not placed.
    isSlideHidden(slide) ||
    slide.position !== null ||
    slide.design.boxes.some((b) => b.weekly && !!slide.details[b.id]?.trim())
  )
}

/** Whether a slide is left out of this service. */
export function isSlideHidden(slide: Pick<ServiceSlide, 'hidden'>): boolean {
  return !!slide.hidden
}

/** A slide in its place in the service, or not placed. */
function shownAt(slide: ServiceSlide, position: ServicePosition | null): ServiceSlide {
  const shown = { ...slide, position }
  delete shown.hidden
  return shown
}

/** The slides shown after a song (null: at the start), in order. */
export function slidesAfter(slides: readonly ServiceSlide[], songId: string | null) {
  return slides
    .filter((s) => !isSlideHidden(s) && s.position && s.position.after === songId)
    .sort((a, b) => a.position!.order - b.position!.order)
}

/**
 * Gives slides the places they have in a list of songs and slides, by id, and
 * takes those in `unplaced` out of the order. Slides in neither are hidden, and
 * remember where they were. The slides themselves are put in the same order, so
 * Update "…" keeps it for next time.
 */
export function arrangeServiceSlides(
  slides: readonly ServiceSlide[],
  ids: readonly string[],
  unplaced: readonly string[] = [],
): ServiceSlide[] {
  const byId = new Map(slides.map((s) => [s.id, s]))
  const inOrder: ServiceSlide[] = []
  let after: string | null = null
  let order = 0
  for (const id of ids) {
    const slide = byId.get(id)
    if (slide) {
      inOrder.push(shownAt(slide, { after, order: order++ }))
    } else {
      after = id
      order = 0
    }
  }
  for (const id of unplaced) {
    const slide = byId.get(id)
    if (slide) inOrder.push(shownAt(slide, null))
  }
  const shown = new Set(inOrder.map((s) => s.id))
  let next = 0
  return slides.map((s) => (shown.has(s.id) ? inOrder[next++]! : { ...s, hidden: true }))
}

/**
 * Where a hidden slide goes back to in a list of songs and placed slides, by id;
 * null when it wasn't placed, or the song it followed is gone.
 */
export function placeToShow(
  slide: ServiceSlide,
  ids: readonly string[],
  songIds: ReadonlySet<string>,
): number | null {
  if (!slide.position) return null
  const { after, order } = slide.position
  const song = after === null ? -1 : ids.indexOf(after)
  if (after !== null && song < 0) return null
  let at = song + 1
  while (at < ids.length && at <= song + order && !songIds.has(ids[at]!)) at++
  return at
}

/** Empties every box that changes each week; prefixes and other boxes stay. */
export function clearServiceDetails(slides: readonly ServiceSlide[]): ServiceSlide[] {
  return slides.map((s) => ({ ...s, details: {} }))
}

/** Ready for the next service: no details or duplicates, and no slide hidden or placed. */
export function clearForNextService(slides: readonly ServiceSlide[]): ServiceSlide[] {
  return slides.filter((s) => !s.duplicate).map((s) => ({ ...shownAt(s, null), details: {} }))
}

/** Adds a second use of a slide after it: the same design, not filled in or placed. */
export function duplicateServiceSlide(
  slides: readonly ServiceSlide[],
  id: string,
  newId: string,
): ServiceSlide[] {
  const at = slides.findIndex((s) => s.id === id)
  const slide = slides[at]
  if (!slide) return [...slides]
  const names = new Set(slides.map((s) => s.design.name))
  // A copy of "Reading 2" is "Reading 3", when there's a "Reading".
  const base = slide.design.name.replace(/ \d+$/, '')
  const stem = names.has(base) ? base : slide.design.name
  let n = 2
  while (names.has(`${stem} ${n}`)) n++
  const copy: ServiceSlide = {
    ...slide,
    id: newId,
    duplicate: true,
    design: { ...copyDesign(slide.design), name: `${stem} ${n}` },
    details: {},
    position: null,
  }
  delete copy.hidden
  return [...slides.slice(0, at + 1), copy, ...slides.slice(at + 1)]
}

/** Undoes this presentation's changes to a slide's design; its details and position stay. */
export function resetServiceSlide(slide: ServiceSlide, preset: ServiceSlideDesign): ServiceSlide {
  const design = copyDesign(preset)
  // A duplicate keeps its own name, or it couldn't be told from the first.
  if (slide.duplicate) design.name = slide.design.name
  return { ...slide, design, changed: false }
}

/** A song or a service slide, in the order they're shown. */
export type OrderedItem =
  { kind: 'song'; item: SongItem } | { kind: 'service'; slide: ServiceSlide }

/**
 * The songs with the placed slides among them; the slides the user hasn't
 * placed; and the ones hidden from this service.
 */
export function presentationOrder(presentation: Pick<Presentation, 'items' | 'serviceSlides'>): {
  ordered: OrderedItem[]
  unplaced: ServiceSlide[]
  hidden: ServiceSlide[]
} {
  const slides = presentation.serviceSlides ?? []
  const after = (songId: string | null) =>
    slidesAfter(slides, songId).map((slide): OrderedItem => ({ kind: 'service', slide }))
  const ordered = [
    ...after(null),
    ...presentation.items.flatMap((item): OrderedItem[] => [
      { kind: 'song', item },
      ...after(item.id),
    ]),
  ]
  const placed = new Set(ordered.flatMap((o) => (o.kind === 'service' ? [o.slide.id] : [])))
  return {
    ordered,
    unplaced: slides.filter((s) => !placed.has(s.id) && !isSlideHidden(s)),
    hidden: slides.filter(isSlideHidden),
  }
}

/** Songs got new ids (a copied presentation): positions follow them. */
export function remapServicePositions(
  slides: readonly ServiceSlide[],
  newIds: ReadonlyMap<string, string>,
): ServiceSlide[] {
  return slides.map((s) => {
    const after = s.position?.after
    const to = after == null ? undefined : newIds.get(after)
    return s.position && to !== undefined ? { ...s, position: { ...s.position, after: to } } : s
  })
}

/** Whether updating the preset would change its slides. */
export function serviceSlidesDiffer(
  slides: readonly ServiceSlide[],
  preset: readonly ServiceSlideDesign[],
): boolean {
  return (
    slides.length !== preset.length ||
    slides.some((s, i) => s.changed || s.duplicate || s.presetSlideId !== preset[i]!.id)
  )
}

/**
 * Saves a presentation's slides to a preset, duplicates included: the designs
 * for the preset, and the slides now matching it. A slide this presentation
 * didn't change keeps the preset's design, which may be newer than its copy.
 */
export function serviceSlidesToPreset(
  slides: readonly ServiceSlide[],
  preset: readonly ServiceSlideDesign[],
  newId: () => string,
): { designs: ServiceSlideDesign[]; slides: ServiceSlide[] } {
  const saved = slides.map((s): ServiceSlide => {
    const own = s.presetSlideId !== null && !s.duplicate
    const current = own && !s.changed ? preset.find((d) => d.id === s.presetSlideId) : undefined
    const design = copyDesign(current ?? s.design)
    design.id = own ? s.presetSlideId! : newId()
    return { ...s, design, presetSlideId: design.id, duplicate: false, changed: false }
  })
  return { designs: saved.map((s) => copyDesign(s.design)), slides: saved }
}
