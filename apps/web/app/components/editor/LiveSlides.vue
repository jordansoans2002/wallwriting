<script setup lang="ts">
import { unfilledBoxes, type PresentationSlide, type ServiceSlide } from '@wallwriting/core'
import { useElementSize, useLocalStorage } from '@vueuse/core'
import { useEditorStore } from '~/stores/editor'
import { useLiveStore } from '~/stores/live'
import { useServiceStore } from '~/stores/service'

// Every service slide, hidden ones too, at the bottom left of the operator view
// (docs/tech/ui.md#service-slides): click to show it at any time, or the pencil
// to change its details in Slide settings without showing it.
const { t } = useI18n()
const editor = useEditorStore()
const live = useLiveStore()
const service = useServiceStore()
const { right } = useEditorLayout()

const height = useLocalStorage('wallwriting:live-slides-height', 260)
const MIN = 110
const section = useTemplateRef<HTMLElement>('section')
const { height: columnHeight } = useElementSize(() => section.value?.parentElement)
/** The panel above keeps some room. */
const max = computed(() => Math.max(MIN, columnHeight.value - 200))
const shownHeight = computed(() => Math.max(MIN, Math.min(height.value, max.value)))

const grid = useTemplateRef<HTMLElement>('grid')
const { width } = useElementSize(grid)
const GAP = 12
const thumbWidth = computed(() => Math.max(60, Math.floor((width.value - GAP) / 2)))

const cards = computed(() =>
  service.slides.flatMap((slide): { slide: ServiceSlide; laid: PresentationSlide }[] => {
    const laid = live.services.find((s) => s.itemId === slide.id)
    return laid ? [{ slide, laid }] : []
  }),
)
const nameOf = (slide: ServiceSlide) => slide.design.name.trim() || t('slides.untitled')

/** Selects a slide, with the first detail still to fill in, or the first that changes each week. */
function select(slide: ServiceSlide) {
  const box = unfilledBoxes(slide)[0] ?? slide.design.boxes.find((b) => b.weekly)
  service.open(slide.id, box?.id ?? null)
}
function show(slide: ServiceSlide) {
  live.showService(slide.id)
  select(slide)
}
/** Opens Slide settings, at one of its boxes. */
function edit(slide: ServiceSlide, boxId?: string) {
  if (boxId) service.open(slide.id, boxId)
  else select(slide)
  right.value = 'song-settings'
}
</script>

<template>
  <EditorPanelResizer v-model="height" top :min="MIN" :max="max" :label="t('live.resizeSlides')" />
  <section
    ref="section"
    :aria-label="t('panels.slides')"
    class="flex shrink-0 flex-col gap-2 overflow-y-auto bg-muted/40 p-3"
    :style="{ height: `${shownHeight}px` }"
  >
    <div>
      <h2 class="font-semibold text-highlighted">{{ t('panels.slides') }}</h2>
      <p class="text-xs text-muted">{{ t('live.slidesHint') }}</p>
    </div>
    <ul ref="grid" class="grid grid-cols-2 select-none" :style="{ gap: `${GAP}px` }">
      <li v-for="{ slide, laid } in cards" :key="slide.id" class="flex min-w-0 flex-col gap-1">
        <button
          type="button"
          class="cursor-pointer rounded-sm focus-visible:outline-none"
          :class="
            live.onScreen?.itemId === slide.id
              ? 'ring-4 ring-error'
              : editor.openSlideId === slide.id
                ? 'ring-3 ring-primary'
                : 'ring-1 ring-accented'
          "
          :aria-label="nameOf(slide)"
          :aria-current="editor.openSlideId === slide.id || undefined"
          @click="show(slide)"
        >
          <SlideView :layout="laid.layout" :width="thumbWidth" />
        </button>
        <div class="flex items-center gap-1">
          <span class="min-w-0 flex-1 truncate text-xs font-medium">
            <span v-if="live.onScreen?.itemId === slide.id" class="text-error">
              {{ t('live.onScreen') }} ·
            </span>
            {{ nameOf(slide) }}
          </span>
          <UButton
            icon="i-lucide-pencil"
            size="xs"
            color="neutral"
            variant="ghost"
            :aria-label="t('live.editSlide', { name: nameOf(slide) })"
            :title="t('live.editSlide', { name: nameOf(slide) })"
            @click="edit(slide)"
          />
        </div>
        <button
          v-for="box in unfilledBoxes(slide)"
          :key="box.id"
          type="button"
          class="flex cursor-pointer items-start gap-1 text-left text-xs text-toned hover:underline"
          @click="edit(slide, box.id)"
        >
          <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-3.5 shrink-0 text-warning" />
          {{ t('live.unfilled', { name: box.name }) }}
        </button>
      </li>
    </ul>
  </section>
</template>
