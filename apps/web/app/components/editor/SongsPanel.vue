<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { OrderedItem, ServiceSlide, SongItem } from '@wallwriting/core'
import { VueDraggable } from 'vue-draggable-plus'
import { shownVersionNames } from '~/lib/song-label'
import { useEditorStore } from '~/stores/editor'
import { useExportStore } from '~/stores/export'
import { useLiveStore } from '~/stores/live'
import { useServiceStore } from '~/stores/service'

const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const exporter = useExportStore()
const service = useServiceStore()
const live = useLiveStore()
// The songs, with the service slides among them by name: the one place where
// the order of the service is changed by dragging
// (docs/tech/ui.md#service-slides).
// Picking, adding or exporting a song or slide: the phone drawer closes.
const emit = defineEmits<{ picked: [] }>()

function pick(id: string) {
  editor.select(id)
  emit('picked')
}

const idOf = (entry: OrderedItem) => (entry.kind === 'song' ? entry.item.id : entry.slide.id)
const order = computed({
  get: () => editor.order,
  set: (entries: OrderedItem[]) => editor.arrange(entries.map(idOf)),
})
const isOpen = (entry: OrderedItem) => idOf(entry) === (editor.openSlideId ?? editor.selectedId)
const isOnScreen = (entry: OrderedItem) => live.onScreen?.itemId === idOf(entry)
/** Double-click, while presenting: shows its first slide. */
function present(entry: OrderedItem) {
  if (live.on) live.showItem(idOf(entry))
}
const numberOf = (item: SongItem) => editor.items.findIndex((i) => i.id === item.id) + 1

const slideName = (slide: ServiceSlide) => slide.design.name.trim() || t('slides.untitled')
function pickSlide(slide: ServiceSlide) {
  service.open(slide.id)
  emit('picked')
}
function hide(slide: ServiceSlide) {
  const undo = editor.hideSlide(slide.id)
  toast.add({
    title: t('slides.wasHidden', { name: slideName(slide) }),
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}

function add() {
  editor.addSong()
  emit('picked')
}

function titleOf(item: SongItem) {
  return item.title || t('songs.untitled')
}

function versionsOf(item: SongItem) {
  return shownVersionNames(item) || t('songs.chooseVersions')
}

function remove(item: SongItem) {
  const undo = editor.removeSong(item.id)
  toast.add({
    title: t('songs.removed', { title: titleOf(item) }),
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}

function exportSong(item: SongItem) {
  emit('picked')
  exporter.start(editor.presentation, item.id)
}

// Dragging by the handle, or Move up and Move down for the keyboard.
function moves(id: string): DropdownMenuItem[] {
  const index = editor.order.findIndex((e) => idOf(e) === id)
  return [
    {
      label: t('songs.moveUp'),
      icon: 'i-lucide-arrow-up',
      disabled: index === 0,
      onSelect: () => editor.moveEntry(id, -1),
    },
    {
      label: t('songs.moveDown'),
      icon: 'i-lucide-arrow-down',
      disabled: index === editor.order.length - 1,
      onSelect: () => editor.moveEntry(id, 1),
    },
  ]
}
function menu(entry: OrderedItem): DropdownMenuItem[][] {
  if (entry.kind === 'service') {
    return [
      moves(entry.slide.id),
      [
        {
          label: t('slides.hide'),
          icon: 'i-lucide-eye-off',
          onSelect: () => hide(entry.slide),
        },
      ],
    ]
  }
  const { item } = entry
  return [
    [
      {
        label: t('songs.duplicate'),
        icon: 'i-lucide-copy',
        onSelect: () => editor.duplicateSong(item.id),
      },
      {
        label: t('songs.exportSong'),
        icon: 'i-lucide-download',
        onSelect: () => exportSong(item),
      },
    ],
    moves(item.id),
    [
      {
        label: t('songs.remove'),
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => remove(item),
      },
    ],
  ]
}
</script>

<template>
  <div class="flex h-full w-full min-w-0 flex-col bg-muted/40">
    <EditorPanelHeader :title="t('panels.songs')" />

    <p v-if="order.length === 0" class="flex-1 p-6 text-center text-sm text-muted">
      {{ t('songs.none') }}
    </p>
    <!-- Only the handle drags, so the list still scrolls by touch. The app draws
         the dragged entry itself, to look the same in every browser. -->
    <VueDraggable
      v-else
      v-model="order"
      tag="ol"
      handle=".drag-handle"
      :animation="150"
      :force-fallback="true"
      ghost-class="opacity-40"
      class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2 select-none"
      :aria-label="t('panels.songs')"
    >
      <li
        v-for="entry in order"
        :key="idOf(entry)"
        class="group flex items-center gap-1 rounded-md border pr-1 transition-colors"
        :class="[
          entry.kind === 'service' && 'border-dashed',
          isOnScreen(entry) && 'outline-2 -outline-offset-1 outline-error',
          isOpen(entry)
            ? 'border-primary bg-primary/10'
            : 'border-default bg-default hover:bg-elevated/60',
        ]"
      >
        <span
          class="drag-handle flex w-6 shrink-0 cursor-grab touch-none items-center justify-center self-stretch text-dimmed pointer-coarse:w-10"
          :title="t('songs.dragToReorder')"
        >
          <UIcon name="i-lucide-grip-vertical" class="size-4" />
        </span>
        <span
          v-if="isOnScreen(entry)"
          class="size-2 shrink-0 rounded-full bg-error"
          role="img"
          :aria-label="t('live.onScreen')"
        />
        <button
          v-if="entry.kind === 'song'"
          type="button"
          class="flex min-w-0 flex-1 cursor-pointer flex-col items-start py-2 pl-1 text-left focus-visible:outline-none"
          :aria-current="isOpen(entry) ? 'true' : undefined"
          @click="pick(entry.item.id)"
          @dblclick="present(entry)"
        >
          <span class="w-full truncate font-medium text-highlighted">
            <span class="text-muted tabular-nums">{{ numberOf(entry.item) }}.</span>
            {{ titleOf(entry.item) }}
          </span>
          <span class="w-full truncate text-xs text-muted">{{ versionsOf(entry.item) }}</span>
        </button>
        <button
          v-else
          type="button"
          class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1 pl-1 text-left text-sm focus-visible:outline-none pointer-coarse:min-h-11"
          :aria-current="isOpen(entry) ? 'true' : undefined"
          @click="pickSlide(entry.slide)"
          @dblclick="present(entry)"
        >
          <UIcon name="i-lucide-image" class="size-4 shrink-0 text-muted" />
          <span class="min-w-0 truncate">{{ slideName(entry.slide) }}</span>
        </button>
        <UDropdownMenu :items="menu(entry)" :content="{ align: 'end' }">
          <UButton
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="
              entry.kind === 'song'
                ? t('common.moreActions')
                : t('slides.actionsFor', { name: slideName(entry.slide) })
            "
          />
        </UDropdownMenu>
      </li>
    </VueDraggable>

    <div class="shrink-0 p-2">
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        block
        class="border-dashed"
        @click="add()"
      >
        {{ t('songs.add') }}
      </UButton>
    </div>
  </div>
</template>

<style scoped>
/* The entry being dragged: solid, so those under it don't show through. */
.sortable-drag {
  background-color: var(--ui-bg);
  box-shadow: var(--shadow-lg);
  opacity: 1 !important;
}
</style>
