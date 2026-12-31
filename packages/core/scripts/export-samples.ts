// Sample presentations for checking the PPT export: in PowerPoint by hand, and
// with Microsoft's validator (tools/pptx-validate). Written by `make test-ppts`.
import { readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import {
  fontsUsed,
  imagesUsed,
  layoutPresentation,
  presentationPptx,
  type PartialSettings,
  type PptxImage,
  type Presentation,
  type ServiceSlide,
  type ServiceTextBox,
  type SongItem,
  type SongSettings,
  type VersionTextSettings,
} from '../src'

const FONTS = new URL('../../../apps/web/public/fonts/', import.meta.url)

interface SampleVersion {
  name: string
  lyrics: string
  text?: VersionTextSettings
}

function song(
  id: string,
  title: string,
  versions: SampleVersion[],
  settings: SongSettings = {},
  number = '',
): SongItem {
  const ids = versions.map((_, i) => `${id}-${i}`)
  return {
    kind: 'song',
    id,
    title,
    stanzas: '',
    shownVersions: [ids[0] ?? null, ids[1] ?? null],
    song: {
      id: `song-${id}`,
      titles: [title],
      details: { songbooks: number ? [{ songbook: 'KH', number }] : [] },
      settings: {
        ...settings,
        versions: Object.fromEntries(versions.map(({ text }, i) => [ids[i]!, text ?? {}])),
      },
      versions: versions.map(({ name, lyrics }, i) => ({
        id: ids[i]!,
        name,
        type: 'script',
        lyrics,
      })),
    },
  }
}

const KANNADA = `[1]
ಯೇಸು ನನ್ನ ರಕ್ಷಕನು
ಆತನೇ ನನ್ನ ಬೆಳಕು

[Chorus]
ಹಲ್ಲೆಲೂಯಾ ಹಲ್ಲೆಲೂಯಾ, (x2)!
ಯೇಸುವಿಗೆ ಸ್ತೋತ್ರವು

[2]
ಆತನ ಪ್ರೀತಿ ಅಪಾರವು
ಆತನ ಕೃಪೆ ಶಾಶ್ವತವು`
const HINDI = `[1]
यीशु मेरा उद्धारकर्ता
वही मेरी ज्योति है

[Chorus]
हल्लेलूयाह हल्लेलूयाह, (x2)!
यीशु की स्तुति हो

[2]
उसका प्रेम असीम है
उसकी कृपा सदा की है`
const ENGLISH = `[1]
Jesus is my saviour
He alone is my light

[Chorus]
Hallelujah, hallelujah, (x2)!
Praise be to Jesus

[2]
His love is boundless
His grace is everlasting`

const service: Presentation = {
  id: 'service',
  name: 'Sunday service',
  items: [
    song(
      'a',
      'ಯೇಸು ನನ್ನ ಬೆಳಕು',
      [
        { name: 'Kannada', lyrics: KANNADA },
        { name: 'English', lyrics: ENGLISH, text: { italic: true } },
      ],
      { repeatChorus: true },
      '112',
    ),
    song(
      'b',
      'यीशु मेरी ज्योति',
      [
        { name: 'Hindi', lyrics: HINDI, text: { size: 32 } },
        { name: 'Kannada', lyrics: KANNADA, text: { bold: true, size: 32 } },
      ],
      { layout: 'sideBySide' },
    ),
    song(
      'c',
      'Jesus is my light',
      [
        { name: 'English', lyrics: ENGLISH, text: { font: 'Noto Serif' } },
        { name: 'Hindi', lyrics: HINDI, text: { font: 'Anek Devanagari' } },
      ],
      { layout: 'lineByLine' },
    ),
  ],
}

const lowerThird: Presentation = {
  ...service,
  id: 'lower-third',
  settings: {
    presetId: null,
    changes: {
      background: '00B140',
      anchor: 'bottom',
      linesPerSlide: 1,
      stacking: 'together',
      textBackground: 'band',
      firstSize: 32,
      secondSize: 28,
      titleSlide: false,
    },
  },
}

const SCRIPTS: [string, string][] = [
  ['Kannada', 'ಯೇಸು ಕ್ರಿಸ್ತನು ಸ್ತೋತ್ರ'],
  ['Hindi', 'यीशु मसीह की स्तुति'],
  ['Tamil', 'இயேசு கிறிஸ்து ஸ்தோத்திரம்'],
  ['Telugu', 'యేసు క్రీస్తు స్తోత్రం'],
  ['Malayalam', 'യേശു ക്രിസ്തു സ്തോത്രം'],
  ['Bengali', 'যীশু খ্রীষ্টের স্তুতি'],
  ['Gujarati', 'ઈસુ ખ્રિસ્તની સ્તુતિ'],
  ['Punjabi', 'ਯਿਸੂ ਮਸੀਹ ਦੀ ਉਸਤਤਿ'],
  ['Odia', 'ଯୀଶୁ ଖ୍ରୀଷ୍ଟଙ୍କ ସ୍ତୁତି'],
]
const scripts: Presentation = {
  id: 'scripts',
  name: 'All scripts',
  items: SCRIPTS.map(([name, line]) =>
    song(name, name, [
      { name, lyrics: `[1]\n${line}` },
      { name: `${name} 2`, lyrics: `[1]\n${line}`, text: { bold: true } },
    ]),
  ),
  settings: { presetId: null, changes: { titleSlide: false, blankBetweenSongs: false } },
}

/** A PNG with a gradient, and a white line round its edge to show how it's cropped. */
function gradientPng(width: number, height: number): Uint8Array {
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * (width * 3 + 1) + 1 + x * 3
      const edge = x < 8 || y < 8 || x >= width - 8 || y >= height - 8
      rows[at] = edge ? 255 : Math.round((x / width) * 120)
      rows[at + 1] = edge ? 255 : 40
      rows[at + 2] = edge ? 255 : Math.round((y / height) * 160)
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header.set([8, 2], 8) // 8 bits a channel, RGB
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(rows)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  )
}

/** Taller than the slide's shape, so its top and bottom are cropped. */
export const SAMPLE_IMAGES: Record<string, PptxImage> = {
  gradient: { data: gradientPng(800, 600), type: 'image/png' },
}

function box(id: string, y: number, change: Partial<ServiceTextBox>): ServiceTextBox {
  return {
    id,
    name: id,
    x: 0.1,
    y,
    width: 0.8,
    height: 0.2,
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
  }
}

function serviceSlide(
  id: string,
  name: string,
  boxes: ServiceTextBox[],
  change: Partial<ServiceSlide> = {},
  scale = 1,
): ServiceSlide {
  const image = { id: 'gradient', width: 800, height: 600, focusX: 0.5, focusY: 0, scale }
  return {
    id,
    presetSlideId: `preset-${id}`,
    duplicate: false,
    changed: false,
    design: { id: `preset-${id}`, name, image, boxes },
    details: {},
    position: null,
    ...change,
  }
}

const READING_BOXES = [
  box('Title', 0.1, { text: 'Scripture reading', size: 54, bold: true }),
  box('Portion', 0.4, { weekly: true }),
  box('Reader', 0.65, { weekly: true, prefix: 'Read by', size: 28, italic: true }),
]
const withSlides: Presentation = {
  ...service,
  id: 'with-slides',
  serviceSlides: [
    serviceSlide('welcome', 'Welcome', [box('Text', 0.4, { text: 'ಸ್ವಾಗತ\nWelcome', size: 48 })], {
      position: { after: null, order: 0 },
    }),
    serviceSlide('reading', 'Scripture reading', READING_BOXES, {
      details: { Portion: 'John 3:1-16', Reader: 'Elder Thomas' },
      position: { after: 'a', order: 0 },
    }),
    // Its reader isn't filled in, so "Read by" doesn't show. The whole image
    // shows, with the background colour on both sides.
    serviceSlide(
      'reading-2',
      'Scripture reading 2',
      READING_BOXES,
      {
        duplicate: true,
        details: { Portion: 'Psalm 23' },
        position: { after: 'a', order: 1 },
      },
      0.75,
    ),
    serviceSlide('notices', 'Notices', [box('Text', 0.4, { text: 'Hidden: left out' })], {
      hidden: true,
    }),
  ],
}

export interface Sample {
  fileName: string
  presentation: Presentation
  onlyItemId?: string
  preset?: PartialSettings
}

export const SAMPLES: Sample[] = [
  { fileName: 'export-1-service.pptx', presentation: service, preset: { footer: true } },
  { fileName: 'export-2-lower-third.pptx', presentation: lowerThird },
  { fileName: 'export-3-single-song.pptx', presentation: service, onlyItemId: 'b' },
  { fileName: 'export-4-all-scripts.pptx', presentation: scripts },
  { fileName: 'export-5-service-slides.pptx', presentation: withSlides },
]

export function buildSample(sample: Sample, created?: Date): Uint8Array {
  const laid = layoutPresentation(sample.presentation, {
    ...(sample.preset && { preset: sample.preset }),
    ...(sample.onlyItemId && { onlyItemId: sample.onlyItemId }),
  })
  const fonts = fontsUsed(laid).embed.map(({ path, style }) => ({
    data: new Uint8Array(readFileSync(new URL(path, FONTS))),
    style,
  }))
  return presentationPptx(laid, {
    title: sample.presentation.name,
    fonts,
    images: Object.fromEntries(imagesUsed(laid).map((id) => [id, SAMPLE_IMAGES[id]!])),
    ...(created && { created }),
  })
}
