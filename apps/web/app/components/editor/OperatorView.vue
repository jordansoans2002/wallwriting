<script setup lang="ts">
import type { PresentationSlide } from '@wallwriting/core'
import { useElementSize } from '@vueuse/core'
import { useEditorStore } from '~/stores/editor'
import { useLiveStore } from '~/stores/live'
import { useServiceStore } from '~/stores/service'

// Running the service (docs/features/live-display.md#operator-view): the slide
// on screen, large, between the previous and next ones, and every slide below.
// One click shows a slide. `compact`: small screens, without the previous slide.
const props = defineProps<{ compact?: boolean }>()

const { t } = useI18n()
const editor = useEditorStore()
const live = useLiveStore()
const service = useServiceStore()
const { shortLabel, labelOf } = useLiveLabel()

const main = useTemplateRef<HTMLElement>('main')
const { width, height } = useElementSize(main)
const aspect = computed(() => (live.laid ? live.laid.width / live.laid.height : 16 / 9))
/** Large, but leaving at least half the height for all the slides. */
const currentWidth = computed(() => {
  // The three slides are 1, 0.6 and 0.36 of this wide, with 72 px around and between them.
  const across = props.compact ? width.value * 0.58 : (width.value - 72) / 1.96
  return Math.max(120, Math.floor(Math.min(across, height.value * 0.45 * aspect.value)))
})
const nextWidth = computed(() => Math.floor(currentWidth.value * 0.6))
const previousWidth = computed(() => Math.floor(currentWidth.value * 0.36))
const thumbWidth = computed(() => (props.compact ? 104 : 144))

const current = computed(() => {
  const { state } = live
  return state.aside ?? state.shown?.slide ?? null
})
/** The text is cleared here too; a black screen shows the slide behind it, dimmed. */
const currentLayout = computed(() => {
  if (!current.value) return null
  const { layout } = current.value
  return live.state.textCleared ? { ...layout, shapes: [], boxes: [] } : layout
})
const slideAt = (at: number | null) => (at === null ? null : (live.slides[at] ?? null))
const previous = computed(() => slideAt(live.place.previous))
const next = computed(() => slideAt(live.place.next))

/** A song's slides, with the service slides placed around it: they have no heading of their own. */
interface Row {
  /** The song it's under; empty when there are no songs. */
  id: string
  title: string
  slides: { at: number; slide: PresentationSlide }[]
}
const rows = computed<Row[]>(() => {
  const songs = new Map(live.laid?.songs.map((s) => [s.item.id, s]))
  const all: Row[] = []
  let row: Row | null = null
  live.slides.forEach((slide, at) => {
    const song = songs.get(slide.itemId)
    if (!row || (song && row.id && row.id !== slide.itemId)) {
      row = { id: '', title: '', slides: [] }
      all.push(row)
    }
    // Slides before the first song share its row.
    if (song && !row.id) {
      row.id = slide.itemId
      // Numbered as in the Songs panel.
      row.title = t('live.songNumber', {
        n: editor.items.findIndex((i) => i.id === slide.itemId) + 1,
        title: song.title || t('live.untitled'),
      })
    }
    row.slides.push({ at, slide })
  })
  return all
})
const isSelected = (row: Row) => !editor.openSlideId && row.id === editor.selectedId
const captionOf = (slide: PresentationSlide) =>
  slide.kind === 'service' ? live.titleOf(slide.itemId) || t('slides.untitled') : shortLabel(slide)

/** Shows a slide, and opens its song or service slide in the settings panels. */
function show(slide: PresentationSlide, at: number) {
  clicked = at
  live.showAt(at)
  if (editor.items.some((i) => i.id === slide.itemId)) editor.select(slide.itemId)
  else service.open(slide.itemId)
}
/** The slide just clicked: the list stays still, so a second click can't land on another. */
let clicked: number | null = null

// A song clicked in the Songs panel scrolls to the top. The slide on screen goes to
// the middle, unless it's in view already with the row after it.
const list = useTemplateRef<HTMLElement>('list')
const behavior = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
watch(
  () => live.scrollTo,
  (to) => {
    const found = to && list.value?.querySelector(`[data-item="${to.itemId}"]`)
    found?.scrollIntoView({ block: 'start', behavior: behavior() })
  },
)
function showOnScreen(how: ScrollBehavior) {
  const slide = list.value?.querySelector('[data-on-screen="true"]')
  if (!list.value || !slide) return
  const box = list.value.getBoundingClientRect()
  const { top, bottom, height: row } = slide.getBoundingClientRect()
  if (top >= box.top && bottom + row <= box.bottom) return
  slide.scrollIntoView({ block: 'center', behavior: how })
}
watch(
  () => live.onScreen?.at,
  (at) => {
    if (at !== clicked) showOnScreen(behavior())
    clicked = null
  },
  { flush: 'post' },
)
onMounted(() => showOnScreen('instant'))
</script>

<template>
  <div
    ref="main"
    class="flex min-h-0 flex-1 flex-col"
    role="region"
    :aria-label="t('live.view.operator')"
  >
    <div
      class="flex shrink-0 items-end border-b border-default"
      :class="compact ? 'gap-2 p-2' : 'gap-5 p-4'"
    >
      <!-- Keeps its space at the start, so the slide on screen doesn't move. -->
      <figure
        v-if="!compact"
        class="flex shrink-0 flex-col gap-2 select-none"
        :class="previous && 'cursor-pointer'"
        :style="{ width: `${previousWidth}px` }"
        data-testid="operator-previous"
        @click="live.step(-1)"
      >
        <figcaption class="truncate text-sm font-semibold text-muted">
          {{ t('live.previousSlide') }} · {{ previous ? labelOf(previous) : t('live.beginning') }}
        </figcaption>
        <SlideView
          v-if="previous"
          :layout="previous.layout"
          :width="previousWidth"
          class="rounded-sm ring-1 ring-accented"
        />
        <div
          v-else
          class="rounded-sm border border-dashed border-accented"
          :style="{ aspectRatio: aspect }"
        />
      </figure>

      <figure class="flex shrink-0 flex-col gap-2" data-testid="operator-current">
        <figcaption
          class="truncate text-sm font-semibold text-error"
          :style="{ width: `${currentWidth}px` }"
        >
          {{ t('live.onScreen') }}
          <template v-if="current">· {{ labelOf(current) }}</template>
        </figcaption>
        <div class="relative rounded-sm bg-black ring-4 ring-error">
          <SlideView
            v-if="currentLayout"
            :layout="currentLayout"
            :width="currentWidth"
            :class="live.state.black && 'opacity-25'"
          />
          <UBadge
            v-if="live.state.black || live.state.textCleared"
            color="error"
            class="absolute top-2 left-2"
            :label="live.state.black ? t('live.blackScreen') : t('live.textCleared')"
          />
        </div>
      </figure>

      <div class="flex min-w-0 flex-col gap-2">
        <figure
          class="flex flex-col gap-2 select-none"
          :class="next && 'cursor-pointer'"
          data-testid="operator-next"
          @click="live.step(1)"
        >
          <figcaption
            class="truncate text-sm font-semibold"
            :style="{ maxWidth: `${nextWidth}px` }"
          >
            {{ t('live.nextSlide') }} · {{ next ? labelOf(next) : t('live.end') }}
          </figcaption>
          <SlideView
            v-if="next"
            :layout="next.layout"
            :width="nextWidth"
            class="rounded-sm ring-1 ring-accented"
          />
        </figure>
        <p
          v-if="!compact"
          class="text-xs text-muted"
          :style="{ maxWidth: `${Math.max(nextWidth, 240)}px` }"
        >
          {{ t('live.keys') }}
        </p>
      </div>
    </div>

    <div
      ref="list"
      class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto"
      :class="compact ? 'p-2' : 'p-4'"
      role="region"
      :aria-label="t('live.allSlides')"
    >
      <section
        v-for="row in rows"
        :key="row.id"
        :data-item="row.id"
        :aria-label="row.title || t('panels.slides')"
        class="flex shrink-0 scroll-mt-4 flex-col gap-2 select-none"
      >
        <h3
          v-if="row.title"
          class="truncate text-sm font-semibold"
          :class="isSelected(row) ? 'text-primary' : 'text-highlighted'"
        >
          {{ row.title }}
        </h3>
        <!-- Padding for the red ring. -->
        <div class="flex flex-wrap gap-3 p-1">
          <figure
            v-for="{ at, slide } in row.slides"
            :key="at"
            class="flex scroll-mt-4 cursor-pointer flex-col items-center gap-1.5"
            :data-item="slide.kind === 'service' ? slide.itemId : undefined"
            :data-on-screen="live.onScreen?.at === at"
            @click="show(slide, at)"
          >
            <SlideView
              :layout="slide.layout"
              :width="thumbWidth"
              class="rounded-sm"
              :class="
                live.onScreen?.at === at
                  ? 'ring-4 ring-error'
                  : slide.kind === 'service'
                    ? 'outline-2 outline-offset-2 outline-accented outline-dashed'
                    : 'ring-1 ring-accented'
              "
            />
            <figcaption
              class="truncate text-center text-xs"
              :style="{ maxWidth: `${thumbWidth}px` }"
              :class="live.onScreen?.at === at ? 'font-semibold text-error' : 'text-muted'"
            >
              {{ live.onScreen?.at === at ? t('live.onScreen') : captionOf(slide) }}
            </figcaption>
          </figure>
        </div>
      </section>
    </div>
  </div>
</template>
