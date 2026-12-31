<script setup lang="ts">
import {
  moveBox,
  resizeBox,
  type Guides,
  type ResizeEdges,
  type ServiceSlide,
  type ServiceTextBox,
} from '@wallwriting/core'
import { useElementSize } from '@vueuse/core'
import { useServiceStore } from '~/stores/service'

// The slide, as large as fits, with its text boxes to select, drag and resize.
// A box must be selected before it can be dragged, so it isn't moved by accident
// (docs/features/service-slides.md#designing-a-slide). With no box selected,
// a background image that's larger or smaller than the slide can be dragged.
const props = defineProps<{ slide: ServiceSlide; compact?: boolean }>()
const { t } = useI18n()
const service = useServiceStore()

const layout = computed(() => service.layoutOf(props.slide))
const aspect = computed(() => layout.value.width / layout.value.height)

const room = useTemplateRef<HTMLElement>('room')
const { width: roomWidth, height: roomHeight } = useElementSize(room)
const width = computed(() =>
  Math.max(
    120,
    Math.floor(
      props.compact ? roomWidth.value : Math.min(roomWidth.value, roomHeight.value * aspect.value),
    ),
  ),
)
const height = computed(() => width.value / aspect.value)

/** The boxes where they're drawn: as tall as their text, when that's taller. */
const boxes = computed(() =>
  props.slide.design.boxes.map((b) => ({ b, place: service.placeOf(props.slide, b) })),
)

const isHidden = (b: ServiceTextBox) => b.weekly && !props.slide.details[b.id]?.trim()
/** Room for the image to move, as shares of the slide: below 0 when it's larger than the slide. */
const spare = computed(() => {
  const image = layout.value.image
  if (!image) return { x: 0, y: 0 }
  const { left, top, right, bottom } = image.crop
  return {
    x: 1 - image.width / (1 - left - right) / layout.value.width,
    y: 1 - image.height / (1 - top - bottom) / layout.value.height,
  }
})
const canDragImage = computed(
  () => !service.boxId && (Math.abs(spare.value.x) > 0.001 || Math.abs(spare.value.y) > 0.001),
)

/** How near, in pixels on screen, an edge jumps to a guide. */
const SNAP_PX = 6
const guides = ref<Guides>({ x: null, y: null })

/** Follows the pointer until it's let go; `move` gets the distance from the start. */
function follow(event: PointerEvent, move: (dx: number, dy: number, free: boolean) => void) {
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  const from = { x: event.clientX, y: event.clientY }
  const onMove = (e: PointerEvent) => move(e.clientX - from.x, e.clientY - from.y, e.altKey)
  const done = () => {
    target.removeEventListener('pointermove', onMove)
    target.removeEventListener('pointerup', done)
    target.removeEventListener('pointercancel', done)
    guides.value = { x: null, y: null }
  }
  target.addEventListener('pointermove', onMove)
  target.addEventListener('pointerup', done)
  target.addEventListener('pointercancel', done)
}

/** Drags the box, or the edges given. Alt moves freely, without guides. */
function drag(event: PointerEvent, b: ServiceTextBox, edges?: ResizeEdges) {
  if (event.button !== 0 || service.boxId !== b.id) return
  const before = { ...b }
  const start = service.placeOf(props.slide, b)
  const others = boxes.value.filter((o) => o.b.id !== b.id).map((o) => o.place)
  follow(event, (px, py, free) => {
    const distance = free ? { x: 0, y: 0 } : { x: SNAP_PX / width.value, y: SNAP_PX / height.value }
    const dx = px / width.value
    const dy = py / height.value
    const moved = edges
      ? resizeBox(start, edges, dx, dy, others, distance)
      : moveBox(start, dx, dy, others, distance)
    guides.value = moved.guides
    if (edges) service.resizeBoxTo(props.slide, before, moved.place, edges)
    else service.moveBoxTo(props.slide, before, moved.place)
  })
}

function nudge(event: KeyboardEvent, b: ServiceTextBox) {
  const step = event.shiftKey ? 0.05 : 0.005
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
    event.key
  ]
  if (!by || service.boxId !== b.id) return
  event.preventDefault()
  const from = service.placeOf(props.slide, b)
  const { place } = moveBox(from, by[0]! * step, by[1]! * step, [], { x: 0, y: 0 })
  service.moveBoxTo(props.slide, b, place)
}

/** Pressing beside the boxes: lets go of the selected one, or drags the image. */
function pressBackground(event: PointerEvent) {
  if (event.button !== 0) return
  if (service.boxId) {
    service.boxId = null
    return
  }
  const image = props.slide.design.image
  if (!image || !canDragImage.value) return
  const start = { x: image.focusX, y: image.focusY }
  // Where it sits, from 0 to 1; near the middle it jumps there, unless Alt is held.
  const moved = (from: number, by: number, room: number, free: boolean) => {
    if (Math.abs(room) < 0.5) return from
    const at = Math.min(1, Math.max(0, from + by / room))
    return !free && Math.abs((at - 0.5) * room) < SNAP_PX ? 0.5 : at
  }
  const room = { x: spare.value.x * width.value, y: spare.value.y * height.value }
  follow(event, (dx, dy, free) => {
    const x = moved(start.x, dx, room.x, free)
    const y = moved(start.y, dy, room.y, free)
    guides.value = {
      x: x === 0.5 && Math.abs(room.x) >= 0.5 ? 0.5 : null,
      y: y === 0.5 && Math.abs(room.y) >= 0.5 ? 0.5 : null,
    }
    service.design(props.slide, (d) => {
      if (!d.image) return
      d.image.focusX = x
      d.image.focusY = y
    })
  })
}

const HANDLES: { edges: ResizeEdges; class: string }[] = [
  { edges: { x: 'left', y: 'top' }, class: 'left-0 top-0 cursor-nwse-resize' },
  { edges: { x: null, y: 'top' }, class: 'left-1/2 top-0 cursor-ns-resize' },
  { edges: { x: 'right', y: 'top' }, class: 'left-full top-0 cursor-nesw-resize' },
  { edges: { x: 'right', y: null }, class: 'left-full top-1/2 cursor-ew-resize' },
  { edges: { x: 'right', y: 'bottom' }, class: 'left-full top-full cursor-nwse-resize' },
  { edges: { x: null, y: 'bottom' }, class: 'left-1/2 top-full cursor-ns-resize' },
  { edges: { x: 'left', y: 'bottom' }, class: 'left-0 top-full cursor-nesw-resize' },
  { edges: { x: 'left', y: null }, class: 'left-0 top-1/2 cursor-ew-resize' },
]
const percent = (n: number) => `${n * 100}%`
</script>

<template>
  <div class="flex flex-col items-center gap-2 bg-muted" :class="compact ? 'py-2' : 'p-4'">
    <div
      ref="room"
      class="flex w-full items-center justify-center"
      :class="!compact && 'min-h-0 flex-1'"
    >
      <!-- Not clipped: a selected box's handles can reach past the slide's edge. -->
      <div
        class="relative shrink-0 ring-1 ring-accented select-none"
        :class="canDragImage && 'cursor-grab touch-none'"
        :style="{ width: `${width}px`, height: `${height}px` }"
        data-testid="slide-stage"
        @pointerdown.self="pressBackground"
      >
        <SlideView :layout="layout" :width="width" class="pointer-events-none" />
        <div
          v-for="{ b, place } in boxes"
          :key="b.id"
          role="button"
          tabindex="0"
          class="absolute focus-visible:outline-2 focus-visible:outline-primary"
          :class="
            b.id === service.boxId
              ? 'z-10 cursor-move touch-none ring-2 ring-primary'
              : [
                  'cursor-pointer border border-dashed hover:border-solid',
                  isHidden(b) ? 'border-amber-400' : 'border-white/40',
                ]
          "
          :style="{
            left: percent(place.x),
            top: percent(place.y),
            width: percent(place.width),
            height: percent(place.height),
          }"
          :aria-label="t('slides.boxNamed', { name: b.name })"
          :aria-pressed="b.id === service.boxId"
          @click="service.boxId = b.id"
          @keydown.enter.self="service.boxId = b.id"
          @keydown.space.self.prevent="service.boxId = b.id"
          @keydown.escape="service.boxId = null"
          @keydown="nudge($event, b)"
          @pointerdown="drag($event, b)"
        >
          <span
            v-if="isHidden(b)"
            class="flex size-full items-center justify-center overflow-hidden bg-black/50 px-2 text-center text-xs text-amber-200"
          >
            {{ t('slides.hiddenBox', { name: b.name }) }}
          </span>
          <template v-if="b.id === service.boxId">
            <span
              v-for="(h, i) in HANDLES"
              :key="i"
              class="absolute flex size-5 -translate-1/2 touch-none items-center justify-center pointer-coarse:size-9"
              :class="h.class"
              @pointerdown.stop="drag($event, b, h.edges)"
            >
              <span class="size-2.5 border border-primary bg-white" />
            </span>
          </template>
        </div>
        <span
          v-if="guides.x !== null"
          class="pointer-events-none absolute inset-y-0 z-20 w-px bg-fuchsia-500"
          :style="{ left: percent(guides.x) }"
        />
        <span
          v-if="guides.y !== null"
          class="pointer-events-none absolute inset-x-0 z-20 h-px bg-fuchsia-500"
          :style="{ top: percent(guides.y) }"
        />
        <UBadge
          v-if="layout.warnings.length"
          color="warning"
          variant="solid"
          size="sm"
          class="pointer-events-none absolute top-1.5 right-1.5 z-20"
        >
          {{ t('preview.warning.too-tall') }}
        </UBadge>
      </div>
    </div>
    <EditorSlideImageSize v-if="slide.design.image" :slide="slide" class="shrink-0" />
    <p class="shrink-0 px-2 text-center text-sm text-muted">
      {{
        service.boxId
          ? t('slides.dragHint')
          : canDragImage
            ? t('slides.imageHint')
            : t('slides.selectHint')
      }}
    </p>
  </div>
</template>
