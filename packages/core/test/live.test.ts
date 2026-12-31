import { describe, expect, it } from 'vitest'
import {
  layoutPresentation,
  layoutServiceSlides,
  livePlace,
  LIVE_START,
  needsUpdate,
  placeOf,
  sectionSlide,
  showAside,
  showSlide,
  slideOnScreen,
  stepItem,
  stepSlide,
  updateShown,
  visibleLayout,
  type LiveState,
  type PartialSettings,
  type Presentation,
  type ServiceSlide,
  type SongItem,
} from '../src'

function song(id: string, lyrics: string): SongItem {
  return {
    kind: 'song',
    id,
    title: `Song ${id}`,
    song: {
      id: `song-${id}`,
      titles: [],
      details: { songbooks: [] },
      settings: { repeatChorus: true },
      versions: [{ id: `v-${id}`, name: 'Kannada', type: 'script', lyrics }],
    },
    shownVersions: [`v-${id}`, null],
    stanzas: '',
  } as SongItem
}
const slidesOf = (items: SongItem[], preset: PartialSettings = {}) =>
  layoutPresentation(
    { id: 'p', name: '', items },
    { preset: { blankBetweenSongs: false, titleSlide: false, ...preset } },
  ).slides

const textAt = (state: LiveState) =>
  state.shown?.slide.layout.boxes.find((b) => b.role === 'lyrics')?.paragraphs.join('/')

const A = '[1]\nಒಂದು\n[Chorus]\nಸ್ತೋತ್ರ\n---\nಹಲ್ಲೆಲೂಯ\n[2]\nಎರಡು\n[3]\nಮೂರು'
const B = '[1]\nOne\n[2]\nTwo'
// a: 1, C, C2, 2, C, C2, 3, C, C2; b: 1, 2
const slides = slidesOf([song('a', A), song('b', B)])
const at = (i: number, from = slides) => showSlide(LIVE_START, from, i)
const where = (state: LiveState, now = slides) => placeOf(now, state.shown).at

it('has the slides these tests rely on', () => {
  expect(slides.map((s) => `${s.itemId}${s.label}${s.continued ? '+' : ''}`)).toEqual([
    ...['a1', 'aChorus', 'aChorus+', 'a2', 'aChorus', 'aChorus+', 'a3', 'aChorus', 'aChorus+'],
    ...['b1', 'b2'],
  ])
})

describe('next and previous', () => {
  it('starts at the first slide and stops at the ends', () => {
    const first = stepSlide(LIVE_START, slides, 1)
    expect(where(first)).toBe(0)
    expect(stepSlide(first, slides, -1)).toBe(first)
    const last = at(10)
    expect(stepSlide(last, slides, 1)).toBe(last)
    expect(where(stepSlide(at(8), slides, 1))).toBe(9)
  })

  it('moves between songs, skipping the blanks around them', () => {
    const blanks = slidesOf([song('a', A), song('b', B)], { blankBetweenSongs: true })
    const b = stepItem(at(3, blanks), blanks, 1)
    expect(textAt(b)).toBe('One')
    expect(stepItem(b, blanks, 1)).toBe(b)
    expect(textAt(stepItem(b, blanks, -1))).toBe('ಒಂದು')
    expect(textAt(stepItem(LIVE_START, blanks, 1))).toBe('ಒಂದು')
  })
})

describe('black screen and clear text', () => {
  it('stays black on another slide', () => {
    const next = stepSlide({ ...at(0), black: true }, slides, 1)
    expect(where(next)).toBe(1)
    expect(visibleLayout(next)).toBeNull()
  })

  it('clears only the slide on screen, and keeps its background', () => {
    const cleared = { ...at(0), textCleared: true }
    expect(visibleLayout(cleared)).toMatchObject({
      background: slides[0]!.layout.background,
      boxes: [],
      shapes: [],
    })
    expect(visibleLayout(stepSlide(cleared, slides, 1))).toEqual(slides[1]!.layout)
  })
})

describe('jumping to a section', () => {
  it('goes to the next one, or back to the nearest', () => {
    expect(sectionSlide(slides, at(0).shown, 'c')).toBe(1)
    expect(sectionSlide(slides, at(3).shown, 'C')).toBe(4)
    expect(sectionSlide(slides, at(0).shown, '3')).toBe(6)
    expect(sectionSlide(slides, at(7).shown, '1')).toBe(0)
  })

  it("goes to the start of the section it's in", () => {
    expect(sectionSlide(slides, at(5).shown, 'c')).toBe(4)
  })

  it('stays in the song, and ignores labels it lacks', () => {
    expect(sectionSlide(slides, at(9).shown, 'c')).toBeNull()
    expect(sectionSlide(slides, at(9).shown, '3')).toBeNull()
    expect(sectionSlide(slides, null, '1')).toBeNull()
  })
})

describe('edits while presenting', () => {
  it('keeps the slide on screen until Update display', () => {
    const live = at(3)
    const now = slidesOf([song('a', A.replace('ಎರಡು', 'ಎರಡನೆಯ')), song('b', B)])
    expect(textAt(live)).toBe('ಎರಡು')
    expect(where(live, now)).toBe(3)
    expect(needsUpdate(live, slides)).toBe(false)
    expect(needsUpdate(live, now)).toBe(true)
    const updated = updateShown({ ...live, textCleared: true }, now)
    expect(textAt(updated)).toBe('ಎರಡನೆಯ')
    expect(updated.textCleared).toBe(true)
    expect(needsUpdate(updated, now)).toBe(false)
  })

  it('asks for an update when only the look changes', () => {
    const now = slidesOf([song('a', A), song('b', B)], { background: '112233' })
    expect(where(at(3), now)).toBe(3)
    expect(needsUpdate(at(3), now)).toBe(true)
  })

  it('keeps its place when slides are added or removed before it', () => {
    const more = slidesOf([song('a', `[Intro]\nಆರಂಭ\n${A}`), song('b', B)])
    expect(where(at(3), more)).toBe(4)
    const fewer = slidesOf([song('a', A.replace('[1]\nಒಂದು\n', '')), song('b', B)])
    expect(fewer[where(at(6), fewer)!]!.label).toBe('3')
  })

  it('goes on to what followed a deleted slide', () => {
    const now = slidesOf([song('b', '[1]\nOne\n[2]\nTwo\n[3]\nThree')])
    const live = at(1, now)
    const without = slidesOf([song('b', '[1]\nOne\n[3]\nThree')])
    expect(placeOf(without, live.shown)).toEqual({ at: null, previous: 0, next: 1 })
    expect(needsUpdate(live, without)).toBe(false)
    expect(textAt(stepSlide(live, without, 1))).toBe('Three')
    expect(textAt(stepSlide(live, without, -1))).toBe('One')
  })

  it('goes on to the next song when its own is removed', () => {
    const three = slidesOf([song('a', A), song('b', B), song('c', '[1]\nThree')])
    const live = at(9, three)
    const without = slidesOf([song('a', A), song('c', '[1]\nThree')])
    expect(textAt(stepSlide(live, without, 1))).toBe('Three')
    expect(textAt(stepItem(live, without, 1))).toBe('Three')
    expect(textAt(stepItem(live, without, -1))).toBe('ಒಂದು')
    const onlyFirst = slidesOf([song('a', A)])
    expect(stepSlide(live, onlyFirst, 1)).toBe(live)
    expect(placeOf(onlyFirst, live.shown).previous).toBe(8)
  })

  it('starts from the first slide of another presentation', () => {
    const other = slidesOf([song('x', B), song('y', B)])
    expect(placeOf(other, at(3).shown)).toEqual({ at: null, previous: null, next: 0 })
    expect(where(stepItem(at(3), other, 1), other)).toBe(0)
  })

  it('follows its song when the songs are reordered', () => {
    const now = slidesOf([song('b', B), song('a', A)])
    expect(where(at(3), now)).toBe(5)
  })
})

describe('a service slide brought up out of turn', () => {
  const service = (name: string, details: ServiceSlide['details'] = {}): ServiceSlide => ({
    id: name,
    presetSlideId: null,
    duplicate: false,
    changed: false,
    design: {
      id: name,
      name,
      image: null,
      boxes: [
        {
          ...{ id: 'reader', name: 'Reader', x: 0.1, y: 0.1, width: 0.8, height: 0.2 },
          ...{ weekly: true, text: '', prefix: 'Read by', size: 40, colour: 'FFFFFF' },
          ...{ bold: false, italic: false, align: 'center', anchor: 'middle' },
        },
      ],
    },
    details,
    position: { after: 'a', order: 0 },
    hidden: true,
  })
  const presentation = (details?: ServiceSlide['details']): Presentation => ({
    id: 'p',
    name: '',
    items: [song('a', A), song('b', B)],
    serviceSlides: [service('reading', details)],
  })
  const services = layoutServiceSlides(presentation())

  it('is laid out even when it is hidden from the service', () => {
    expect(services.map((s) => s.itemId)).toEqual(['reading'])
    const { slides: placed } = layoutPresentation(presentation())
    expect(placed.some((s) => s.kind === 'service')).toBe(false)
  })

  it('leaves the presentation where it was', () => {
    const aside = showAside({ ...at(3), textCleared: true }, services[0]!)
    expect(slideOnScreen(aside)?.itemId).toBe('reading')
    expect(visibleLayout(aside)).toEqual(services[0]!.layout)
    expect(livePlace(aside, slides)).toEqual({ at: null, previous: 3, next: 4 })
    const next = stepSlide(aside, slides, 1)
    expect(next.aside).toBeNull()
    expect(where(next)).toBe(4)
    expect(where(stepSlide(aside, slides, -1))).toBe(3)
    expect(where(stepItem(aside, slides, 1))).toBe(9)
    expect(where(stepItem(aside, slides, -1))).toBe(0)
  })

  it('starts the presentation after it, when nothing was shown yet', () => {
    expect(where(stepSlide(showAside(LIVE_START, services[0]!), slides, 1))).toBe(0)
  })

  it('waits for Update display when a detail is filled in', () => {
    const aside = showAside(at(3), services[0]!)
    const filled = layoutServiceSlides(presentation({ reader: 'ಥಾಮಸ್' }))
    expect(needsUpdate(aside, slides, services)).toBe(false)
    expect(needsUpdate(aside, slides, filled)).toBe(true)
    const updated = updateShown(aside, slides, filled)
    expect(visibleLayout(updated)).toEqual(filled[0]!.layout)
    expect(livePlace(updated, slides).next).toBe(4)
    // Removed meanwhile: it stays on screen.
    expect(updateShown(aside, slides, [])).toEqual(aside)
    expect(needsUpdate(aside, slides, [])).toBe(false)
  })
})
