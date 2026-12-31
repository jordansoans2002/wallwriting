// Sample presentations for checking the PPT export: in PowerPoint by hand, and
// with Microsoft's validator (tools/pptx-validate). Written by `make test-ppts`.
import { readFileSync } from 'node:fs'
import {
  fontsUsed,
  layoutPresentation,
  presentationPptx,
  type PartialSettings,
  type Presentation,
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
    ...(created && { created }),
  })
}
