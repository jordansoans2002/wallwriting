// Every slide of a presentation, in order: each song's slides, with blank
// slides before, between and after (docs/features/export.md#audience-ppt). The
// PPT export and the live display show these.

import type { SongWarning } from '../lyrics/sequence'
import type { Presentation, SongItem } from '../model/presentation'
import { resolveSettings, type SettingsContext } from '../settings/resolve'
import type { SlideLayout } from './layout'
import { layoutSong, slideWarnings, type SlideWarning } from './song'
import { slideStyleFrom } from './style'
import type { TextMeasurer } from './fit'

export interface PresentationSlide {
  kind: 'title' | 'lyrics' | 'blank'
  /** The song it's grouped under. A blank between songs belongs to the song before it. */
  itemId: string
  /** The section label, e.g. "Chorus"; null for none. */
  label: string | null
  /** Position among the song's lyrics slides, from 1; 0 on title and blank slides. */
  number: number
  layout: SlideLayout
  /** Without a measurer, the width and wrapping checks are skipped. */
  warnings: SlideWarning[]
}

export interface PresentationSong {
  item: SongItem
  /** The title-bar text, or the song's own first title; empty when it has none. */
  title: string
  /** How many lyrics slides it has. */
  lyricsSlides: number
  /** Problems with its stanza selection, or with pairing its versions. */
  warnings: SongWarning[]
}

/** Why a song has no slides. */
export type LeftOutReason =
  /** It has lyrics, but no version is chosen. */
  | 'no-versions'
  /** Nothing to show: no lyrics in the versions chosen, and no title slide. */
  | 'empty'

export interface LaidOutPresentation {
  width: number
  height: number
  /** The background of all songs (one song can have its own). */
  background: string
  slides: PresentationSlide[]
  /** The songs with slides, in order. */
  songs: PresentationSong[]
  leftOut: { item: SongItem; reason: LeftOutReason }[]
  fade: boolean
}

export interface PresentationLayoutOptions {
  /** The settings of the preset the presentation uses. */
  preset?: SettingsContext['preset']
  measurer?: TextMeasurer
  /** Only this song, with no blank slides, to paste into another PPT. */
  onlyItemId?: string
}

/** Lays out a whole presentation, or one song of it. */
export function layoutPresentation(
  presentation: Presentation,
  options: PresentationLayoutOptions = {},
): LaidOutPresentation {
  const changes = presentation.settings?.changes
  const context: SettingsContext = {
    ...(options.preset && { preset: options.preset }),
    ...(changes && { presentation: changes }),
  }
  const { values } = resolveSettings(context)
  const style = slideStyleFrom(values)
  const single = options.onlyItemId !== undefined
  const items = single
    ? presentation.items.filter((i) => i.id === options.onlyItemId)
    : presentation.items

  const songs: PresentationSong[] = []
  const leftOut: LaidOutPresentation['leftOut'] = []
  const groups: { itemId: string; slides: PresentationSlide[] }[] = []
  for (const item of items) {
    const title = titleOf(item)
    const reason = leftOutReason(item, title)
    if (reason) {
      leftOut.push({ item, reason })
      continue
    }
    // A presentation has one slide size, so a song can't have its own.
    const sized: SongItem = {
      ...item,
      settings: { ...item.settings, aspectRatio: values.aspectRatio },
    }
    const laid = layoutSong(sized, {
      context,
      ...(options.measurer && { measurer: options.measurer }),
    })
    if (laid.slides.length === 0) {
      leftOut.push({ item, reason: 'empty' })
      continue
    }
    let number = 0
    const slides = laid.slides.map((s): PresentationSlide => {
      if (s.kind === 'lyrics') number++
      return {
        kind: s.kind,
        itemId: item.id,
        label: s.slide?.label ?? null,
        number: s.kind === 'lyrics' ? number : 0,
        layout: s.layout,
        warnings: slideWarnings(s),
      }
    })
    songs.push({ item, title, lyricsSlides: number, warnings: laid.warnings })
    groups.push({ itemId: item.id, slides })
  }

  if (values.blankBetweenSongs && !single) {
    const blank = (itemId: string): PresentationSlide => ({
      kind: 'blank',
      itemId,
      label: null,
      number: 0,
      warnings: [],
      layout: {
        width: style.width,
        height: style.height,
        background: style.background,
        shapes: [],
        boxes: [],
        warnings: [],
      },
    })
    groups[0]?.slides.unshift(blank(groups[0].itemId))
    for (const g of groups) g.slides.push(blank(g.itemId))
  }

  return {
    width: style.width,
    height: style.height,
    background: style.background,
    slides: groups.flatMap((g) => g.slides),
    songs,
    leftOut,
    fade: values.fade,
  }
}

function titleOf(item: SongItem): string {
  return item.title.trim() || item.song.titles.find((t) => t.trim())?.trim() || ''
}

function leftOutReason(item: SongItem, title: string): LeftOutReason | null {
  const shown = item.song.versions.filter((v) => item.shownVersions.includes(v.id))
  if (shown.some((v) => v.lyrics.trim())) return null
  if (shown.length === 0 && item.song.versions.some((v) => v.lyrics.trim())) return 'no-versions'
  // A title with no lyrics still makes a title slide.
  return title ? null : 'empty'
}
