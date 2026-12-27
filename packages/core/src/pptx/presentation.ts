// The audience PPT (docs/features/export.md#audience-ppt): a laid-out
// presentation mapped onto the PPTX writer, with speaker notes, one section per
// song and the fonts to embed.

import { bundledFont, fontFilePath } from '../fonts/catalogue'
import type { SlideBox } from '../slides/layout'
import type { LaidOutPresentation, PresentationSlide } from '../slides/presentation'
import {
  writePptx,
  type FontStyle,
  type PptxFont,
  type PptxSection,
  type PptxSlide,
  type PptxTextBox,
} from './writer'

/** A bundled font file a presentation uses. */
export interface FontFile {
  family: string
  style: FontStyle
  /** Inside the site's fonts folder. */
  path: string
}

export interface FontsUsed {
  /** To embed: bundled fonts, only the styles used (docs/tech/fonts.md). */
  embed: FontFile[]
  /** Families that aren't bundled, which the presenting computer must have. */
  notBundled: string[]
}

function styleOf(box: Pick<SlideBox, 'bold' | 'italic'>): FontStyle {
  if (box.bold) return box.italic ? 'boldItalic' : 'bold'
  return box.italic ? 'italic' : 'regular'
}

/** The upright style PowerPoint slants when a font has no italic file. */
const UPRIGHT: Record<FontStyle, FontStyle> = {
  regular: 'regular',
  italic: 'regular',
  bold: 'bold',
  boldItalic: 'bold',
}

/** The fonts some slides' text uses. */
export function fontsUsed(laid: Pick<LaidOutPresentation, 'slides'>): FontsUsed {
  const embed = new Map<string, FontFile>()
  const notBundled = new Set<string>()
  for (const { layout } of laid.slides) {
    for (const box of layout.boxes) {
      if (box.paragraphs.every((p) => p.trim() === '')) continue
      const font = bundledFont(box.font)
      if (!font) {
        notBundled.add(box.font)
        continue
      }
      const wanted = styleOf(box)
      const style = font.styles.includes(wanted) ? wanted : UPRIGHT[wanted]
      const path = fontFilePath(font.family, style)
      embed.set(path, { family: font.family, style, path })
    }
  }
  return { embed: [...embed.values()], notBundled: [...notBundled] }
}

export interface PresentationPptxOptions {
  /** The font files from `fontsUsed`, loaded. */
  fonts?: PptxFont[]
  /** The document's title, in its properties. */
  title?: string
  created?: Date
}

/** Writes a laid-out presentation as a PPTX file. */
export function presentationPptx(
  laid: LaidOutPresentation,
  options: PresentationPptxOptions = {},
): Uint8Array {
  return writePptx({
    width: laid.width,
    height: laid.height,
    background: laid.background,
    slides: laid.slides.map((slide, i) => ({
      ...pptxSlide(slide),
      notes: speakerNotes(laid, i),
    })),
    sections: sectionsOf(laid),
    ...(laid.fade && { fadeMs: FADE_MS }),
    fonts: options.fonts ?? [],
    fontEmbedding: 'eot',
    ...(options.title !== undefined && { title: options.title }),
    ...(options.created && { created: options.created }),
  })
}

/** Fade length, the same as the live display's (docs/features/live-display.md#other). */
export const FADE_MS = 400

function pptxSlide({ layout }: PresentationSlide): PptxSlide {
  return {
    background: layout.background,
    shapes: layout.shapes,
    // A box with no text and no background would only be in the way when editing.
    boxes: layout.boxes
      .filter((b) => b.background !== null || b.paragraphs.some((p) => p.trim() !== ''))
      .map((b): PptxTextBox => ({
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        paragraphs: b.paragraphs,
        font: b.font,
        size: b.size,
        colour: b.colour,
        lang: b.lang,
        lineSpacing: b.lineSpacing,
        align: b.align,
        anchor: b.anchor,
        bold: b.bold,
        italic: b.italic,
        ...(b.background !== null && { background: b.background }),
      })),
  }
}

/** One section per song; blanks are already grouped with their song. */
function sectionsOf(laid: LaidOutPresentation): PptxSection[] {
  return laid.songs.map((song, i) => ({
    name: song.title || `Song ${i + 1}`,
    slideCount: laid.slides.filter((s) => s.itemId === song.item.id).length,
  }))
}

/** For operators in presenter view, which already shows the next slide. In English for now. */
function speakerNotes(laid: LaidOutPresentation, index: number): string {
  const slide = laid.slides[index]!
  const at = laid.songs.findIndex((s) => s.item.id === slide.itemId)
  const song = laid.songs[at]!
  const name = song.title || `Song ${at + 1}`
  if (slide.kind === 'blank') {
    // The blank at the very start comes before its own song.
    const next = index === 0 ? song : laid.songs[at + 1]
    if (!next) return 'End of presentation'
    return `Next: ${next.title || `Song ${laid.songs.indexOf(next) + 1}`}`
  }
  const parts =
    slide.kind === 'title'
      ? [
          song.title,
          laid.songs.length > 1 || !song.title ? `Song ${at + 1} of ${laid.songs.length}` : '',
        ]
      : [name, slide.label ?? '', `${slide.number} / ${song.lyricsSlides}`]
  return parts.filter(Boolean).join(' · ')
}
