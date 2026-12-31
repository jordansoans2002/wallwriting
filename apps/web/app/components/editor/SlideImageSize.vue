<script setup lang="ts">
import { imageScales, type ServiceSlide } from '@wallwriting/core'
import { useServiceStore } from '~/stores/service'

// How large the background image is: from all of it showing, with the
// background colour around it, to enlarged (docs/features/service-slides.md#images).
const props = defineProps<{ slide: ServiceSlide }>()
const { t } = useI18n()
const service = useServiceStore()

const image = computed(() => props.slide.design.image)
const range = computed(() =>
  image.value ? imageScales(image.value, service.frame) : { min: 1, max: 1 },
)
const scale = computed({
  get: () => Math.min(range.value.max, Math.max(range.value.min, image.value?.scale ?? 1)),
  set: (value: number) => service.resizeImage(props.slide, value),
})
/** The image has the slide's shape: showing all of it also fills the slide. */
const sameShape = computed(() => range.value.min > 0.999)
const near = (a: number, b: number) => Math.abs(a - b) < 0.005

/** The slider's steps aren't on 1 exactly, so near it the image fills the slide. */
function setScale(value: number | undefined) {
  if (value !== undefined) scale.value = Math.abs(value - 1) < 0.02 ? 1 : value
}
</script>

<template>
  <div
    role="group"
    :aria-label="t('slides.imageSize')"
    class="flex w-full max-w-xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-2 text-sm"
  >
    <span class="text-muted">{{ t('slides.imageSize') }}</span>
    <USlider
      :model-value="scale"
      :min="range.min"
      :max="range.max"
      :step="0.01"
      size="sm"
      class="min-w-28 flex-1"
      :aria-label="t('slides.imageSize')"
      @update:model-value="setScale"
    />
    <UButton
      v-if="!sameShape"
      size="sm"
      color="neutral"
      :variant="near(scale, range.min) ? 'soft' : 'outline'"
      :aria-pressed="near(scale, range.min)"
      :label="t('slides.wholeImage')"
      @click="scale = range.min"
    />
    <UButton
      size="sm"
      color="neutral"
      :variant="near(scale, 1) ? 'soft' : 'outline'"
      :aria-pressed="near(scale, 1)"
      :label="t('slides.fillSlide')"
      @click="scale = 1"
    />
  </div>
</template>
