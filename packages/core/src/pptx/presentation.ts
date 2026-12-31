// The audience PPT (docs/features/export.md#audience-ppt): a laid-out
// presentation mapped onto the PPTX writer, with speaker notes, one section per
// song or service slide, and the fonts to embed.

import { bundledFont, fontFilePath } from '../fonts/catalogue'
import type { SlideBox } from '../slides/layout'
import type {
  LaidOutPresentation,
  PresentationGroup,
  PresentationSlide,
} from '../slides/presentation'
import {
  writePptx,
  type FontStyle,
  type PptxFont,
  type PptxImage,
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

/** The ids of the background images some slides use, each once. */
export function imagesUsed(laid: Pick<LaidOutPresentation, 'slides'>): string[] {
  return [...new Set(laid.slides.flatMap(({ layout }) => (layout.image ? [layout.image.id] : [])))]
}

export interface PresentationPptxOptions {
  /** The font files from `fontsUsed`, loaded. */
  fonts?: PptxFont[]
  /** The images from `imagesUsed`, loaded, by id. */
  images?: Record<string, PptxImage>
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
    ...(options.images && { images: options.images }),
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
    ...(layout.image && { image: layout.image }),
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

/** One section per song or service slide; blanks are already grouped with the one before. */
function sectionsOf(laid: LaidOutPresentation): PptxSection[] {
  return laid.groups.map((group) => ({
    name: nameOf(laid, group),
    slideCount: laid.slides.filter((s) => s.itemId === group.id).length,
  }))
}

/** A group's title, or its place among the songs when it has none. */
function nameOf(laid: LaidOutPresentation, group: PresentationGroup): string {
  if (group.title) return group.title
  if (group.kind === 'service') return 'Slide'
  return `Song ${laid.songs.findIndex((s) => s.item.id === group.id) + 1}`
}

/** For operators in presenter view, which already shows the next slide. In English for now. */
function speakerNotes(laid: LaidOutPresentation, index: number): string {
  const slide = laid.slides[index]!
  const groupAt = laid.groups.findIndex((g) => g.id === slide.itemId)
  const group = laid.groups[groupAt]!
  const name = nameOf(laid, group)
  if (slide.kind === 'blank') {
    // The blank at the very start comes before its own group.
    const next = index === 0 ? group : laid.groups[groupAt + 1]
    return next ? `Next: ${nameOf(laid, next)}` : 'End of presentation'
  }
  if (group.kind === 'service') return name
  const at = laid.songs.findIndex((s) => s.item.id === group.id)
  const song = laid.songs[at]!
  const parts =
    slide.kind === 'title'
      ? [
          song.title,
          laid.songs.length > 1 || !song.title ? `Song ${at + 1} of ${laid.songs.length}` : '',
        ]
      : [name, slide.label ?? '', `${slide.number} / ${song.lyricsSlides}`]
  return parts.filter(Boolean).join(' · ')
}
