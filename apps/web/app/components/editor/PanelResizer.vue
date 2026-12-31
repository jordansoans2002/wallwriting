<script setup lang="ts">
// A drag handle for a side panel's width, in px. Nuxt UI's Splitter keeps panel
// sizes as proportions, so a panel would shrink whenever another panel opens;
// this keeps the width the user chose. Arrow keys resize it too. With `top`, it's
// the top edge of a panel instead, and the size is its height.
const props = defineProps<{ min: number; max: number; label: string; top?: boolean }>()
const width = defineModel<number>({ required: true })

const dragging = ref(false)
const STEP = 16

function clamp(value: number) {
  return Math.round(Math.min(Math.max(value, props.min), Math.max(props.min, props.max)))
}

function onPointerDown(event: PointerEvent) {
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  const start = props.top ? event.clientY : event.clientX
  const startWidth = Math.min(width.value, props.max)
  dragging.value = true

  const move = (e: PointerEvent) =>
    (width.value = clamp(startWidth + (props.top ? start - e.clientY : e.clientX - start)))
  const up = () => {
    dragging.value = false
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', up)
    handle.removeEventListener('pointercancel', up)
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', up)
  handle.addEventListener('pointercancel', up)
}

function onKeydown(event: KeyboardEvent) {
  const current = Math.min(width.value, props.max)
  if (event.key === (props.top ? 'ArrowDown' : 'ArrowLeft')) width.value = clamp(current - STEP)
  else if (event.key === (props.top ? 'ArrowUp' : 'ArrowRight')) width.value = clamp(current + STEP)
  else return
  event.preventDefault()
}
</script>

<template>
  <div
    role="separator"
    :aria-orientation="top ? 'horizontal' : 'vertical'"
    tabindex="0"
    :aria-label="label"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="Math.min(width, max)"
    class="shrink-0 touch-none transition-colors hover:bg-primary/40 focus-visible:bg-primary/60 focus-visible:outline-none"
    :class="[
      top ? 'h-1.5 cursor-row-resize border-t border-default' : 'w-1 cursor-col-resize',
      dragging && 'bg-primary/60',
    ]"
    @pointerdown="onPointerDown"
    @keydown="onKeydown"
  />
</template>
