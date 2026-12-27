<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { SongItem } from '@wallwriting/core'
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

function menu(item: SongItem): DropdownMenuItem[][] {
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

    <ol class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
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
        <UIcon
          name="i-lucide-grip-vertical"
          class="ml-1 size-4 shrink-0 cursor-grab text-dimmed"
          :aria-label="t('songs.dragToReorder')"
        />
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
        <UDropdownMenu :items="menu(item)" :content="{ align: 'end' }">
          <UButton
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('common.moreActions')"
          />
        </UDropdownMenu>
      </li>
      <li v-if="editor.items.length === 0" class="p-4 text-center text-sm text-muted">
        {{ t('songs.none') }}
      </li>
    </ol>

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
