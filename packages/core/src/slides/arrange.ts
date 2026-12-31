// Moving and resizing text boxes on a service slide, with guides for centring
// them and lining them up (docs/features/service-slides.md#designing-a-slide).
// Everything is in shares of the slide, as boxes are stored.

export interface BoxPlace {
  x: number
  y: number
  width: number
  height: number
}

/** How near an edge must come to a guide to jump to it; 0 turns guides off. */
export interface SnapDistance {
  x: number
  y: number
}

/** The guides in use, to draw: lines down (x) and across (y). */
export interface Guides {
  x: number | null
  y: number | null
}

export interface ResizeEdges {
  x: 'left' | 'right' | null
  y: 'top' | 'bottom' | null
}

/** Small enough for one short line, large enough to take hold of. */
const SMALLEST = 0.04

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)

/** Lines to snap to: the slide's centre, and the other boxes' edges and centres. */
function lines(others: readonly BoxPlace[], axis: 'x' | 'y'): number[] {
  const size = axis === 'x' ? 'width' : 'height'
  return [0.5, ...others.flatMap((b) => [b[axis] + b[size] / 2, b[axis], b[axis] + b[size]])]
}

/** The nearest line to any of the points, and how far to move to reach it. */
function snap(points: number[], targets: number[], distance: number) {
  let best: { by: number; line: number } | null = null
  for (const line of targets) {
    for (const point of points) {
      const by = line - point
      if (Math.abs(by) <= distance && (!best || Math.abs(by) < Math.abs(best.by) - 1e-9)) {
        best = { by, line }
      }
    }
  }
  return distance > 0 ? best : null
}

/** Moves a box, keeping it on the slide. */
export function moveBox(
  box: BoxPlace,
  dx: number,
  dy: number,
  others: readonly BoxPlace[],
  distance: SnapDistance,
): { place: BoxPlace; guides: Guides } {
  const along = (axis: 'x' | 'y', size: number, by: number) => {
    const at = clamp(box[axis] + by, 0, 1 - size)
    const found = snap([at + size / 2, at, at + size], lines(others, axis), distance[axis])
    const snapped = found ? at + found.by : at
    // A guide that would push the box off the slide isn't used.
    const fits = snapped >= -1e-9 && snapped + size <= 1 + 1e-9
    return { at: fits ? clamp(snapped, 0, 1 - size) : at, line: fits && found ? found.line : null }
  }
  const x = along('x', box.width, dx)
  const y = along('y', box.height, dy)
  return { place: { ...box, x: x.at, y: y.at }, guides: { x: x.line, y: y.line } }
}

/** Moves one or two edges of a box; the opposite ones stay where they are. */
export function resizeBox(
  box: BoxPlace,
  edges: ResizeEdges,
  dx: number,
  dy: number,
  others: readonly BoxPlace[],
  distance: SnapDistance,
): { place: BoxPlace; guides: Guides } {
  const along = (axis: 'x' | 'y', size: number, edge: 'start' | 'end' | null, by: number) => {
    const start = box[axis]
    const end = start + size
    if (!edge) return { start, end, line: null }
    const [low, high] = edge === 'start' ? [0, end - SMALLEST] : [start + SMALLEST, 1]
    const at = clamp((edge === 'start' ? start : end) + by, low, high)
    const found = snap([at], lines(others, axis), distance[axis])
    const line = found && found.line >= low && found.line <= high ? found.line : null
    const moved = line ?? at
    return edge === 'start' ? { start: moved, end, line } : { start, end: moved, line }
  }
  const x = along('x', box.width, edges.x && (edges.x === 'left' ? 'start' : 'end'), dx)
  const y = along('y', box.height, edges.y && (edges.y === 'top' ? 'start' : 'end'), dy)
  return {
    place: { x: x.start, y: y.start, width: x.end - x.start, height: y.end - y.start },
    guides: { x: x.line, y: y.line },
  }
}
