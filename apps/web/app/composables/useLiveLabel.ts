import type { PresentationSlide } from '@wallwriting/core'
import { useLiveStore } from '~/stores/live'

/** What a slide is called while presenting. */
export function useLiveLabel() {
  const { t } = useI18n()
  const live = useLiveStore()

  /** Within its song: "Chorus", "1 (cont.)", "Title"; empty for a slide without a section label. */
  function shortLabel(slide: PresentationSlide): string {
    if (slide.kind === 'blank') return t('live.blank')
    if (slide.kind === 'title') return t('live.titleSlide')
    if (!slide.label) return ''
    return slide.continued ? t('preview.continued', { label: slide.label }) : slide.label
  }

  /** On its own: "Amazing Grace · 1 · 2 / 8". */
  function labelOf(slide: PresentationSlide): string {
    const of = live.laid?.songs.find((s) => s.item.id === slide.itemId)?.lyricsSlides ?? 0
    return [
      live.titleOf(slide.itemId) || t('live.untitled'),
      shortLabel(slide),
      slide.kind === 'lyrics' && of > 0 ? t('live.position', { n: slide.number, of }) : '',
    ]
      .filter(Boolean)
      .join(' · ')
  }

  return { shortLabel, labelOf }
}
