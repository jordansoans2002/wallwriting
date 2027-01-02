<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { isBlankPresentation, type Presentation } from '@wallwriting/core'
import { canInstall, install } from '~/lib/app-install'
import { applyUpdate, updateReady } from '~/lib/app-update'
import { useEditorStore } from '~/stores/editor'
import { useExportStore } from '~/stores/export'
import { useLiveStore } from '~/stores/live'
import { useRecentStore } from '~/stores/recent'

// Phase 1 shows only "Recent on this device". "Saved in [library]" comes with
// Phase 7 (docs/features/presentations.md#presentations-list).
// Opening, starting, renaming or exporting a presentation: the phone drawer closes.
const emit = defineEmits<{ picked: [] }>()

const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const recent = useRecentStore()
const exporter = useExportStore()
const live = useLiveStore()
const { label, changedAt } = usePresentationLabel()
const version = t('app.version', { version: useRuntimeConfig().public.appVersion })

const openIsBlank = computed(() => isBlankPresentation(editor.presentation))

// While presenting, opening another one asks first.
const switching = shallowRef<{ name: string; go: () => Promise<void> } | null>(null)
function askFirst(name: string, go: () => Promise<void>) {
  if (live.on) switching.value = { name, go }
  else void go()
}
function switchNow() {
  void switching.value?.go()
  switching.value = null
}

async function update() {
  // Another tab may be presenting.
  if (!(await applyUpdate())) toast.add({ title: t('app.updateRefused'), icon: 'i-lucide-info' })
}

async function startNew() {
  await recent.newPresentation()
  emit('picked')
}

async function open(id: string) {
  if (await recent.open(id)) emit('picked')
  else toast.add({ title: t('presentations.openElsewhere'), icon: 'i-lucide-info' })
}

function rename() {
  emit('picked')
  editor.requestRename()
}

async function remove(p: Presentation) {
  const name = label(p).text
  const undo = await recent.remove(p.id)
  toast.add({
    title: t('presentations.deleted'),
    description: name,
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}

function clear(details: boolean) {
  const undo = details ? editor.clearSongsAndDetails() : editor.clearSongs()
  toast.add({
    title: details ? t('presentations.clearedAll') : t('presentations.cleared'),
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}

function exportItem(p: Presentation): DropdownMenuItem {
  return {
    label: t('presentations.exportPpt'),
    icon: 'i-lucide-download',
    disabled: isBlankPresentation(p),
    onSelect: () => {
      emit('picked')
      exporter.start(p)
    },
  }
}

const openMenu = computed<DropdownMenuItem[][]>(() => [
  [
    { label: t('presentations.rename'), icon: 'i-lucide-pencil', onSelect: rename },
    exportItem(editor.presentation),
    {
      label: t('presentations.duplicate'),
      icon: 'i-lucide-copy',
      disabled: openIsBlank.value,
      onSelect: () => void recent.duplicate(editor.presentation.id),
    },
    {
      label: t('presentations.clearSongs'),
      icon: 'i-lucide-eraser',
      disabled: openIsBlank.value,
      onSelect: () => clear(false),
    },
    ...(editor.serviceSlides.length > 0
      ? [
          {
            label: t('presentations.clearSongsAndDetails'),
            icon: 'i-lucide-brush-cleaning',
            disabled: openIsBlank.value,
            onSelect: () => clear(true),
          },
        ]
      : []),
  ],
  [
    {
      label: t('presentations.delete'),
      icon: 'i-lucide-trash-2',
      color: 'error',
      disabled: openIsBlank.value,
      onSelect: () => void remove(editor.presentation),
    },
  ],
])

function menu(p: Presentation): DropdownMenuItem[][] {
  return [
    [
      {
        label: t('presentations.open'),
        icon: 'i-lucide-folder-open',
        disabled: recent.openElsewhere.has(p.id),
        onSelect: () => askFirst(label(p).text, () => open(p.id)),
      },
      exportItem(p),
      {
        label: t('presentations.duplicate'),
        icon: 'i-lucide-copy',
        onSelect: () => void recent.duplicate(p.id),
      },
    ],
    [
      {
        label: t('presentations.delete'),
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => void remove(p),
      },
    ],
  ]
}
</script>

<template>
  <div class="flex h-full w-full min-w-0 flex-col bg-muted/40">
    <EditorPanelHeader :title="t('panels.presentations')" />

    <div class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        block
        class="border-dashed"
        @click="askFirst(t('presentations.new'), startNew)"
      >
        {{ t('presentations.new') }}
      </UButton>

      <h3 class="px-1 pt-2 text-xs font-medium text-muted">{{ t('presentations.recent') }}</h3>
      <ul class="flex flex-col gap-1" :aria-label="t('presentations.recent')">
        <li
          class="flex items-center gap-1 rounded-md border border-primary bg-primary/10 py-2 pr-1 pl-3"
          :aria-current="true"
        >
          <div class="min-w-0 flex-1">
            <div
              class="truncate font-medium"
              :class="label(editor.presentation).named ? 'text-highlighted' : 'text-muted'"
            >
              {{ label(editor.presentation).text }}
            </div>
            <div class="text-xs text-muted">
              {{ t('presentations.songCount', editor.items.length) }} ·
              {{ t('presentations.isOpen') }}
            </div>
          </div>
          <UDropdownMenu
            :items="openMenu"
            :content="{ align: 'end', onCloseAutoFocus: (e: Event) => e.preventDefault() }"
          >
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('presentations.actionsFor', { name: label(editor.presentation).text })"
            />
          </UDropdownMenu>
        </li>
        <li
          v-for="c in recent.others"
          :key="c.presentation.id"
          class="flex items-center gap-1 rounded-md border border-default bg-default pr-1 hover:bg-elevated/60"
        >
          <button
            type="button"
            class="min-w-0 flex-1 cursor-pointer py-2 pl-3 text-left disabled:cursor-default"
            :disabled="recent.openElsewhere.has(c.presentation.id)"
            @click="askFirst(label(c.presentation).text, () => open(c.presentation.id))"
          >
            <div
              class="truncate font-medium"
              :class="label(c.presentation).named ? 'text-highlighted' : 'text-toned'"
            >
              {{ label(c.presentation).text }}
            </div>
            <div class="text-xs text-muted">
              {{ t('presentations.songCount', c.presentation.items.length) }} ·
              {{
                recent.openElsewhere.has(c.presentation.id)
                  ? t('presentations.inAnotherTab')
                  : changedAt(c.changed)
              }}
            </div>
          </button>
          <UDropdownMenu :items="menu(c.presentation)" :content="{ align: 'end' }">
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('presentations.actionsFor', { name: label(c.presentation).text })"
            />
          </UDropdownMenu>
        </li>
      </ul>
    </div>

    <div class="flex shrink-0 items-center gap-2 px-3 py-2 text-xs text-dimmed">
      <p>{{ t('app.name') }} · {{ version }}</p>
      <!-- Neither while presenting: Update reloads the page, and Install opens a popup. -->
      <UButton
        v-if="updateReady && !live.on"
        size="xs"
        variant="soft"
        :title="t('app.updateHint')"
        @click="update"
      >
        {{ t('app.update') }}
      </UButton>
      <UButton
        v-else-if="canInstall && !live.on"
        size="xs"
        color="neutral"
        variant="outline"
        :title="t('app.installHint')"
        @click="install"
      >
        {{ t('app.install') }}
      </UButton>
    </div>

    <UModal
      :open="switching !== null"
      :title="t('live.switchTitle', { name: switching?.name ?? '' })"
      :description="t('live.switchHint')"
      @update:open="switching = null"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            :label="t('common.cancel')"
            @click="switching = null"
          />
          <UButton :label="t('live.switch')" @click="switchNow" />
        </div>
      </template>
    </UModal>
  </div>
</template>
