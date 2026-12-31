// Which slides show a line of the lyrics, so the preview can follow the cursor
// (docs/features/preview.md#cursor-and-click).

import type { SongSlide } from './sequence'
import { splitLyrics, type BreakRules } from './slides'

export interface SlidesAtLine {
  /** Places in the given slides, in order; a repeated chorus has several. */
  slides: number[]
  /** The line's section has lyrics, but isn't in the presentation (an unselected stanza). */
  notShown: boolean
}

/**
 * The slides showing a line of one version's lyrics. A line that isn't on a
 * slide itself belongs to the slide before it in its section (a blank line or
 * break marker), or else to the section's first slide (its label).
 *
 * `slides` may have gaps for slides without lyrics, such as the title slide.
 */
export function slidesAtLine(
  slides: readonly (SongSlide | undefined)[],
  position: 0 | 1,
  lyrics: string,
  rules: BreakRules,
  line: number,
): SlidesAtLine {
  const sections = splitLyrics(lyrics, rules)
  const at = Math.max(
    0,
    sections.findLastIndex((s) => s.line <= line),
  )
  const section = sections[at]
  if (!section) return { slides: [], notShown: false }
  const end = sections[at + 1]?.line ?? Infinity

  // By line numbers, as lines per slide may have cut the section's slides further.
  const inSection = slides.flatMap((slide, index) => {
    const from = slide?.versions[position]?.fromLine
    return from !== undefined && from >= section.line && from < end ? [{ index, from }] : []
  })
  if (inSection.length === 0) return { slides: [], notShown: section.slides.length > 0 }

  const starts = inSection.map((s) => s.from)
  const before = starts.filter((from) => from <= line)
  const from = before.length > 0 ? Math.max(...before) : Math.min(...starts)
  return { slides: inSection.filter((s) => s.from === from).map((s) => s.index), notShown: false }
}
