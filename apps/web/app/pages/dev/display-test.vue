<script setup lang="ts">
// Temporary page for the live display (docs/tech/live-display.md): does a window
// open on the chosen screen, and go full-screen on the operator's next click?
// Opened with ?window it is that window. Its text is not translated.
import { layoutTitleSlide, DEFAULT_SLIDE_STYLE, DEFAULT_TITLE_STYLE } from '@wallwriting/core'
import { useEventListener, useWindowSize } from '@vueuse/core'
import {
  canListScreens,
  listScreens,
  openWindowOn,
  passClickTo,
  type ScreenInfo,
} from '~/lib/screens'

// Staging only finds the page by its file's full address.
definePageMeta({ alias: '/dev/display-test/index.html' })
useHead({ title: 'Display test' })
const isWindow = useRoute().query.window !== undefined

const log = ref<string[]>([])
const note = (text: string) => log.value.push(`${new Date().toLocaleTimeString('en-GB')}  ${text}`)
const reasonOf = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e))

let channel: BroadcastChannel | null = null
onMounted(() => {
  channel = new BroadcastChannel('wallwriting:display-test')
  channel.onmessage = (e: MessageEvent<{ note?: string; count?: number }>) => {
    if (!isWindow && e.data.note) note(e.data.note)
    if (isWindow && e.data.count !== undefined) count.value = e.data.count
  }
  if (isWindow) startWindow()
  else note(`${navigator.userAgent}\n          at ${window.location.origin}`)
})
onBeforeUnmount(() => channel?.close())

// The operator's side
const screens = ref<ScreenInfo[]>([])
const chosen = ref(-1)
const count = ref(1)
let display: Window | null = null
let waitingForClick = false

async function findScreens() {
  if (!window.isSecureContext) {
    return note("Can't list screens at this address: it needs localhost or https")
  }
  if (!canListScreens()) return note("This browser can't list screens: drag the window instead")
  try {
    screens.value = await listScreens()
    chosen.value = screens.value.findIndex((s) => !s.isCurrent)
    note(`${screens.value.length} screen(s) found`)
  } catch (e) {
    note(`Couldn't list screens. ${reasonOf(e)}`)
  }
}
function present() {
  const url = `${window.location.pathname}?window`
  display = openWindowOn(url, 'wallwriting-display-test', screens.value[chosen.value] ?? null)
  waitingForClick = display !== null
  note(display ? 'Window opened. Now press Next slide.' : 'The browser blocked the window')
}
function next() {
  count.value++
  note(`Next slide pressed: ${count.value}`)
  channel?.postMessage({ count: count.value })
  if (!display || display.closed || !waitingForClick) return
  waitingForClick = false
  try {
    passClickTo(display, 'fullscreen')
    note('Click passed on to the window')
  } catch (e) {
    note(`Couldn't pass the click on. ${reasonOf(e)}`)
  }
}

// The display's side
const { width, height } = useWindowSize()
const slide = computed(() =>
  layoutTitleSlide(`ಸ್ತೋತ್ರ ${count.value}`, DEFAULT_TITLE_STYLE, DEFAULT_SLIDE_STYLE),
)
const slideWidth = computed(() =>
  Math.min(width.value, (height.value * slide.value.width) / slide.value.height),
)
const tell = (text: string) => channel?.postMessage({ note: `Display: ${text}` })

async function goFullScreen(how: string) {
  if (document.fullscreenElement) return
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    tell(
      `full-screen, ${how}, on a ${screen.width} x ${screen.height} screen at ${screenX}, ${screenY}`,
    )
  } catch (e) {
    tell(`NOT full-screen, ${how}. ${reasonOf(e)}`)
  }
}
function startWindow() {
  tell(`opened at ${window.screenX}, ${window.screenY}, ${innerWidth} x ${innerHeight}`)
  useEventListener(window, 'message', (e: MessageEvent) => {
    if (e.origin === window.location.origin && e.data === 'fullscreen') {
      void goFullScreen("from the operator's click")
    }
  })
  useEventListener(document, 'fullscreenchange', () => {
    if (document.fullscreenElement) return
    // Esc only reaches the window that has the focus.
    tell(
      `left full-screen (${document.hasFocus() ? 'it had the focus' : 'another window had the focus'})`,
    )
  })
}
</script>

<template>
  <div
    v-if="isWindow"
    class="flex h-dvh items-center justify-center overflow-hidden bg-black"
    data-testid="display"
    @click="goFullScreen('from a click on it')"
  >
    <SlideView :layout="slide" :width="slideWidth" />
  </div>

  <main v-else class="mx-auto max-w-2xl space-y-6 p-4 sm:p-8">
    <h1 class="text-2xl font-semibold">Display test</h1>
    <ol class="list-decimal space-y-4 pl-5">
      <li class="space-y-2">
        <p>Connect a second screen, extended rather than mirrored, then:</p>
        <UButton @click="findScreens">Find screens</UButton>
        <label v-for="(s, i) in screens" :key="i" class="flex items-center gap-2">
          <input v-model="chosen" type="radio" :value="i" />
          {{ s.label || `Screen ${i + 1}` }} ({{ s.width }} x {{ s.height }}){{
            s.isCurrent ? ', this one' : ''
          }}
        </label>
      </li>
      <li class="space-y-2">
        <p>The window should open on the chosen screen.</p>
        <UButton @click="present">Present</UButton>
      </li>
      <li class="space-y-2">
        <p>
          The window should go full-screen on the first press, and stay full-screen while you keep
          pressing. The number on it should follow: {{ count }}.
        </p>
        <UButton @click="next">Next slide</UButton>
      </li>
      <li>If it didn't go full-screen, click the window itself.</li>
    </ol>
    <section class="space-y-2">
      <h2 class="font-medium">What happened</h2>
      <pre class="min-h-24 rounded-md bg-elevated p-3 text-sm whitespace-pre-wrap">{{
        log.join('\n')
      }}</pre>
    </section>
  </main>
</template>
