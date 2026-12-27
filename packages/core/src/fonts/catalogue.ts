// The slide fonts bundled with the app (docs/tech/fonts.md): the preview draws
// with these files, and the PPT export embeds the same ones. The files are
// fetched by scripts/fetch-fonts.py.

import type { Script } from '../lyrics/version-name'
import type { FontStyle } from '../pptx/writer'

export interface BundledFont {
  /** Family name, as written inside the font files and in the PPT. */
  family: string
  /** The script it's made for. Every font also has English letters, digits and punctuation. */
  script: Script
  /** The styles with a file of their own. Others are made by slanting or thickening. */
  styles: readonly FontStyle[]
}

/** Each script's name in the Noto and the Anek families. */
const FAMILY_NAMES: Record<Script, { noto: string; anek: string }> = {
  latin: { noto: '', anek: 'Latin' },
  kannada: { noto: ' Kannada', anek: 'Kannada' },
  devanagari: { noto: ' Devanagari', anek: 'Devanagari' },
  tamil: { noto: ' Tamil', anek: 'Tamil' },
  telugu: { noto: ' Telugu', anek: 'Telugu' },
  malayalam: { noto: ' Malayalam', anek: 'Malayalam' },
  bengali: { noto: ' Bengali', anek: 'Bangla' },
  gujarati: { noto: ' Gujarati', anek: 'Gujarati' },
  gurmukhi: { noto: ' Gurmukhi', anek: 'Gurmukhi' },
  odia: { noto: ' Oriya', anek: 'Odia' },
}

const UPRIGHT: readonly FontStyle[] = ['regular', 'bold']
const ALL_STYLES: readonly FontStyle[] = ['regular', 'bold', 'italic', 'boldItalic']

/** Every bundled font. For each script, the default comes first. */
export const BUNDLED_FONTS: readonly BundledFont[] = (
  Object.keys(FAMILY_NAMES) as Script[]
).flatMap((script) => {
  const { noto, anek } = FAMILY_NAMES[script]
  // Indian scripts have no italic files.
  const styles = script === 'latin' ? ALL_STYLES : UPRIGHT
  return [
    { family: `Noto Sans${noto}`, script, styles },
    { family: `Noto Serif${noto}`, script, styles },
    { family: `Anek ${anek}`, script, styles: UPRIGHT },
  ]
})

export function bundledFont(family: string): BundledFont | undefined {
  return BUNDLED_FONTS.find((f) => f.family === family)
}

/** The fonts made for a script, its default first. */
export function fontsForScript(script: Script): BundledFont[] {
  return BUNDLED_FONTS.filter((f) => f.script === script)
}

const STYLE_NAMES: Record<FontStyle, string> = {
  regular: 'Regular',
  bold: 'Bold',
  italic: 'Italic',
  boldItalic: 'BoldItalic',
}

/** Where a font file is, inside the site's fonts folder. */
export function fontFilePath(family: string, style: FontStyle): string {
  const folder = family.toLowerCase().replace(/ /g, '-')
  return `${folder}/${family.replace(/ /g, '')}-${STYLE_NAMES[style]}.ttf`
}
