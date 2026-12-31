import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildSample, SAMPLE_IMAGES, SAMPLES } from '../scripts/export-samples'
import {
  arrangeServiceSlides,
  clearForNextService,
  clearServiceDetails,
  duplicateServiceSlide,
  imageScales,
  isBlankPresentation,
  movedServiceBox,
  resizedServiceBox,
  serviceBoxPlace,
  layoutPresentation,
  layoutServiceSlide,
  placeImage,
  placeToShow,
  presentationOrder,
  presentationPptx,
  presetFromFile,
  presetToFile,
  remapServicePositions,
  resetServiceSlide,
  serviceBoxText,
  serviceSlidesDiffer,
  serviceSlidesFrom,
  serviceSlidesToPreset,
  slidesAfter,
  unfilledBoxes,
  type Presentation,
  type ServiceSlide,
  type ServiceSlideDesign,
  type ServiceTextBox,
  type TextMeasurer,
} from '../src'

const box = (id: string, change: Partial<ServiceTextBox> = {}): ServiceTextBox => ({
  id,
  name: id,
  x: 0.1,
  y: 0.25,
  width: 0.5,
  height: 0.5,
  weekly: false,
  text: '',
  prefix: '',
  size: 40,
  colour: 'FFFFFF',
  bold: false,
  italic: false,
  align: 'center',
  anchor: 'middle',
  ...change,
})
const design = (id: string, boxes: ServiceTextBox[] = []): ServiceSlideDesign => ({
  id,
  name: id,
  image: null,
  boxes,
})
const slide = (id: string, change: Partial<ServiceSlide> = {}): ServiceSlide => ({
  id,
  presetSlideId: id,
  duplicate: false,
  changed: false,
  design: design(id, [box('reader', { weekly: true, prefix: 'Read by' })]),
  details: {},
  position: null,
  ...change,
})
const at = (after: string | null, order = 0) => ({ position: { after, order } })
const frame = { width: 960, height: 540, background: '101010' }
/** Every character is half its size wide. */
const measurer: TextMeasurer = { width: (text, font) => text.length * font.size * 0.5 }

const sample = SAMPLES.find((s) => s.fileName.includes('service-slides'))!
const presentation = sample.presentation

describe('details', () => {
  const text = (detail: string, prefix: string) =>
    serviceBoxText({ details: { b: detail } }, box('b', { weekly: true, prefix }))

  it('joins the prefix with a space, or on two lines when it ends with a new line', () => {
    expect(text('Elder Thomas', 'Read by')).toBe('Read by Elder Thomas')
    expect(text('Elder Thomas', 'Read by ')).toBe('Read by Elder Thomas')
    expect(text('Elder Thomas', 'Read by\n')).toBe('Read by\nElder Thomas')
    expect(text('Elder Thomas', '')).toBe('Elder Thomas')
  })

  it('hides a box that isn’t filled in, with its prefix, and lists it', () => {
    expect(text('  ', 'Read by')).toBe('')
    const s = slide('s')
    expect(layoutServiceSlide(s, frame).boxes).toEqual([])
    expect(unfilledBoxes(s).map((b) => b.name)).toEqual(['reader'])
    expect(unfilledBoxes({ ...s, details: { reader: 'Priya' } })).toEqual([])
  })
})

describe('layoutServiceSlide', () => {
  it('places boxes as shares of the slide, so they keep their places in 4:3', () => {
    const s = slide('s', { design: design('s', [box('b', { text: 'One\nTwo' })]) })
    expect(layoutServiceSlide(s, frame)).toMatchObject({
      background: '101010',
      boxes: [{ x: 96, y: 135, width: 480, height: 270, paragraphs: ['One', 'Two'] }],
    })
    expect(layoutServiceSlide(s, { ...frame, width: 720 }).boxes[0]).toMatchObject({
      x: 72,
      width: 360,
      size: 40,
    })
  })

  it('takes the font and line spacing from the script unless the box sets them', () => {
    const of = (change: Partial<ServiceTextBox>) =>
      layoutServiceSlide(slide('s', { design: design('s', [box('b', change)]) }), frame).boxes[0]
    expect(of({ text: 'ಸ್ವಾಗತ' })).toMatchObject({
      font: 'Noto Sans Kannada',
      lang: 'kn-IN',
      lineSpacing: 52,
    })
    expect(of({ text: 'ಸ್ವಾಗತ', font: 'Anek Kannada', lineSpacing: 1 })).toMatchObject({
      font: 'Anek Kannada',
      lang: 'kn-IN',
      lineSpacing: 40,
    })
  })

  // 7 lines of 48 points: 336, in a box 270 high from 135 down.
  const long = 'word '.repeat(35)
  it('grows a box to fit its text, away from the side it’s aligned to', () => {
    const of = (change: Partial<ServiceTextBox>) => {
      const s = slide('s', { design: design('s', [box('b', { text: long, ...change })]) })
      const { boxes, warnings } = layoutServiceSlide(s, frame, measurer)
      return [boxes[0]!.y, boxes[0]!.height, warnings.length]
    }
    expect(of({ anchor: 'top' })).toEqual([135, 336, 0])
    expect(of({ anchor: 'middle' })).toEqual([102, 336, 0])
    expect(of({ anchor: 'bottom' })).toEqual([69, 336, 0])
    // Kept on the slide.
    expect(of({ anchor: 'top', y: 0.5 })).toEqual([204, 336, 0])
    expect(of({ text: 'short' })).toEqual([135, 270, 0])
  })

  it('moves a grown box keeping its own height, and doesn’t shrink it below its text', () => {
    const s = slide('s')
    for (const anchor of ['top', 'middle', 'bottom'] as const) {
      const b = box('b', { text: long, anchor })
      const place = { ...serviceBoxPlace(s, b, frame, measurer), x: 0.2, y: 0.05 }
      const moved = movedServiceBox(b, place)
      expect(moved.height).toBe(0.5)
      expect(serviceBoxPlace(s, moved, frame, measurer).y).toBeCloseTo(0.05)
    }
    const b = box('b', { text: long, anchor: 'top' })
    const bottom = { x: 0.1, y: 0.25, width: 0.5, height: 0.2 }
    const edges = { x: null, y: 'bottom' as const }
    const resized = resizedServiceBox(s, b, bottom, edges, frame, measurer)
    expect(resized.y).toBe(0.25)
    expect(resized.height).toBeCloseTo(336 / 540)
    // Dragging the top edge down stops there too, with the bottom in place.
    const top = { ...bottom, y: 0.7, height: 0.2 }
    const fromTop = resizedServiceBox(s, b, top, { x: null, y: 'top' }, frame, measurer)
    expect(fromTop.y + fromTop.height).toBeCloseTo(0.9)
    // A side only: its own height stays.
    const side = { ...bottom, width: 0.8 }
    expect(resizedServiceBox(s, b, side, { x: 'right', y: null }, frame, measurer)).toMatchObject({
      width: 0.8,
      height: 0.5,
    })
  })

  it('warns when wrapped text is taller than the slide, but not because it wraps', () => {
    const of = (words: number) =>
      layoutServiceSlide(
        slide('s', { design: design('s', [box('b', { text: 'word '.repeat(words) })]) }),
        frame,
        measurer,
      ).warnings
    expect(of(10)).toEqual([])
    expect(of(60)).toEqual(['too-tall'])
  })
})

describe('placeImage', () => {
  const image = { id: 'i', width: 1600, height: 900, focusX: 0, focusY: 0.25 }
  const rounded = (i: typeof image, width: number) =>
    Object.values(placeImage(i, { width, height: 540 }).crop).map((n) => Number(n.toFixed(4)))

  it('crops nothing when the shapes match', () => {
    expect(rounded(image, 960)).toEqual([0, 0, 0, 0])
  })
  it('crops the sides of a wide image, keeping the part chosen', () => {
    expect(rounded(image, 720)).toEqual([0, 0, 0.25, 0])
    expect(rounded({ ...image, focusX: 1 }, 720)).toEqual([0.25, 0, 0, 0])
  })
  it('crops the top and bottom of a tall image', () => {
    expect(rounded({ ...image, width: 1000, height: 1125 }, 960)).toEqual([0, 0.125, 0, 0.375])
  })

  // As tall as it's wide, on a slide of 960 × 540.
  const square = { ...image, width: 1000, height: 1000, focusX: 0.5, focusY: 0.5 }
  it('shows the whole image at its smallest, with the background beside it', () => {
    const { min } = imageScales(square, frame)
    expect(min).toBeCloseTo(540 / 960)
    // Smaller than that isn't possible.
    for (const scale of [min, 0.1]) {
      const placed = placeImage({ ...square, scale }, frame)
      expect([placed.x, placed.y, placed.width, placed.height].map(Math.round)).toEqual([
        210, 0, 540, 540,
      ])
      for (const cropped of Object.values(placed.crop)) expect(cropped).toBeCloseTo(0)
    }
    expect(placeImage({ ...square, scale: min, focusX: 1 }, frame).x).toBeCloseTo(420)
  })
  it('crops all sides when enlarged', () => {
    const placed = placeImage({ ...square, scale: 2 }, frame)
    expect(placed).toMatchObject({ x: 0, y: 0, width: 960, height: 540 })
    expect(placed.crop.left).toBeCloseTo(0.25)
    expect(placed.crop.right).toBeCloseTo(0.25)
    expect(placed.crop.top).toBeCloseTo(0.359375)
  })
})

describe('positions', () => {
  const ids = (slides: ServiceSlide[], after: string | null) =>
    slidesAfter(slides, after).map((s) => s.id)

  it('takes the places in the list, with several slides between two songs', () => {
    const slides = [slide('x', at(null)), slide('y'), slide('z'), slide('w')]
    const arranged = arrangeServiceSlides(slides, ['a', 'z', 'x', 'b', 'w'])
    expect([ids(arranged, null), ids(arranged, 'a'), ids(arranged, 'b')]).toEqual([
      [],
      ['z', 'x'],
      ['w'],
    ])
    // Not in the list: left out, and keeps its place among the preset's slides.
    expect(arranged.map((s) => s.id)).toEqual(['z', 'y', 'x', 'w'])
    expect(arranged[1]!.hidden).toBe(true)
  })

  it('takes a slide out of the order, and keeps the unplaced ones in theirs', () => {
    const slides = [slide('x', at('a')), slide('y'), slide('z', { hidden: true })]
    const arranged = arrangeServiceSlides(slides, ['a'], ['z', 'x', 'y'])
    expect(arranged).toEqual([slide('z'), slide('x'), slide('y')])
    expect(presentationOrder({ items: [], serviceSlides: arranged }).unplaced).toEqual(arranged)
  })

  it('remembers a hidden slide’s place, unless its song is gone', () => {
    const slides = [slide('x', at('a')), slide('y', at('a', 1)), slide('z', at('b'))]
    const hidden = arrangeServiceSlides(slides, ['a', 'x', 'b', 'z'])[1]!
    expect(hidden).toMatchObject({ hidden: true, ...at('a', 1) })
    const place = (ids: string[]) => placeToShow(hidden, ids, new Set(['a', 'b']))
    expect(place(['a', 'x', 'b', 'z'])).toBe(2)
    expect(place(['b', 'a'])).toBe(2)
    expect(place(['b', 'x', 'z'])).toBeNull()
    expect(placeToShow(slide('w', { hidden: true }), ['a'], new Set(['a']))).toBeNull()
    const back = arrangeServiceSlides([...slides.slice(0, 1), hidden, slides[2]!], ['a', 'x', 'y'])
    expect(back[1]).toEqual(slides[1])
  })

  it('starts a preset’s slides in order, not placed and not hidden', () => {
    let n = 0
    const designs = [design('Welcome'), design('Reading')]
    const slides = serviceSlidesFrom(designs, () => `s${n++}`)
    const { unplaced, hidden } = presentationOrder({ items: [], serviceSlides: slides })
    expect(unplaced.map((s) => s.id)).toEqual(['s0', 's1'])
    expect(hidden).toEqual([])
  })

  it('orders slides among the songs, following a song that moved', () => {
    const [a, b, c] = presentation.items
    const order = (items: Presentation['items']) =>
      presentationOrder({ ...presentation, items }).ordered.map((o) =>
        o.kind === 'song' ? o.item.id : o.slide.id,
      )
    expect(order([a!, b!, c!])).toEqual(['welcome', 'a', 'reading', 'reading-2', 'b', 'c'])
    expect(order([b!, a!, c!])).toEqual(['welcome', 'b', 'a', 'reading', 'reading-2', 'c'])
  })

  it('treats a slide after a song that isn’t there as unplaced', () => {
    const { ordered, unplaced } = presentationOrder({
      items: [],
      serviceSlides: [slide('x', at('gone'))],
    })
    expect(ordered).toEqual([])
    expect(unplaced.map((s) => s.id)).toEqual(['x'])
  })
})

describe('copying', () => {
  it('keeps positions when a copied presentation’s songs get new ids', () => {
    const copy = remapServicePositions(
      [slide('x', at('a')), slide('y', at(null)), slide('z')],
      new Map([['a', 'a2']]),
    )
    expect(copy.map((s) => s.position?.after)).toEqual(['a2', null, undefined])
  })
})

describe('saving slides to a preset', () => {
  let n = 0
  const newId = () => `new${++n}`

  it('saves changed, added and duplicated slides, which then match the preset', () => {
    const preset = [{ ...slide('x').design, name: 'Newer' }, slide('y').design]
    const slides = [
      slide('x', { details: { reader: 'Priya' } }),
      slide('y', { changed: true, design: { ...slide('y').design, name: 'Renamed' } }),
      slide('y2', { presetSlideId: 'y', duplicate: true, design: design('y', []) }),
      slide('added', { presetSlideId: null }),
    ]
    expect(serviceSlidesDiffer(slides, preset)).toBe(true)
    const saved = serviceSlidesToPreset(slides, preset, newId)
    // x wasn't changed here, so the preset's newer design isn't lost.
    expect(saved.designs.map((d) => d.name)).toEqual(['Newer', 'Renamed', 'y', 'added'])
    expect(new Set(saved.designs.map((d) => d.id)).size).toBe(4)
    expect(serviceSlidesDiffer(saved.slides, saved.designs)).toBe(false)
    expect(saved.slides[0]!.details).toEqual({ reader: 'Priya' })
  })

  it('sees a removed or moved slide as a difference', () => {
    const preset = [slide('x').design, slide('y').design]
    expect(serviceSlidesDiffer([slide('x'), slide('y')], preset)).toBe(false)
    expect(serviceSlidesDiffer([slide('x')], preset)).toBe(true)
    expect(serviceSlidesDiffer([slide('y'), slide('x')], preset)).toBe(true)
  })
})

describe('clearing, duplicating and resetting', () => {
  const filled = { details: { reader: 'Priya' } }

  it('clears details, or gets ready for the next service', () => {
    const slides = [
      slide('x', { ...at(null), ...filled, hidden: true }),
      slide('y', { ...at('a'), ...filled, duplicate: true }),
    ]
    expect(clearServiceDetails(slides).map((s) => [s.details, s.position])).toEqual([
      [{}, slides[0]!.position],
      [{}, slides[1]!.position],
    ])
    expect(clearForNextService(slides)).toEqual([slide('x')])
  })

  it('duplicates the design after the slide, numbered, without its details or position', () => {
    let slides = [slide('Reading', { ...at('a'), ...filled }), slide('Sermon')]
    slides = duplicateServiceSlide(slides, 'Reading', 'copy')
    slides = duplicateServiceSlide(slides, 'copy', 'copy2')
    expect(slides.map((s) => s.design.name)).toEqual([
      'Reading',
      'Reading 2',
      'Reading 3',
      'Sermon',
    ])
    expect(slides[1]).toMatchObject({ id: 'copy', duplicate: true, details: {}, position: null })
    expect(slides[1]!.design.boxes[0]).not.toBe(slides[0]!.design.boxes[0])
  })

  it('resets the design and keeps the details, and a duplicate’s name', () => {
    const changed = slide('x', { ...filled, ...at('a'), changed: true, design: design('Other') })
    const preset = slide('x').design
    expect(resetServiceSlide(changed, preset)).toEqual(slide('x', { ...filled, ...at('a') }))
    expect(resetServiceSlide({ ...changed, duplicate: true }, preset).design.name).toBe('Other')
  })

  it('counts a presentation as blank until something is done with its slides', () => {
    const [fresh] = serviceSlidesFrom([slide('x').design], () => 'new')
    const blank = (s: ServiceSlide) =>
      isBlankPresentation({ id: 'p', name: '', items: [], serviceSlides: [s] })
    expect(blank(fresh!)).toBe(true)
    expect(blank({ ...fresh!, ...filled })).toBe(false)
    expect(blank({ ...fresh!, hidden: true })).toBe(false)
    expect(blank({ ...fresh!, ...at(null) })).toBe(false)
    expect(blank({ ...fresh!, changed: true })).toBe(false)
    expect(blank({ ...fresh!, presetSlideId: null })).toBe(false)
  })
})

describe('exporting', () => {
  const kinds = (options = {}) =>
    layoutPresentation(presentation, options)
      .slides.filter((s) => s.kind !== 'lyrics')
      .map((s) => `${s.itemId}:${s.kind}`)

  it('shows slides in their places, with no blank between two in a row', () => {
    expect(kinds()).toEqual([
      'welcome:blank',
      'welcome:service',
      'welcome:blank',
      'a:title',
      'a:blank',
      'reading:service',
      'reading-2:service',
      'reading-2:blank',
      'b:title',
      'b:blank',
      'c:title',
      'c:blank',
    ])
    expect(presentationOrder(presentation).hidden.map((s) => s.id)).toEqual(['notices'])
  })

  it('puts slides that aren’t placed at the end, except while presenting', () => {
    const { items } = presentation
    const p = { ...presentation, serviceSlides: [slide('x'), slide('y'), slide('z', at(null))] }
    const services = (options = {}) =>
      layoutPresentation(p, options).slides.flatMap((s) => (s.kind === 'service' ? [s.itemId] : []))
    expect(services()).toEqual(['z', 'x', 'y'])
    expect(
      layoutPresentation(p)
        .groups.slice(-2)
        .map((g) => g.id),
    ).toEqual(['x', 'y'])
    expect(services({ placedOnly: true })).toEqual(['z'])
    expect(layoutPresentation(p, { placedOnly: true }).groups).toHaveLength(items.length + 1)
  })

  it('has only the songs when slides are off, or for one song', () => {
    const service = (options: object) => kinds(options).filter((k) => k.endsWith(':service'))
    expect(service({ serviceSlides: false })).toEqual([])
    expect(service({ onlyItemId: 'a' })).toEqual([])
  })

  const files = unzipSync(buildSample(sample, new Date('2026-01-01T00:00:00Z')))
  const text = (name: string) => strFromU8(files[name]!)

  it('gives each slide its own section, and names it in the notes', () => {
    const names = [...text('ppt/presentation.xml').matchAll(/<p14:section name="([^"]+)"/g)]
    expect(names.map((m) => m[1])).toEqual([
      'Welcome',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು',
      'Scripture reading',
      'Scripture reading 2',
      'यीशु मेरी ज्योति',
      'Jesus is my light',
    ])
    const note = (n: number) => /<a:t>(.*?)<\/a:t>/.exec(text(`ppt/notesSlides/notesSlide${n}.xml`))
    expect(note(1)![1]).toBe('Next: Welcome')
    expect(note(2)![1]).toBe('Welcome')
    expect(note(4)![1]).toBe('ಯೇಸು ನನ್ನ ಬೆಳಕು · Song 1 of 3')
  })

  it('stores a shared image once, cropped behind the text', () => {
    expect(Object.keys(files).filter((n) => n.startsWith('ppt/media/'))).toEqual([
      'ppt/media/image1.png',
    ])
    expect(files['ppt/media/image1.png']).toEqual(SAMPLE_IMAGES.gradient!.data)
    // 4:3 in 16:9 loses a quarter of its height, here all from the bottom.
    expect(text('ppt/slides/slide2.xml')).toContain(
      '<a:blip r:embed="rId3"/><a:srcRect b="25000"/>',
    )
    expect(text('ppt/slides/_rels/slide2.xml.rels')).toContain(
      'Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"',
    )
    expect(text('[Content_Types].xml')).toContain('Extension="png" ContentType="image/png"')
  })

  it('puts an image smaller than the slide in its place, uncropped', () => {
    const slides = Object.keys(files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    const smaller = slides.map(text).filter((xml) => xml.includes('<a:srcRect/>'))
    expect(smaller).toHaveLength(1)
    // 720 of the 960 points across, in the middle.
    expect(smaller[0]).toContain('<a:off x="1524000" y="0"/><a:ext cx="9144000" cy="6858000"/>')
  })

  it('refuses to export without an image it needs', () => {
    expect(() => presentationPptx(layoutPresentation(presentation))).toThrow(
      'Image "gradient" wasn\'t given',
    )
  })
})

describe('preset files', () => {
  const image = { id: 'i', width: 1600, height: 900, focusX: 0.5, focusY: 0.5 }
  const slides = [
    { ...design('Welcome', [box('b', { text: 'Welcome' })]), image },
    design('Reading', [box('b', { weekly: true, prefix: 'Read by\n', font: 'Noto Serif' })]),
  ]
  const preset = { id: 'p', name: 'Evening', settings: {}, formatVersion: 1, serviceSlides: slides }
  const jpeg = { type: 'image/jpeg' as const, data: '/9j/4AAQ' }

  it('includes the slides and only the images they use, and reads them back', () => {
    const file = presetToFile(preset, { i: jpeg, unused: jpeg })
    expect(presetFromFile(file)).toMatchObject({
      ok: true,
      serviceSlides: slides,
      images: { i: jpeg },
      damagedSlides: 0,
    })
    expect(file).not.toContain('unused')
  })

  it('keeps what it can of a damaged file, and counts the rest', () => {
    const file = JSON.parse(presetToFile(preset, { i: jpeg })) as {
      serviceSlides: unknown[]
      images: Record<string, unknown>
    }
    file.serviceSlides.push({ id: 'bad' }, slides[1])
    file.images.i = { type: 'image/svg+xml', data: jpeg.data }
    const result = presetFromFile(JSON.stringify(file))
    expect(result).toMatchObject({ ok: true, damagedSlides: 3, images: {} })
    if (result.ok) expect(result.serviceSlides.map((s) => s.image)).toEqual([null, null])
  })
})
