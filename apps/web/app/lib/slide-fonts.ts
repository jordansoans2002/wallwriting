// The bundled slide fonts in the browser (docs/tech/fonts.md). They get CSS names
// of their own ("Slide Noto Sans"), so slides are always drawn and measured with
// the files the PPT embeds, never with the screen's own copy of Noto Sans
// (main.css) or one installed on the computer.
import {
  BUNDLED_FONTS,
  bundledFont,
  fontFilePath,
  type FontStyle,
  type SlideBox,
  type SlideLayout,
} from '@wallwriting/core'

const cssName = (family: string) => `Slide ${family}`

const DESCRIPTORS: Record<FontStyle, string> = {
  regular: 'font-weight:400;font-style:normal',
  bold: 'font-weight:700;font-style:normal',
  italic: 'font-weight:400;font-style:italic',
  boldItalic: 'font-weight:700;font-style:italic',
}

/** The @font-face rules. The browser downloads a file only when a slide uses it. */
export function slideFontFaces(baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return BUNDLED_FONTS.flatMap(({ family, styles }) =>
    styles.map(
      (style) =>
        `@font-face{font-family:'${cssName(family)}';` +
        `src:url('${base}fonts/${fontFilePath(family, style)}') format('truetype');` +
        `${DESCRIPTORS[style]};font-display:swap}`,
    ),
  ).join('\n')
}

/** Letters the chosen font lacks, e.g. Hindi in a Kannada font, use the default fonts. */
const FALLBACKS = BUNDLED_FONTS.filter((f) => f.family.startsWith('Noto Sans'))
  .map((f) => `'${cssName(f.family)}'`)
  .join(', ')

/** The CSS font-family for slide text. Both drawing and measuring use this. */
export function slideFontFamily(family: string): string {
  const name = bundledFont(family) ? cssName(family) : family
  return `'${name}', ${FALLBACKS}, sans-serif`
}

/** A box's font as CSS, for loading it; the size makes no difference. */
export function slideFontOf(box: Pick<SlideBox, 'font' | 'bold' | 'italic'>): string {
  return `${box.italic ? 'italic ' : ''}${box.bold ? 700 : 400} 40px ${slideFontFamily(box.font)}`
}
/** Every font some slides use. */
export function slideFontsOf(layouts: readonly SlideLayout[]): string[] {
  return [...new Set(layouts.flatMap((l) => l.boxes.map(slideFontOf)))].sort()
}
