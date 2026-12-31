<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { SongItem } from '@wallwriting/core'
import { VueDraggable } from 'vue-draggable-plus'
import { shownVersionNames } from '~/lib/song-label'
import { useEditorStore } from '~/stores/editor'
import { useExportStore } from '~/stores/export'

const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const exporter = useExportStore()
// Picking, adding or exporting a song: the phone drawer closes.
const emit = defineEmits<{ picked: [] }>()

function pick(id: string) {
  editor.select(id)
  emit('picked')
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
function menu(item: SongItem, index: number): DropdownMenuItem[][] {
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
    [
      {
        label: t('songs.moveUp'),
        icon: 'i-lucide-arrow-up',
        disabled: index === 0,
        onSelect: () => editor.moveSong(item.id, index - 1),
      },
      {
        label: t('songs.moveDown'),
        icon: 'i-lucide-arrow-down',
        disabled: index === editor.items.length - 1,
        onSelect: () => editor.moveSong(item.id, index + 1),
      },
    ],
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

    <p v-if="editor.items.length === 0" class="flex-1 p-6 text-center text-sm text-muted">
      {{ t('songs.none') }}
    </p>
    <!-- Only the handle drags, so the list still scrolls by touch. The app draws
         the dragged song itself, to look the same in every browser. -->
    <VueDraggable
      v-else
      v-model="editor.presentation.items"
      tag="ol"
      handle=".drag-handle"
      :animation="150"
      :force-fallback="true"
      ghost-class="opacity-40"
      class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2 select-none"
      :aria-label="t('panels.songs')"
    >
      <li
        v-for="(item, index) in editor.items"
        :key="item.id"
        class="group flex items-center gap-1 rounded-md border pr-1 transition-colors"
        :class="
          item.id === editor.selectedId
            ? 'border-primary bg-primary/10'
            : 'border-default bg-default hover:bg-elevated/60'
        "
      >
        <span
          class="drag-handle flex w-6 shrink-0 cursor-grab touch-none items-center justify-center self-stretch text-dimmed pointer-coarse:w-10"
          :title="t('songs.dragToReorder')"
        >
          <UIcon name="i-lucide-grip-vertical" class="size-4" />
        </span>
        <button
          type="button"
          class="flex min-w-0 flex-1 cursor-pointer flex-col items-start py-2 pl-1 text-left focus-visible:outline-none"
          :aria-current="item.id === editor.selectedId ? 'true' : undefined"
          @click="pick(item.id)"
        >
          <span class="w-full truncate font-medium text-highlighted">
            <span class="text-muted tabular-nums">{{ index + 1 }}.</span> {{ titleOf(item) }}
          </span>
          <span class="w-full truncate text-xs text-muted">{{ versionsOf(item) }}</span>
        </button>
        <UDropdownMenu :items="menu(item, index)" :content="{ align: 'end' }">
          <UButton
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('common.moreActions')"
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
/* The song being dragged: solid, so the songs under it don't show through. */
.sortable-drag {
  background-color: var(--ui-bg);
  box-shadow: var(--shadow-lg);
  opacity: 1 !important;
}
</style>
