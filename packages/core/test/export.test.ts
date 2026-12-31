import { XMLValidator } from 'fast-xml-parser'
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildSample, SAMPLES } from '../scripts/export-samples'
import { fontsUsed, layoutPresentation, writePptx, type PptxDocument } from '../src'

const [service, lowerThird, single] = SAMPLES
const CREATED = new Date('2026-01-01T00:00:00Z')

const kinds = (laid: ReturnType<typeof layoutPresentation>) =>
  laid.slides.map((s) => `${s.itemId}:${s.kind}`)

function parts(bytes: Uint8Array): Record<string, string> {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes))
      .filter(([name]) => !name.endsWith('.fntdata') && !name.startsWith('ppt/media/'))
      .map(([name, data]) => [name, strFromU8(data)]),
  )
}
const notesOf = (files: Record<string, string>) =>
  Object.keys(files)
    .filter((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n))
    .sort((a, b) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0]))
    .map((n) => /<a:t>(.*?)<\/a:t>/.exec(files[n]!)![1])

describe('layoutPresentation', () => {
  it('puts blanks at the start, between songs and at the end', () => {
    const laid = layoutPresentation(service!.presentation)
    expect(kinds(laid)).toEqual([
      'a:blank',
      'a:title',
      ...Array<string>(4).fill('a:lyrics'),
      'a:blank',
      'b:title',
      ...Array<string>(3).fill('b:lyrics'),
      'b:blank',
      'c:title',
      ...Array<string>(3).fill('c:lyrics'),
      'c:blank',
    ])
  })

  it('leaves out blanks when the setting is off', () => {
    const p = service!.presentation
    const laid = layoutPresentation(p, { preset: { blankBetweenSongs: false } })
    expect(laid.slides.some((s) => s.kind === 'blank')).toBe(false)
  })

  it('exports one song without blanks', () => {
    const laid = layoutPresentation(service!.presentation, { onlyItemId: 'b' })
    expect(kinds(laid)).toEqual(['b:title', 'b:lyrics', 'b:lyrics', 'b:lyrics'])
  })

  it('leaves out songs with nothing to show, and says why', () => {
    const [a, b, c] = service!.presentation.items
    const laid = layoutPresentation({
      ...service!.presentation,
      items: [
        { ...a!, shownVersions: [null, null] },
        { ...b!, title: ' ', song: { ...b!.song, titles: [], versions: [] } },
        c!,
      ],
    })
    expect(laid.leftOut.map((l) => [l.item.id, l.reason])).toEqual([
      ['a', 'no-versions'],
      ['b', 'empty'],
    ])
    expect(laid.songs.map((s) => s.item.id)).toEqual(['c'])
    expect(kinds(laid)[0]).toBe('c:blank')
  })

  it('has no slides when every song is left out', () => {
    expect(layoutPresentation({ id: 'x', name: '', items: [] }).slides).toEqual([])
  })

  it('gives every slide the presentation’s size', () => {
    const [a, ...rest] = service!.presentation.items
    const laid = layoutPresentation({
      ...service!.presentation,
      items: [{ ...a!, settings: { aspectRatio: '4:3' } }, ...rest],
    })
    expect(new Set(laid.slides.map((s) => s.layout.width))).toEqual(new Set([960]))
  })
})

describe('fontsUsed', () => {
  it('lists the bundled files used, upright when a font has no italic', () => {
    const p = service!.presentation
    const styled = structuredClone(p)
    styled.items[0]!.song.settings.versions!['a-0'] = { italic: true }
    const paths = fontsUsed(layoutPresentation(styled, { onlyItemId: 'a' })).embed.map(
      (f) => f.path,
    )
    expect(paths.sort()).toEqual([
      'noto-sans-kannada/NotoSansKannada-Bold.ttf', // the title
      'noto-sans-kannada/NotoSansKannada-Regular.ttf',
      'noto-sans/NotoSans-Italic.ttf',
      'noto-sans/NotoSans-Regular.ttf', // the songbook number
    ])
  })

  it('reports fonts the app doesn’t have', () => {
    const p = structuredClone(service!.presentation)
    p.items[0]!.song.settings.versions!['a-0'] = { font: 'Nudi 01 e' }
    expect(fontsUsed(layoutPresentation(p)).notBundled).toEqual(['Nudi 01 e'])
  })
})

describe('presentationPptx', () => {
  const files = parts(buildSample(service!, CREATED))

  it.each(SAMPLES)('$fileName: every part is well-formed and every link leads to a part', (s) => {
    const bytes = buildSample(s, CREATED)
    const all = parts(bytes)
    const names = new Set(Object.keys(unzipSync(bytes)))
    for (const [name, text] of Object.entries(all)) {
      expect(XMLValidator.validate(text), name).toBe(true)
      if (!name.endsWith('.rels')) continue
      const folder = name.replace(/_rels\/[^/]+$/, '')
      for (const [, target] of text.matchAll(/Target="([^"]+)"/g)) {
        const path = new URL(target!, `file:///${folder}`).pathname.slice(1)
        expect(names.has(path), `${name} → ${target}`).toBe(true)
      }
    }
  })

  it('writes speaker notes', () => {
    expect(notesOf(files)).toEqual([
      'Next: ಯೇಸು ನನ್ನ ಬೆಳಕು',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು · Song 1 of 3',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು · 1 · 1 / 4',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು · Chorus · 2 / 4',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು · 2 · 3 / 4',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು · Chorus · 4 / 4',
      'Next: यीशु मेरी ज्योति',
      'यीशु मेरी ज्योति · Song 2 of 3',
      'यीशु मेरी ज्योति · 1 · 1 / 3',
      'यीशु मेरी ज्योति · Chorus · 2 / 3',
      'यीशु मेरी ज्योति · 2 · 3 / 3',
      'Next: Jesus is my light',
      'Jesus is my light · Song 3 of 3',
      'Jesus is my light · 1 · 1 / 3',
      'Jesus is my light · Chorus · 2 / 3',
      'Jesus is my light · 2 · 3 / 3',
      'End of presentation',
    ])
  })

  it('makes one section per song, covering every slide once', () => {
    const xml = files['ppt/presentation.xml']!
    const sections = [...xml.matchAll(/<p14:section name="([^"]+)".*?<\/p14:section>/g)].map(
      (m) => [m[1], m[0].match(/<p14:sldId /g)!.length],
    )
    expect(sections).toEqual([
      ['ಯೇಸು ನನ್ನ ಬೆಳಕು', 7],
      ['यीशु मेरी ज्योति', 5],
      ['Jesus is my light', 5],
    ])
  })

  it('fades every slide when the setting is on, and none when off', () => {
    const slides = Object.keys(files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    expect(slides).toHaveLength(17)
    for (const n of slides) expect(files[n]).toContain('p14:dur="400"><p:fade/>')
    const off = parts(buildSample({ ...service!, preset: { fade: false } }, CREATED))
    for (const n of slides) expect(off[n]).not.toContain('<p:transition')
  })

  it('sets the background on the master, and on a slide only when it differs', () => {
    const green = parts(buildSample(lowerThird!, CREATED))
    expect(green['ppt/slideMasters/slideMaster1.xml']).toContain('<p:bg>')
    expect(green['ppt/slideMasters/slideMaster1.xml']).toContain('00B140')
    expect(green['ppt/slides/slide1.xml']).not.toContain('<p:bg>')

    const own = structuredClone(service!)
    own.presentation.items[1]!.settings = { background: '1E3A8A' }
    const files2 = parts(buildSample(own, CREATED))
    expect(files2['ppt/slides/slide2.xml']).not.toContain('<p:bg>')
    expect(files2['ppt/slides/slide8.xml']).toContain('<p:bg>')
  })

  it('writes italics and text box backgrounds', () => {
    expect(files['ppt/slides/slide3.xml']).toContain('i="1"')
    const boxed = parts(
      buildSample({ ...service!, preset: { firstBoxBackground: '1E3A8A' } }, CREATED),
    )
    expect(boxed['ppt/slides/slide3.xml']).toContain(
      '</a:prstGeom><a:solidFill><a:srgbClr val="1E3A8A"/></a:solidFill></p:spPr>',
    )
  })

  it('names a single song in its notes without counting songs', () => {
    expect(notesOf(parts(buildSample(single!, CREATED)))[0]).toBe('यीशु मेरी ज्योति')
  })
})

it('refuses sections that don’t cover every slide', () => {
  const doc: PptxDocument = {
    width: 960,
    height: 540,
    slides: [{ background: '000000', boxes: [] }],
    sections: [{ name: 'A', slideCount: 2 }],
  }
  expect(() => writePptx(doc)).toThrow('Sections hold 2 of 1')
})
