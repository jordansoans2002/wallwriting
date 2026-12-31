// A service slide, laid out (docs/features/service-slides.md): text boxes on a
// background image. The footer, section labels and margins don't apply.

import {
  serviceBoxText,
  type ServiceImage,
  type ServiceSlide,
  type ServiceTextBox,
} from '../model/service-slide'
import type { BoxPlace, ResizeEdges } from './arrange'
import { textHeight, type TextMeasurer } from './fit'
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

/** Where the free space goes when a box is taller or shorter than another: above it, below it, or both. */
const ABOVE = { top: 0, middle: 0.5, bottom: 1 }

/**
 * A box as tall as its text, when that's taller than its own height. It grows
 * away from the side its text is aligned to, and stays on the slide; past the
 * slide's height, the text no longer fits. The box's own height isn't changed,
 * so it's back to that size when the text is short again.
 */
function grown(box: SlideBox, slide: Size, measurer?: TextMeasurer): SlideBox {
  const height = Math.min(slide.height, textHeight(box, measurer))
  if (height <= box.height) return box
  const y = box.y - (height - box.height) * ABOVE[box.anchor]
  return { ...box, height, y: Math.min(slide.height - height, Math.max(0, y)) }
}

/** Where a box is on the slide with this week's text, in shares of the slide: grown to fit it. */
export function serviceBoxPlace(
  slide: Pick<ServiceSlide, 'details'>,
  box: ServiceTextBox,
  frame: Size,
  measurer?: TextMeasurer,
): BoxPlace {
  const text = serviceBoxText(slide, box)
  if (!text.trim()) return { x: box.x, y: box.y, width: box.width, height: box.height }
  const laid = grown(layoutServiceBox(box, text, frame), frame, measurer)
  return {
    x: box.x,
    y: laid.y / frame.height,
    width: box.width,
    height: laid.height / frame.height,
  }
}

/** A box after moving it to `place`, where it may be grown: it keeps its own height. */
export function movedServiceBox(box: ServiceTextBox, place: BoxPlace): ServiceTextBox {
  const y = place.y + (place.height - box.height) * ABOVE[box.anchor]
  return { ...box, x: place.x, y: Math.min(1 - box.height, Math.max(0, y)) }
}

/**
 * A box after dragging its edges to `place`. It can't be made shorter than its
 * text: the edge being dragged stops there. Dragging only a side keeps its own
 * height, as its text may wrap differently.
 */
export function resizedServiceBox(
  slide: Pick<ServiceSlide, 'details'>,
  box: ServiceTextBox,
  place: BoxPlace,
  edges: ResizeEdges,
  frame: Size,
  measurer?: TextMeasurer,
): ServiceTextBox {
  if (!edges.y) return { ...box, x: place.x, width: place.width }
  const resized = { ...box, ...place }
  const { height } = serviceBoxPlace(slide, resized, frame, measurer)
  const y = edges.y === 'top' ? place.y + place.height - height : place.y
  return { ...resized, height, y: Math.min(1 - height, Math.max(0, y)) }
}

/**
 * Lays out a slide with this week's details. Boxes with nothing to say are left
 * out, and the others grow to fit their text, which wraps at its size. The only
 * warning is when it's taller than the slide.
 */
export function layoutServiceSlide(
  slide: ServiceSlide,
  frame: SlideFrame,
  measurer?: TextMeasurer,
): SlideLayout {
  const boxes = slide.design.boxes.flatMap((box) => {
    const text = serviceBoxText(slide, box)
    return text.trim() ? [grown(layoutServiceBox(box, text, frame), frame, measurer)] : []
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
  if (boxes.some((b) => textHeight(b, measurer) > b.height + 0.5)) layout.warnings.push('too-tall')
  return layout
}
