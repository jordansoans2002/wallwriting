import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BUNDLED_FONTS,
  bundledFont,
  canEmbed,
  fontFilePath,
  fontForText,
  fontsForScript,
  readFontInfo,
} from '../src'

const FONTS = new URL('../../../apps/web/public/fonts/', import.meta.url)
const FILES = BUNDLED_FONTS.flatMap(({ family, styles }) =>
  styles.map((style) => ({ family, style, path: fontFilePath(family, style) })),
)

describe('bundled fonts', () => {
  it.each(FILES)('$path is $family, and may be embedded', ({ family, style, path }) => {
    const info = readFontInfo(new Uint8Array(readFileSync(new URL(path, FONTS))))
    expect(info.family).toBe(family)
    expect(info.weight).toBe(style.startsWith('bold') ? 700 : 400)
    expect(info.italic).toBe(style === 'italic' || style === 'boldItalic')
    expect(canEmbed(info)).toBe(true)
  })

  it('offers three fonts for each script, the default first', () => {
    expect(fontsForScript('kannada').map((f) => f.family)).toEqual([
      'Noto Sans Kannada',
      'Noto Serif Kannada',
      'Anek Kannada',
    ])
    expect(fontsForScript('odia').map((f) => f.family)).toEqual([
      'Noto Sans Oriya',
      'Noto Serif Oriya',
      'Anek Odia',
    ])
  })

  it.each(['Jesus', 'ಯೇಸು', 'यीशु', 'இயேசு', 'యేసు', 'യേശു', 'যীশু', 'ઈસુ', 'ਯਿਸੂ', 'ଯୀଶୁ'])(
    'the default font for %s is bundled',
    (text) => {
      const { font } = fontForText(text)
      const script = bundledFont(font)?.script
      expect(script).toBeDefined()
      expect(fontsForScript(script!)[0]?.family).toBe(font)
    },
  )
})
