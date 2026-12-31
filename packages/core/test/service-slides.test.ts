import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildSample, SAMPLE_IMAGES, SAMPLES } from '../scripts/export-samples'
import {
  clearForNextService,
  clearServiceDetails,
  clearSongPositions,
  cropToFill,
  duplicateServiceSlide,
  isBlankPresentation,
  layoutPresentation,
  layoutServiceSlide,
  placeServiceSlide,
  presentationOrder,
  presentationPptx,
  presetFromFile,
  presetToFile,
  resetServiceSlide,
  serviceBoxText,
  serviceSlidesFrom,
  slidesAfter,
  songRemovedFromService,
  unfilledBoxes,
  unplaceServiceSlide,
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

  it('warns when wrapped text no longer fits, but not because it wraps', () => {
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

describe('cropToFill', () => {
  const image = { id: 'i', width: 1600, height: 900, focusX: 0, focusY: 0.25 }
  const rounded = (i: typeof image, width: number) =>
    Object.values(cropToFill(i, { width, height: 540 }).crop).map((n) => Number(n.toFixed(4)))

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
})

describe('positions', () => {
  const ids = (slides: ServiceSlide[], after: string | null) =>
    slidesAfter(slides, after).map((s) => s.id)

  it('places slides after a song, at the end or among those there', () => {
    let slides = [slide('x'), slide('y'), slide('z')]
    slides = placeServiceSlide(slides, 'x', 'a')
    slides = placeServiceSlide(slides, 'y', 'a')
    slides = placeServiceSlide(slides, 'z', 'a', 1)
    expect(ids(slides, 'a')).toEqual(['x', 'z', 'y'])
    slides = placeServiceSlide(slides, 'y', 'a', 0)
    expect(ids(slides, 'a')).toEqual(['y', 'x', 'z'])
    slides = unplaceServiceSlide(placeServiceSlide(slides, 'x', null), 'z')
    expect([ids(slides, null), ids(slides, 'a')]).toEqual([['x'], ['y']])
  })

  it('moves slides to the song before when theirs is removed', () => {
    const slides = [slide('x', at('b')), slide('y', at('a')), slide('z', at('b', 1))]
    expect(ids(songRemovedFromService(slides, 'b', 'a'), 'a')).toEqual(['y', 'x', 'z'])
    expect(ids(songRemovedFromService(slides, 'a', null), null)).toEqual(['y'])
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

describe('clearing, duplicating and resetting', () => {
  const filled = { details: { reader: 'Priya' } }

  it('clears songs, details, or both', () => {
    const slides = [
      slide('x', { ...at(null), ...filled }),
      slide('y', { ...at('a'), ...filled, duplicate: true }),
    ]
    expect(clearSongPositions(slides)).toEqual([slides[0], { ...slides[1]!, position: null }])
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
    expect(layoutPresentation(presentation).unplaced.map((s) => s.id)).toEqual(['notices'])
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

  it('stores a shared image once, cropped as the background', () => {
    expect(Object.keys(files).filter((n) => n.startsWith('ppt/media/'))).toEqual([
      'ppt/media/image1.png',
    ])
    expect(files['ppt/media/image1.png']).toEqual(SAMPLE_IMAGES.gradient!.data)
    // 4:3 in 16:9 loses a quarter of its height, here all from the bottom: the
    // image reaches a third of the slide's height past it.
    expect(text('ppt/slides/slide2.xml')).toContain(
      '<a:blip r:embed="rId3"/><a:srcRect/><a:stretch><a:fillRect b="-33333"/>',
    )
    expect(text('ppt/slides/_rels/slide2.xml.rels')).toContain(
      'Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"',
    )
    expect(text('[Content_Types].xml')).toContain('Extension="png" ContentType="image/png"')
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
