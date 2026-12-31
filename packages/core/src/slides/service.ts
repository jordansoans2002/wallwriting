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

/** The part of an image that fills a slide: the longer side is cropped, never stretched. */
export function cropToFill(
  image: ServiceImage,
  slide: Pick<SlideFrame, 'width' | 'height'>,
): SlideImage {
  const ratio = slide.width / slide.height / (image.width / image.height)
  // Shares of the image left out across and down; one of them is always 0.
  const across = Math.max(0, 1 - ratio)
  const down = Math.max(0, 1 - 1 / ratio)
  const left = across * image.focusX
  const top = down * image.focusY
  return { id: image.id, crop: { left, top, right: across - left, bottom: down - top } }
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
    ...(slide.design.image && { image: cropToFill(slide.design.image, frame) }),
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
