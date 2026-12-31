<script setup lang="ts">
import { FADE_MS, type SlideLayout } from '@wallwriting/core'
import { useElementSize, useWakeLock } from '@vueuse/core'

// A slide filling the screen, on the display window or full-screen in the
// editor's tab. With fade, the new slide fades in over the old one; null fades
// out to black.
const props = defineProps<{ layout: SlideLayout | null; fade: boolean }>()

const box = useTemplateRef<HTMLElement>('box')
const { width, height } = useElementSize(box)

/** A new key for each slide, so the old one stays under it while it fades in. */
const shown = shallowRef<{ key: number; layout: SlideLayout } | null>(null)
let key = 0
watch(
  () => props.layout,
  (layout) => (shown.value = layout ? { key: ++key, layout } : null),
  { immediate: true },
)
const slideWidth = computed(() => {
  const layout = shown.value?.layout
  return layout ? Math.min(width.value, (height.value * layout.width) / layout.height) : 0
})

const { isSupported, request, release } = useWakeLock()
onMounted(() => {
  if (isSupported.value) void request('screen').catch(() => {})
})
onBeforeUnmount(() => void release().catch(() => {}))
</script>

<template>
  <div
    ref="box"
    class="relative h-full w-full overflow-hidden bg-black"
    :style="{ '--fade': `${fade ? FADE_MS : 0}ms` }"
    :class="shown ? '' : 'to-black'"
  >
    <Transition name="slide" :css="fade">
      <div
        v-if="shown"
        :key="shown.key"
        class="absolute inset-0 flex items-center justify-center bg-black"
        data-testid="shown-slide"
      >
        <SlideView :layout="shown.layout" :width="slideWidth" />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.slide-enter-active,
.slide-leave-active {
  transition: opacity var(--fade) linear;
}
/* The old slide stays solid underneath, so the screen never dips to black between two. */
.slide-enter-active {
  z-index: 1;
}
.slide-enter-from,
.to-black .slide-leave-to {
  opacity: 0;
}
</style>
