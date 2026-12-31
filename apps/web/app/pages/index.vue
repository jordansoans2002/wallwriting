<script setup lang="ts">
import type { SplitterItem } from '@nuxt/ui'
import { useElementSize, useLocalStorage } from '@vueuse/core'
import { useEditorStore } from '~/stores/editor'
import { useLiveStore } from '~/stores/live'
import { useRecentStore } from '~/stores/recent'
import { useServiceStore } from '~/stores/service'
import { EDITOR_WIDTHS, type LeftPanel, type RightTab } from '~/composables/useEditorLayout'

// The presentation editor's frame (docs/tech/ui.md#screen-layout): top bar,
// edge tabs with their panels, the selected song's lyrics, and the preview.
const { t } = useI18n()
const editor = useEditorStore()
const recent = useRecentStore()
const service = useServiceStore()
const live = useLiveStore()
const { label } = usePresentationLabel()
useHead({
  // The presentation's name or song titles first, so tabs can be told apart.
  title: () => {
    const { text, named } = label(editor.presentation)
    return named || editor.items.some((i) => i.title.trim())
      ? `${text} · ${t('app.name')}`
      : t('app.name')
  },
  // The editor fits the window exactly; its panels scroll inside themselves.
  // Without this, overlays such as Nuxt DevTools make the page scroll.
  htmlAttrs: { class: 'h-full overflow-hidden' },
})

// This tab's presentation after a refresh, or a blank one; My presets and the
// last used settings (docs/features/presentations.md#kept-on-this-device).
// Then the display window it was presenting to, if it was.
onMounted(() => void recent.start().then(() => live.resume()))
onBeforeUnmount(() => live.stop())
const { left, right, drawer, previewOpen, isPhone, openDrawer } = useEditorLayout()

// Phones: the preview minimises itself while the on-screen keyboard is open,
// without changing the remembered choice.
const keyboardOpen = useKeyboardOpen()
const phonePreviewOpen = computed({
  get: () => previewOpen.value && !keyboardOpen.value,
  set: (open: boolean) => (previewOpen.value = open),
})

const leftDrawerOpen = computed({
  get: () => drawer.value === 'left',
  set: (open: boolean) => (drawer.value = open ? 'left' : null),
})
const rightDrawerOpen = computed({
  get: () => drawer.value === 'right',
  set: (open: boolean) => (drawer.value = open ? 'right' : null),
})
const leftTab = computed({
  get: () => left.value ?? 'songs',
  set: (tab: LeftPanel) => (left.value = tab),
})
// While a service slide is open, Song settings shows as Slide settings and Song
// details is hidden; opening a song switches both back (docs/tech/ui.md#service-slides).
const slideOpen = computed(() => service.selected !== null)
const rightShown = computed<RightTab | null>({
  get: () => {
    if (!slideOpen.value) return right.value
    if (right.value === 'song-settings') return 'slide-settings'
    return right.value === 'song-details' ? null : right.value
  },
  set: (tab) => (right.value = tab === 'slide-settings' ? 'song-settings' : tab),
})
const rightTab = computed<RightTab>({
  get: () => rightShown.value ?? (slideOpen.value ? 'slide-settings' : 'song-settings'),
  set: (tab) => (rightShown.value = tab),
})
const rightDrawerTabs = computed<{ id: RightTab; label: string }[]>(() => [
  { id: 'presentation-settings', label: t('panels.short.presentationSettings') },
  ...(slideOpen.value
    ? [{ id: 'slide-settings' as const, label: t('panels.short.slideSettings') }]
    : [
        { id: 'song-settings' as const, label: t('panels.short.songSettings') },
        { id: 'song-details' as const, label: t('panels.short.songDetails') },
      ]),
])

// In the operator view, a section under the other panels has every slide.
const leftTabs = computed(() => [
  { id: 'presentations' as const, label: t('panels.presentations') },
  { id: 'songs' as const, label: t('panels.songs') },
  ...(live.operator && !isPhone.value
    ? []
    : [{ id: 'slides' as const, label: t('panels.slides') }]),
])
const rightTabs = computed<{ id: RightTab; label: string }[]>(() => [
  { id: 'presentation-settings', label: t('panels.presentationSettings') },
  ...(slideOpen.value
    ? [{ id: 'slide-settings' as const, label: t('panels.slideSettings') }]
    : [
        { id: 'song-settings' as const, label: t('panels.songSettings') },
        { id: 'song-details' as const, label: t('panels.songDetails') },
      ]),
])

const leftOpen = computed<LeftPanel | null>({
  get: () => (live.operator && left.value === 'slides' ? 'songs' : left.value),
  set: (tab) => (left.value = tab),
})

// The left panel's width, in px, remembered. It never squeezes the lyrics below
// one box: the room left for it depends on whether the right panel is open.
const leftWidth = useLocalStorage('wallwriting:left-panel-width', EDITOR_WIDTHS.leftPanel)
const columnsRow = useTemplateRef<HTMLElement>('columnsRow')
const { width: rowWidth } = useElementSize(columnsRow)
const leftMax = computed(() =>
  Math.min(
    EDITOR_WIDTHS.leftPanelMax,
    rowWidth.value -
      2 * EDITOR_WIDTHS.edgeTabs -
      EDITOR_WIDTHS.resizeHandle -
      (rightShown.value ? EDITOR_WIDTHS.rightPanel : 0) -
      EDITOR_WIDTHS.centreMin,
  ),
)
const leftShown = computed(() =>
  Math.max(EDITOR_WIDTHS.leftPanelMin, Math.min(leftWidth.value, leftMax.value)),
)

// The split between lyrics and preview.
const rows = computed<SplitterItem[]>(() => [
  { id: 'lyrics', slot: 'lyrics', order: 1 },
  ...(previewOpen.value
    ? [
        {
          id: 'preview',
          slot: 'preview',
          order: 2,
          sizeUnit: 'px' as const,
          defaultSize: 230,
          minSize: 140,
          maxSize: 560,
        },
      ]
    : []),
])

const slides = computed(() => editor.preview.slides)
</script>

<template>
  <div v-if="!recent.ready" class="h-dvh bg-default" />

  <div v-else-if="isPhone" class="flex h-dvh flex-col bg-default">
    <!-- Phone: the same panels, in drawers over the editor. -->
    <EditorTopBar phone @open-left="openDrawer('left')" @open-right="openDrawer('right')" />
    <EditorLiveBar v-if="live.on" compact />
    <EditorExportDialog />

    <main class="flex min-h-0 flex-1 flex-col">
      <EditorContinueBar />
      <EditorOperatorView v-if="live.operator" compact />
      <EditorSlideArea v-else-if="slideOpen" compact class="min-h-0 flex-1" />
      <EditorSongArea v-else compact />
    </main>
    <div
      v-if="!slideOpen && !live.operator"
      :class="
        phonePreviewOpen ? 'flex h-44 shrink-0 [@media(max-height:500px)]:h-28' : 'flex shrink-0'
      "
    >
      <EditorPreviewPanel
        :key="editor.selectedId ?? ''"
        v-model:open="phonePreviewOpen"
        :slides="slides"
        compact
      />
    </div>

    <EditorPhoneDrawer
      v-model:open="leftDrawerOpen"
      v-model:tab="leftTab"
      side="left"
      :title="t('panels.leftDrawer')"
      :tabs="leftTabs"
    >
      <template #top>
        <EditorLibraryButton block />
      </template>
      <EditorPresentationsPanel v-if="leftTab === 'presentations'" @picked="drawer = null" />
      <EditorSlidesPanel v-else-if="leftTab === 'slides'" @picked="drawer = null" />
      <EditorSongsPanel v-else @picked="drawer = null" />
    </EditorPhoneDrawer>
    <EditorPhoneDrawer
      v-model:open="rightDrawerOpen"
      v-model:tab="rightTab"
      side="right"
      :title="t('panels.rightDrawer')"
      :tabs="rightDrawerTabs"
    >
      <KeepAlive>
        <EditorPresentationSettings v-if="rightTab === 'presentation-settings'" />
        <EditorSlideSettings v-else-if="rightTab === 'slide-settings'" />
        <EditorSongSettings v-else-if="rightTab === 'song-settings'" />
        <EditorSongDetails v-else />
      </KeepAlive>
    </EditorPhoneDrawer>
  </div>

  <div v-else class="flex h-dvh flex-col bg-default">
    <EditorTopBar />
    <EditorLiveBar v-if="live.on" />
    <EditorExportDialog />
    <EditorPresentDialog />

    <div ref="columnsRow" class="flex min-h-0 flex-1">
      <EditorEdgeTabs v-model="leftOpen" side="left" :label="t('panels.left')" :tabs="leftTabs" />

      <template v-if="leftOpen">
        <div
          :id="`panel-${leftOpen}`"
          class="flex shrink-0 flex-col border-r border-default"
          :style="{ width: `${leftShown}px` }"
        >
          <EditorPresentationsPanel v-if="leftOpen === 'presentations'" class="min-h-0 flex-1" />
          <EditorSlidesPanel v-else-if="leftOpen === 'slides'" class="min-h-0 flex-1" />
          <EditorSongsPanel v-else class="min-h-0 flex-1" />
          <EditorLiveSlides v-if="live.operator && service.slides.length > 0" />
        </div>
        <EditorPanelResizer
          v-model="leftWidth"
          :min="EDITOR_WIDTHS.leftPanelMin"
          :max="leftMax"
          :label="t('panels.resize')"
        />
      </template>

      <main class="flex min-w-0 flex-1 flex-col">
        <EditorContinueBar />
        <EditorOperatorView v-if="live.operator" />
        <EditorSlideArea v-else-if="slideOpen" class="min-h-0 flex-1" />
        <USplitter
          v-else
          id="editor-rows"
          orientation="vertical"
          :items="rows"
          auto-save-id="wallwriting:editor-rows"
          class="min-h-0 flex-1"
          :ui="{
            handle:
              'h-1 transition-colors hover:bg-primary/40 data-[resize-handle-state=drag]:bg-primary/60',
          }"
        >
          <template #lyrics>
            <EditorSongArea />
          </template>
          <template #preview>
            <EditorPreviewPanel
              :key="editor.selectedId ?? ''"
              v-model:open="previewOpen"
              :slides="slides"
            />
          </template>
        </USplitter>
        <EditorPreviewPanel
          v-if="!previewOpen && !slideOpen && !live.operator"
          v-model:open="previewOpen"
          :slides="slides"
        />
      </main>

      <aside
        v-if="rightShown"
        :id="`panel-${rightShown}`"
        class="shrink-0 border-l border-default bg-default"
        :style="{ width: `${EDITOR_WIDTHS.rightPanel}px` }"
      >
        <KeepAlive>
          <EditorPresentationSettings v-if="rightShown === 'presentation-settings'" />
          <EditorSlideSettings v-else-if="rightShown === 'slide-settings'" />
          <EditorSongSettings v-else-if="rightShown === 'song-settings'" />
          <EditorSongDetails v-else />
        </KeepAlive>
      </aside>

      <EditorEdgeTabs
        v-model="rightShown"
        side="right"
        :label="t('panels.right')"
        :tabs="rightTabs"
      />
    </div>
  </div>
</template>
