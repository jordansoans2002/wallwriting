<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import type { PreviewSlide } from '~/lib/preview/slides'
import { useEditorStore } from '~/stores/editor'
import { useLiveStore } from '~/stores/live'
import { usePreviewLinkStore } from '~/stores/preview-link'

// The preview strip below the lyrics: every slide of the song, all the same size,
// with its section label underneath (docs/features/preview.md). The minimise
// button collapses it to a thin bar (docs/tech/ui.md#screen-layout).
// `compact`: phones, with smaller slides and touch-sized buttons.
const props = defineProps<{ slides: PreviewSlide[]; compact?: boolean }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const link = usePreviewLinkStore()
const editor = useEditorStore()
const live = useLiveStore()

/** The slide on the display, when it's one of this song's; -1 for none. */
const onScreen = computed(() =>
  live.onScreen && live.onScreen.itemId === editor.selectedId ? live.onScreen.index : -1,
)
function present(index: number) {
  if (live.on && editor.selectedId) live.showPreviewSlide(editor.selectedId, index)
}

const view = ref<'audience' | 'stage'>('audience')

const warningCount = computed(() => props.slides.filter((s) => s.warnings.length).length)

// Slides fill the strip's height, so dragging the divider makes them bigger.
const strip = useTemplateRef<HTMLElement>('strip')
const { width: stripWidth, height: stripHeight } = useElementSize(strip)
// Room for the label below and the selection ring above (pt-1).
const LABEL_SPACE = 32
const aspect = computed(() => {
  const layout = props.slides[0]?.layout
  return layout ? layout.width / layout.height : 16 / 9
})
const slideWidth = computed(() =>
  Math.max(props.compact ? 64 : 120, Math.round((stripHeight.value - LABEL_SPACE) * aspect.value)),
)

// Keeps the current slide in the middle. It glides when another slide becomes
// current, and jumps when the strip itself changes (opened, resized). Lyrics
// shown on several slides (a repeated chorus) don't scroll the strip.
function centre(behavior: ScrollBehavior) {
  const box = strip.value
  const [index, ...others] = link.current
  if (!box || index === undefined || others.length > 0) return
  scrollTo(box, index, behavior)
}
function scrollTo(box: HTMLElement, index: number, behavior: ScrollBehavior) {
  const slide = box.querySelectorAll('figure')[index]
  if (!slide) return
  const left = slide.offsetLeft - (box.clientWidth - slide.offsetWidth) / 2
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  box.scrollTo({ left, behavior: still ? 'instant' : behavior })
}
// While presenting, the strip goes along with the display.
watch(
  onScreen,
  (index) => {
    if (strip.value && index >= 0) scrollTo(strip.value, index, 'smooth')
  },
  { flush: 'post' },
)
// A clicked slide stays under the pointer until the pointer leaves the strip.
let centredClick: typeof link.clicked = null
watch(
  [() => link.current.join(), () => link.clicked, () => props.slides.length],
  () => {
    if (!link.clicked) centre('smooth')
  },
  { flush: 'post' },
)
function pointerLeft(event: PointerEvent) {
  // A finger "leaves" as soon as it lifts, which would move the slide on every tap.
  if (event.pointerType === 'touch' || !link.clicked || link.clicked === centredClick) return
  centredClick = link.clicked
  centre('smooth')
}
watch([strip, slideWidth, stripWidth], () => centre('instant'), { flush: 'post' })

function labelOf(slide: PreviewSlide) {
  if (slide.kind === 'title') return t('preview.titleSlide')
  const label = slide.label || t('preview.start')
  return slide.continued ? t('preview.continued', { label }) : label
}

function show(which: 'audience' | 'stage') {
  view.value = which
  open.value = true
}
</script>

<template>
  <section
    :aria-label="t('preview.label')"
    class="flex w-full flex-col border-t border-default bg-muted/40"
    :class="open ? 'h-full min-h-0' : 'shrink-0'"
  >
    <div class="flex shrink-0 items-center gap-2 py-2" :class="compact ? 'px-2' : 'px-4'">
      <UFieldGroup :size="compact ? 'lg' : 'sm'">
        <UButton
          :color="open && view === 'audience' ? 'primary' : 'neutral'"
          :variant="open && view === 'audience' ? 'soft' : 'outline'"
          :aria-pressed="open && view === 'audience'"
          @click="show('audience')"
        >
          {{ t('preview.audience') }}
        </UButton>
        <!-- Stage preview: Phase 4. -->
        <UButton color="neutral" variant="outline" disabled>{{ t('preview.stage') }}</UButton>
      </UFieldGroup>
      <UBadge v-if="warningCount" color="warning" variant="soft" icon="i-lucide-triangle-alert">
        {{ t('preview.warnings', warningCount) }}
      </UBadge>
      <span v-if="open && link.notShown" class="min-w-0 truncate text-sm text-muted" role="status">
        {{ t('preview.notShown') }}
      </span>
      <div class="flex-1" />
      <UTooltip v-if="open" :text="t('preview.minimise')">
        <UButton
          icon="i-lucide-minimize-2"
          color="neutral"
          variant="ghost"
          :size="compact ? 'lg' : 'sm'"
          :aria-label="t('preview.minimise')"
          @click="open = false"
        />
      </UTooltip>
    </div>

    <div
      v-if="open"
      ref="strip"
      class="relative flex min-h-0 flex-1 items-start overflow-x-auto pt-1 pb-2"
      :class="compact ? 'gap-2 px-2' : 'gap-3 px-4'"
      @pointerleave="pointerLeft"
    >
      <figure
        v-for="(slide, i) in slides"
        :key="slide.id"
        class="flex shrink-0 cursor-pointer flex-col items-center gap-1"
        :aria-current="link.current.includes(i) || undefined"
        @click="link.clickSlide(i)"
        @dblclick="present(i)"
      >
        <div
          class="relative rounded-sm"
          :class="
            onScreen === i
              ? 'ring-4 ring-error'
              : link.current.includes(i)
                ? 'ring-3 ring-primary'
                : 'ring-1 ring-accented'
          "
        >
          <SlideView :layout="slide.layout" :width="slideWidth" />
          <UBadge
            v-if="slide.warnings.length"
            color="warning"
            variant="solid"
            size="sm"
            class="absolute top-1.5 right-1.5"
            :title="slide.warnings.map((w) => t(`preview.warning.${w}`)).join(' · ')"
          >
            {{ t(`preview.warning.${slide.warnings[0]}`) }}
          </UBadge>
        </div>
        <figcaption
          class="text-xs"
          :class="link.current.includes(i) ? 'font-semibold text-primary' : 'text-muted'"
        >
          {{ labelOf(slide) }}
          <span v-if="onScreen === i" class="font-semibold text-error">
            · {{ t('live.onScreen') }}
          </span>
        </figcaption>
      </figure>
      <p v-if="slides.length === 0" class="text-sm text-muted">{{ t('preview.empty') }}</p>
    </div>
  </section>
</template>
