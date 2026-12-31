import {
  firstSlideOf,
  isBlankPresentation,
  layoutPresentation,
  layoutServiceSlides,
  livePlace,
  LIVE_START,
  needsUpdate,
  placeOf,
  sectionSlide,
  showAside,
  showSlide,
  slideOnScreen,
  stepItem,
  stepSlide,
  updateShown,
  visibleLayout,
  type LiveState,
  type SlideLayout,
} from '@wallwriting/core'
import { defineStore } from 'pinia'
import { newId } from '~/lib/id'
import {
  channelFor,
  GO_FULL_SCREEN,
  HERE_I_AM,
  liveKeyOf,
  type FromDisplay,
  type LiveKey,
  type ToDisplay,
} from '~/lib/live-channel'
import { isTextBox, liveActionFor, usesKeysItself } from '~/lib/live-keys'
import { browserMeasurer, fontsVersion } from '~/lib/measure'
import { openWindowOn, passClickTo, type ScreenInfo } from '~/lib/screens'
import { slideFontsOf } from '~/lib/slide-fonts'
import { useEditorStore } from '~/stores/editor'

/** Where the slides show: a window of their own, or full-screen in this tab. */
export type LiveMode = 'window' | 'here'
/** What this tab shows while presenting to a window. */
export type LiveView = 'editor' | 'operator'

/** This tab's live session, so a reload carries on with the same display window. */
const SESSION_KEY = 'wallwriting:live-session'
interface SavedSession {
  session: string
  presentationId: string
  state: LiveState
  view: LiveView
}

/** How long a display window has to answer before it counts as closed. */
const ANSWER_MS = 2500
/** How long to wait for a second digit, when the song has a stanza 10 or later it could be. */
const DIGIT_MS = 700

/**
 * Presenting: what's on screen, and the display window that shows it
 * (docs/features/live-display.md, docs/tech/live-display.md). Where the
 * controls go is worked out in core.
 */
export const useLiveStore = defineStore('live', () => {
  const editor = useEditorStore()
  const { baseURL } = useRuntimeConfig().app

  /** Null when not presenting. */
  const mode = ref<LiveMode | null>(null)
  const on = computed(() => mode.value !== null)
  const state = shallowRef<LiveState>(LIVE_START)
  /** Presenting always starts in the operator view. */
  const view = ref<LiveView>('operator')
  const operator = computed(() => mode.value === 'window' && view.value === 'operator')
  /** A song or service slide the operator view should scroll to. A new object for every click. */
  const scrollTo = shallowRef<{ itemId: string } | null>(null)
  /** The Present dialog. */
  const dialogOpen = ref(false)

  // The whole presentation as it is now, without the service slides that aren't
  // placed: those are only shown by hand. Only worked out while presenting.
  const laid = computed(() => {
    if (!on.value) return null
    void fontsVersion.value
    return layoutPresentation(editor.presentation, {
      preset: editor.presetSettings,
      measurer: browserMeasurer,
      placedOnly: true,
    })
  })
  const slides = computed(() => laid.value?.slides ?? [])
  /** Every service slide, hidden or not: any can be shown at any time. */
  const services = computed(() => {
    if (!on.value) return []
    void fontsVersion.value
    return layoutServiceSlides(editor.presentation, {
      preset: editor.presetSettings,
      measurer: browserMeasurer,
    })
  })
  const place = computed(() => livePlace(state.value, slides.value))
  const canUpdate = computed(() => needsUpdate(state.value, slides.value, services.value))
  const canPresent = computed(() => !isBlankPresentation(editor.presentation))

  /** The slide on screen: its song, and its place among the song's slides, blanks left out. */
  const onScreen = computed(() => {
    const slide = slideOnScreen(state.value)
    if (!on.value || !slide) return null
    const song = laid.value?.songs.find((s) => s.item.id === slide.itemId)
    const at = state.value.aside ? null : placeOf(slides.value, state.value.shown).at
    const own = slides.value.flatMap((s, i) =>
      s.itemId === slide.itemId && s.kind !== 'blank' ? [i] : [],
    )
    return {
      itemId: slide.itemId,
      slide,
      title: titleOf(slide.itemId),
      of: song?.lyricsSlides ?? 0,
      /** -1 for a blank, or a slide that's been deleted. */
      index: at === null ? -1 : own.indexOf(at),
      /** Its place among all the slides; null for a service slide out of turn, or a deleted slide. */
      at,
    }
  })
  /** The title when it was shown, for a song that's since been removed or closed. */
  let shownTitle = { itemId: '', title: '' }
  /** A song's title or service slide's name; empty when it has none. */
  function titleOf(itemId: string): string {
    const group = laid.value?.groups.find((g) => g.id === itemId)
    if (group) return group.title
    const service = editor.serviceSlides.find((s) => s.id === itemId)
    if (service) return service.design.name.trim()
    return shownTitle.itemId === itemId ? shownTitle.title : ''
  }

  /** What the audience sees; null for black. */
  const visible = computed(() => visibleLayout(state.value))
  const fade = computed(() => laid.value?.fade ?? false)

  function change(next: LiveState) {
    if (next === state.value) return
    const before = state.value.shown?.slide.itemId
    // A plain copy: it's kept, and sent to the display.
    state.value = JSON.parse(JSON.stringify(next)) as LiveState
    // The editor goes along to the next song, unless another one was opened there.
    const now = state.value.shown?.slide.itemId
    if (now && now !== before && before === editor.selectedId && !editor.openSlideId) {
      if (editor.items.some((i) => i.id === now)) editor.select(now)
    }
    const itemId = slideOnScreen(state.value)?.itemId ?? ''
    shownTitle = { itemId, title: titleOf(itemId) }
    keepSession()
    sendSlide()
  }

  // Controls
  const step = (by: 1 | -1) => change(stepSlide(state.value, slides.value, by))
  const goToItem = (by: 1 | -1) => change(stepItem(state.value, slides.value, by))
  const toggleBlack = () => change({ ...state.value, black: !state.value.black })
  const toggleText = () => change({ ...state.value, textCleared: !state.value.textCleared })
  const update = () => change(updateShown(state.value, slides.value, services.value))

  /** Shows a song's slide by its place in the preview strip. */
  function showPreviewSlide(itemId: string, index: number) {
    const own = slides.value.flatMap((s, i) =>
      s.itemId === itemId && s.kind !== 'blank' ? [i] : [],
    )
    const at = own[index]
    if (at !== undefined) change(showSlide(state.value, slides.value, at))
  }
  /** Shows a song's or service slide's first slide. */
  function showItem(itemId: string) {
    const at = firstSlideOf(slides.value, itemId)
    if (at !== null) change(showSlide(state.value, slides.value, at))
    // Not placed.
    else showService(itemId)
  }

  const showAt = (at: number) => change(showSlide(state.value, slides.value, at))
  /** Shows a service slide now. Next then carries on from where the presentation was. */
  function showService(id: string) {
    if (onScreen.value?.itemId === id) return
    const { next } = place.value
    const slide = services.value.find((s) => s.itemId === id)
    // It's next anyway: that's its turn.
    if (next !== null && slides.value[next]?.itemId === id) showAt(next)
    else if (slide) change(showAside(state.value, slide))
  }

  // Stanza numbers can have two digits: "1" waits for another only if the song
  // has a 10 or later that starts with it.
  let typed = ''
  let digitTimer: ReturnType<typeof setTimeout> | undefined
  function goToSection(key: string) {
    clearTimeout(digitTimer)
    typed = key === 'c' ? key : typed + key
    const itemId = state.value.shown?.slide.itemId
    const longer = slides.value.some(
      (s) => s.itemId === itemId && s.label && s.label !== typed && s.label.startsWith(typed),
    )
    const go = () => {
      const at = sectionSlide(slides.value, state.value.shown, typed)
      typed = ''
      if (at !== null) change(showSlide(state.value, slides.value, at))
    }
    if (longer && key !== 'c') digitTimer = setTimeout(go, DIGIT_MS)
    else go()
  }

  /** Acts on a key; false when it does nothing here. */
  function pressKey(key: LiveKey): boolean {
    const action = liveActionFor(key)
    if (!action) return false
    if (action.do === 'slide') step(action.by)
    else if (action.do === 'item') goToItem(action.by)
    else if (action.do === 'black') toggleBlack()
    else goToSection(action.typed)
    return true
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented) return
    if (mode.value === 'here') {
      if (e.key === 'Escape') stop()
      else if (pressKey(liveKeyOf(e))) e.preventDefault()
      return
    }
    // Esc is the one key browsers don't count.
    if (e.key !== 'Escape') useClick()
    if (usesKeysItself(e.target)) return
    if (isTextBox(e.target)) {
      // Esc leaves the text box, so the slide keys work again.
      if (e.key === 'Escape') (document.activeElement as HTMLElement | null)?.blur()
      return
    }
    if (pressKey(liveKeyOf(e))) e.preventDefault()
  }

  // The display window
  let session = ''
  let channel: BroadcastChannel | null = null
  let display: Window | null = null
  /** The next click makes the display full-screen: the one after it opened on a chosen screen. */
  let clickForDisplay = false
  /** The window has loaded: until then it can't use a click. */
  const answered = ref(false)
  let goneTimer: ReturnType<typeof setTimeout> | undefined
  /** False while the display window is closed. True until it has had time to open. */
  const connected = ref(true)
  const fullScreen = ref(false)
  /** The browser wouldn't pass the click on: the display window has to be clicked itself. */
  const fullScreenRefused = ref(false)

  const send = (message: ToDisplay) => channel?.postMessage(message)
  const sendSlide = () => send({ type: 'show', layout: visible.value, fade: fade.value })

  /** Every font and image in the presentation, so nothing loads in the middle of a service. */
  const needed = computed(() => {
    const layouts: SlideLayout[] = [...slides.value, ...services.value].map((s) => s.layout)
    return {
      fonts: slideFontsOf(layouts),
      images: [...new Set(layouts.flatMap((l) => (l.image ? [l.image.id] : [])))],
    }
  })
  const prepare = () => send({ type: 'prepare', ...needed.value })
  watch(
    () => JSON.stringify(needed.value),
    () => {
      if (on.value) prepare()
    },
  )

  function expectAnswer(ms = ANSWER_MS) {
    clearTimeout(goneTimer)
    goneTimer = setTimeout(() => {
      connected.value = false
      fullScreen.value = false
    }, ms)
  }
  function onMessage({ data }: MessageEvent<FromDisplay>) {
    if (data.type === 'ready') {
      clearTimeout(goneTimer)
      answered.value = true
      connected.value = true
      fullScreen.value = data.fullScreen
      prepare()
      sendSlide()
    } else if (data.type === 'gone') {
      // Closed, or only reloading.
      expectAnswer(1000)
    } else if (data.type === 'fullScreen') {
      fullScreen.value = data.on
      if (data.on) fullScreenRefused.value = false
    } else if (data.type === 'fullScreenRefused') {
      fullScreenRefused.value = true
    } else {
      pressKey(data.key)
    }
  }
  /** After this tab reloads, the window it had opened makes itself known. */
  function onWindowMessage(e: MessageEvent) {
    if (e.origin === location.origin && e.data === `${HERE_I_AM}:${session}`) {
      display = e.source as Window
    }
  }

  /** Makes the display full-screen. Must be called while handling a click or key press. */
  function makeFullScreen() {
    clickForDisplay = false
    if (!display || display.closed) return
    try {
      passClickTo(display, GO_FULL_SCREEN)
    } catch {
      fullScreenRefused.value = true
    }
  }
  function useClick() {
    if (clickForDisplay && answered.value && !fullScreen.value) makeFullScreen()
  }

  /** Opens the display window; false if the browser blocked it. Must be called while handling a click. */
  function openDisplay(screen: ScreenInfo | null): boolean {
    // The file's full address: the hosted site only finds pages by it.
    const url = `${baseURL}display/index.html#${session}`
    display = openWindowOn(url, `wallwriting-display-${session}`, screen)
    if (!display) return false
    // A window to drag goes full-screen once it's on its screen, with the button.
    clickForDisplay = screen !== null
    answered.value = false
    fullScreen.value = false
    fullScreenRefused.value = false
    connected.value = true
    expectAnswer(10_000)
    return true
  }
  /** The screen chosen in the dialog, to open the window there again. */
  let lastScreen: ScreenInfo | null = null
  const reopen = () => openDisplay(lastScreen)

  function begin(as: LiveMode, id: string) {
    mode.value = as
    session = id
    window.addEventListener('keydown', onKeydown)
    if (as === 'here') return
    channel = channelFor(session)
    channel.addEventListener('message', onMessage)
    window.addEventListener('message', onWindowMessage)
    // Only once the press has done its own work.
    window.addEventListener('click', useClick)
  }

  /** Starts presenting, from the first slide. False if the browser blocked the window. */
  function start(as: LiveMode, screen: ScreenInfo | null = null): boolean {
    if (on.value) stop()
    view.value = 'operator'
    session = newId()
    lastScreen = screen
    if (as === 'window' && !openDisplay(screen)) return false
    begin(as, session)
    if (as === 'here') {
      // Refused (or not there, on an iPhone): the slides still cover the page.
      void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
      document.addEventListener('fullscreenchange', onFullScreenChange)
    }
    change(stepSlide(LIVE_START, slides.value, 1))
    return true
  }
  /** One screen: leaving full-screen ends it. */
  function onFullScreenChange() {
    if (!document.fullscreenElement) stop()
  }

  function stop() {
    if (!on.value) return
    const was = mode.value
    mode.value = null
    state.value = LIVE_START
    clearTimeout(goneTimer)
    clearTimeout(digitTimer)
    typed = ''
    window.removeEventListener('keydown', onKeydown)
    window.removeEventListener('message', onWindowMessage)
    window.removeEventListener('click', useClick)
    document.removeEventListener('fullscreenchange', onFullScreenChange)
    if (was === 'here' && document.fullscreenElement) void document.exitFullscreen()
    send({ type: 'close' })
    channel?.close()
    channel = null
    display = null
    sessionStorage.removeItem(SESSION_KEY)
  }

  function keepSession() {
    if (mode.value !== 'window') return
    const saved: SavedSession = {
      session,
      presentationId: editor.presentation.id,
      state: state.value,
      view: view.value,
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(saved))
  }
  watch([() => editor.presentation.id, view], () => keepSession())

  /** After a reload: carries on with the display window, if this tab was presenting. */
  function resume() {
    if (on.value) return
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as SavedSession | null
      // A copied tab has the session too, but not the presentation.
      if (!saved || saved.presentationId !== editor.presentation.id) {
        sessionStorage.removeItem(SESSION_KEY)
        return
      }
      begin('window', saved.session)
      state.value = saved.state
      view.value = saved.view
      expectAnswer()
      send({ type: 'hello' })
    } catch (e) {
      console.error(e)
      sessionStorage.removeItem(SESSION_KEY)
    }
  }

  return {
    mode,
    on,
    view,
    operator,
    scrollTo,
    dialogOpen,
    canPresent,
    state,
    slides,
    laid,
    services,
    titleOf,
    place,
    onScreen,
    visible,
    fade,
    canUpdate,
    connected,
    answered,
    fullScreen,
    fullScreenRefused,
    step,
    goToItem,
    toggleBlack,
    toggleText,
    update,
    showPreviewSlide,
    showItem,
    showAt,
    showService,
    makeFullScreen,
    reopen,
    start,
    stop,
    resume,
  }
})
