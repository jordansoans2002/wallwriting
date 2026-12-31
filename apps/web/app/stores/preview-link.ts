import { breakRulesOf, slidesAtLine } from '@wallwriting/core'
import { defineStore } from 'pinia'
import { useEditorStore } from '~/stores/editor'

/**
 * Links the lyrics boxes and the preview strip (docs/features/preview.md#cursor-and-click):
 * the strip follows the lyrics cursor, and clicking a slide shows its lines in
 * both boxes. Whichever was used last decides the current slide.
 */
export const usePreviewLinkStore = defineStore('preview-link', () => {
  const editor = useEditorStore()

  /** The lyrics cursor, in the box it was last in. */
  const cursor = ref<{ versionId: string; line: number } | null>(null)
  /** The slide clicked since the cursor last moved. A new object for every click. */
  const clicked = shallowRef<{ index: number } | null>(null)

  watch(
    () => editor.selectedId,
    () => {
      cursor.value = null
      clicked.value = null
    },
    { flush: 'sync' },
  )

  /** `focused` is false when the text changed from outside, e.g. Detect sections. */
  function cursorMoved(versionId: string, line: number, focused: boolean) {
    if (!focused && cursor.value?.versionId !== versionId) return
    cursor.value = { versionId, line }
    if (focused) clicked.value = null
  }

  function clickSlide(index: number) {
    clicked.value = { index }
  }

  const atCursor = computed(() => {
    const item = editor.selected
    const at = cursor.value
    if (!item || !at) return null
    const position = item.shownVersions.indexOf(at.versionId)
    const version = item.song.versions.find((v) => v.id === at.versionId)
    if ((position !== 0 && position !== 1) || !version) return null
    return slidesAtLine(
      editor.preview.slides.map((s) => s.slide),
      position,
      version.lyrics,
      breakRulesOf(item.song.settings),
      at.line,
    )
  })

  /**
   * The current slides' places in the strip: several when the same lyrics are
   * shown more than once, such as a repeated chorus; none when the cursor isn't
   * on any slide.
   */
  const current = computed<number[]>(() => {
    const { slides } = editor.preview
    if (slides.length === 0) return []
    if (!clicked.value) return atCursor.value ? atCursor.value.slides : [0]
    const index = Math.min(clicked.value.index, slides.length - 1)
    const lines = (i: number) => slides[i]?.slide?.versions.map((v) => v?.fromLine ?? '-').join()
    const shown = lines(index)
    if (shown === undefined) return [index]
    return slides.flatMap((_, i) => (lines(i) === shown ? [i] : []))
  })

  /** The cursor is in a stanza that isn't in this presentation. */
  const notShown = computed(() => !clicked.value && (atCursor.value?.notShown ?? false))

  return { clicked, cursorMoved, clickSlide, current, notShown }
})
