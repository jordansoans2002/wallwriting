<script setup lang="ts">
import type { SlideLayout } from '@wallwriting/core'
import { useEventListener, useTimeoutFn } from '@vueuse/core'
import {
  channelFor,
  GO_FULL_SCREEN,
  HERE_I_AM,
  liveKeyOf,
  type FromDisplay,
  type ToDisplay,
} from '~/lib/live-channel'
import { liveActionFor } from '~/lib/live-keys'
import { slideFontsOf } from '~/lib/slide-fonts'
import { slideImageUrl } from '~/lib/slide-images'

// The display window (docs/tech/live-display.md): draws what the operator's tab
// sends, and passes keys back to it. The audience sees this page, so it never
// shows a message or a control.
// The hosted site only finds a page by its file's full address.
definePageMeta({ alias: '/display/index.html' })
const { t } = useI18n()
useHead({ title: `${t('live.display')} · ${t('app.name')}`, htmlAttrs: { class: 'bg-black' } })

/** A slide waits this long for its fonts, then shows anyway. */
const FONTS_MS = 1500

const layout = shallowRef<SlideLayout | null>(null)
const fade = ref(false)

const loadFonts = (fonts: string[]) => Promise.all(fonts.map((f) => document.fonts.load(f)))
let latest = 0
async function show(next: SlideLayout | null, withFade: boolean) {
  const turn = ++latest
  if (next) {
    if (next.image) slideImageUrl(next.image.id)
    const late = new Promise((done) => setTimeout(done, FONTS_MS))
    await Promise.race([loadFonts(slideFontsOf([next])).catch(() => {}), late])
  }
  // Another slide was asked for meanwhile.
  if (turn !== latest) return
  fade.value = withFade
  layout.value = next
}

let channel: BroadcastChannel | null = null
const tell = (message: FromDisplay) => channel?.postMessage(message)
const isFullScreen = () => document.fullscreenElement !== null

function goFullScreen() {
  if (isFullScreen()) return
  document.documentElement
    .requestFullscreen({ navigationUI: 'hide' })
    .catch(() => tell({ type: 'fullScreenRefused' }))
}

onMounted(() => {
  const session = location.hash.slice(1)
  if (!session) return
  channel = channelFor(session)
  const ready = () => {
    tell({ type: 'ready', fullScreen: isFullScreen() })
    const opener = window.opener as Window | null
    opener?.postMessage(`${HERE_I_AM}:${session}`, location.origin)
  }
  channel.addEventListener('message', ({ data }: MessageEvent<ToDisplay>) => {
    if (data.type === 'hello') ready()
    else if (data.type === 'show') void show(data.layout, data.fade)
    else if (data.type === 'close') window.close()
    else {
      loadFonts(data.fonts).catch(() => {})
      data.images.forEach(slideImageUrl)
    }
  })
  ready()
})
useEventListener('pagehide', () => tell({ type: 'gone' }))
useEventListener('message', (e: MessageEvent) => {
  if (e.origin === location.origin && e.data === GO_FULL_SCREEN) goFullScreen()
})
useEventListener(
  () => document,
  'fullscreenchange',
  () => tell({ type: 'fullScreen', on: isFullScreen() }),
)
useEventListener('keydown', (e: KeyboardEvent) => {
  const key = liveKeyOf(e)
  if (!liveActionFor(key)) return
  e.preventDefault()
  tell({ type: 'key', key })
})

// The pointer shows while it moves, to find the window by.
const pointer = ref(true)
const { start: hideSoon } = useTimeoutFn(() => (pointer.value = false), 2000)
function moved() {
  pointer.value = true
  hideSoon()
}
</script>

<template>
  <div
    class="h-dvh w-full bg-black select-none"
    :class="pointer ? '' : 'cursor-none'"
    data-testid="display"
    @click="goFullScreen"
    @pointermove="moved"
  >
    <SlideScreen :layout="layout" :fade="fade" />
  </div>
</template>
