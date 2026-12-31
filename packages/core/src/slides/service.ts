// A service slide, laid out (docs/features/service-slides.md): text boxes on a
// background image. The footer, section labels and margins don't apply.

import {
  serviceBoxText,
  type ServiceImage,
  type ServiceSlide,
  type ServiceTextBox,
} from '../model/service-slide'
import { checkFit, type TextMeasurer } from './fit'
import type { SlideBox, SlideImage, SlideLayout, SlideStyle } from './layout'
import { textDefaults } from './style'

type SlideFrame = Pick<SlideStyle, 'width' | 'height' | 'background'>

type Size = Pick<SlideFrame, 'width' | 'height'>

/** How much larger than filling the slide an image can be made; more looks blurred. */
const LARGEST_SCALE = 3

/** The sizes an image can have on a slide: from all of it showing, to enlarged. 1 just fills the slide. */
export function imageScales(image: Size, slide: Size): { min: number; max: number } {
  const across = slide.width / image.width
  const down = slide.height / image.height
  return { min: Math.min(across, down) / Math.max(across, down), max: LARGEST_SCALE }
}

/** Where an image goes on a slide: never stretched, and cropped where it reaches past the edges. */
export function placeImage(image: ServiceImage, slide: Size): SlideImage {
  // The slide's shape can have changed since the size was chosen.
  const { min, max } = imageScales(image, slide)
  const scale =
    Math.min(max, Math.max(min, image.scale ?? 1)) *
    Math.max(slide.width / image.width, slide.height / image.height)
  const along = (room: number, size: number, focus: number) => {
    const start = (room - size) * focus
    const from = Math.max(0, start)
    const to = Math.min(room, start + size)
    return {
      from,
      length: to - from,
      before: (from - start) / size,
      after: (start + size - to) / size,
    }
  }
  const x = along(slide.width, image.width * scale, image.focusX)
  const y = along(slide.height, image.height * scale, image.focusY)
  return {
    id: image.id,
    x: x.from,
    y: y.from,
    width: x.length,
    height: y.length,
    crop: { left: x.before, top: y.before, right: x.after, bottom: y.after },
  }
}

/** One text box saying `text`, which decides its font when it doesn't set one. */
export function layoutServiceBox(
  box: ServiceTextBox,
  text: string,
  slide: Pick<SlideFrame, 'width' | 'height'>,
): SlideBox {
  const defaults = textDefaults(text)
  const spacing = box.lineSpacing ?? defaults.lineSpacing
  return {
    role: 'service',
    version: 0,
    x: box.x * slide.width,
    y: box.y * slide.height,
    width: box.width * slide.width,
    height: box.height * slide.height,
    paragraphs: text.split(/\r?\n/),
    lineOffset: 0,
    font: box.font ?? defaults.font,
    size: box.size,
    lineSpacing: Math.round(box.size * spacing * 10) / 10,
    colour: box.colour,
    background: null,
    lang: defaults.lang,
    align: box.align,
    anchor: box.anchor,
    bold: box.bold,
    italic: box.italic,
  }
}

/**
 * Lays out a slide with this week's details. Boxes with nothing to say are left
 * out. Text wraps at its size; the only warning is when it no longer fits.
 */
export function layoutServiceSlide(
  slide: ServiceSlide,
  frame: SlideFrame,
  measurer?: TextMeasurer,
): SlideLayout {
  const boxes = slide.design.boxes.flatMap((box) => {
    const text = serviceBoxText(slide, box)
    return text.trim() ? [layoutServiceBox(box, text, frame)] : []
  })
  const layout: SlideLayout = {
    width: frame.width,
    height: frame.height,
    background: frame.background,
    ...(slide.design.image && { image: placeImage(slide.design.image, frame) }),
    shapes: [],
    boxes,
    warnings: [],
  }
  const tooTall = measurer
    ? checkFit(layout, measurer).warnings.includes('too-tall')
    : boxes.some((b) => b.paragraphs.length * b.lineSpacing > b.height + 0.5)
  if (tooTall) layout.warnings.push('too-tall')
  return layout
}
