<script setup lang="ts">
import {
  fontsUsed,
  layoutPresentation,
  type LeftOutReason,
  type SlideWarning,
  type SongItem,
  type SongWarning,
} from '@wallwriting/core'
import { exportPpt } from '~/lib/export-ppt'
import { browserMeasurer, fontsVersion } from '~/lib/measure'
import { safeFileName } from '~/lib/save-file'
import { shownVersionNames } from '~/lib/song-label'
import { useExportStore } from '~/stores/export'
import { usePresetsStore } from '~/stores/presets'

// The export summary (docs/features/export.md#export-summary): every song with
// the versions chosen, its warnings, songs left out, and the file's name.
const { t } = useI18n()
const toast = useToast()
const target = useExportStore()
const presets = usePresetsStore()
const { baseURL } = useRuntimeConfig().app

const laid = computed(() => {
  const p = target.presentation
  if (!target.open || !p) return null
  void fontsVersion.value
  return layoutPresentation(p, {
    preset: presets.byId(p.settings?.presetId ?? null)?.settings ?? {},
    measurer: browserMeasurer,
    ...(target.itemId && { onlyItemId: target.itemId }),
  })
})

// Text is measured with the slide fonts, so warnings wait until they've loaded.
const checked = ref(false)
const fileName = ref('')
const exporting = ref(false)
const failed = ref(false)

watch(
  () => target.open,
  async (open) => {
    checked.value = false
    failed.value = false
    if (!open || !target.presentation) return
    fileName.value = defaultName()
    // Laying out asks for the fonts it measures with.
    void laid.value
    await document.fonts.ready
    checked.value = true
  },
)

/** The presentation's name (docs/features/presentations.md#name), or the song's title. */
function defaultName(): string {
  const p = target.presentation!
  const item = target.itemId ? p.items.find((i) => i.id === target.itemId) : null
  const name = item ? item.title.trim() || item.song.titles[0]?.trim() : p.name.trim()
  return safeFileName(name || '') || t('export.defaultName')
}

interface Row {
  item: SongItem
  title: string
  versions: string
  slides: number
  warnings: string[]
  leftOut: LeftOutReason | null
}

/** Every song in order, the ones left out included. */
const rows = computed<Row[]>(() => {
  const p = target.presentation
  const l = laid.value
  if (!p || !l) return []
  return p.items
    .filter((i) => !target.itemId || i.id === target.itemId)
    .map((item) => {
      const slides = l.slides.filter((s) => s.itemId === item.id && s.kind !== 'blank')
      const song = l.songs.find((s) => s.item.id === item.id)
      const bySlide = new Map<SlideWarning, number>()
      for (const s of slides) {
        for (const w of s.warnings) bySlide.set(w, (bySlide.get(w) ?? 0) + 1)
      }
      return {
        item,
        title: item.title.trim() || item.song.titles[0]?.trim() || t('songs.untitled'),
        versions: shownVersionNames(item),
        slides: slides.length,
        warnings: checked.value
          ? [
              ...[...bySlide].map(([w, n]) =>
                t('export.slideWarning', { warning: t(`preview.warning.${w}`), n }, n),
              ),
              ...(song?.warnings ?? []).map(songWarning),
              ...fontsUsed({ slides }).notBundled.map((font) => t('export.missingFont', { font })),
            ]
          : [],
        leftOut: l.leftOut.find((x) => x.item.id === item.id)?.reason ?? null,
      }
    })
})

function songWarning(w: SongWarning): string {
  if (w.kind === 'unknown-stanza') return t('songSettings.unknownStanza', { n: w.stanza })
  if (w.kind === 'invalid-selection') return t('songSettings.invalidStanza', { text: w.text })
  return t('songSettings.labelsDiffer')
}

const nothing = computed(() => !laid.value?.slides.length)
const hasWarnings = computed(() => rows.value.some((r) => r.leftOut || r.warnings.length))
const name = computed(() => safeFileName(fileName.value.replace(/\.pptx$/i, '')))

async function save() {
  if (!laid.value || nothing.value || !name.value || exporting.value) return
  exporting.value = true
  failed.value = false
  try {
    // Shapes fitted to the text need the slide fonts too.
    await document.fonts.ready
    await exportPpt(laid.value, name.value, baseURL)
    toast.add({ title: t('export.done', { name: `${name.value}.pptx` }), icon: 'i-lucide-check' })
    target.open = false
  } catch (e) {
    console.error(e)
    failed.value = true
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="target.open"
    :title="target.itemId ? t('export.songTitle') : t('export.title')"
    :description="t('export.hint')"
  >
    <template #body>
      <form id="export-ppt" class="flex flex-col gap-4" @submit.prevent="save">
        <UFormField
          :label="t('export.fileName')"
          :error="name ? undefined : t('export.nameNeeded')"
        >
          <UInput v-model="fileName" class="w-full" :aria-label="t('export.fileName')">
            <template #trailing>
              <span class="text-sm text-muted">.pptx</span>
            </template>
          </UInput>
        </UFormField>

        <ul
          class="divide-y divide-default rounded-md border border-default"
          :aria-label="t('export.songs')"
        >
          <li v-for="row in rows" :key="row.item.id" class="px-3 py-2">
            <div class="flex items-baseline gap-3">
              <span
                class="min-w-0 flex-1 truncate font-medium"
                :class="row.leftOut ? 'text-muted line-through' : 'text-highlighted'"
              >
                {{ row.title }}
              </span>
              <span v-if="!row.leftOut" class="shrink-0 text-xs text-muted tabular-nums">
                {{ t('export.slides', row.slides) }}
              </span>
            </div>
            <div v-if="row.versions" class="truncate text-xs text-muted">{{ row.versions }}</div>
            <p
              v-for="message in row.leftOut ? [t(`export.leftOut.${row.leftOut}`)] : row.warnings"
              :key="message"
              class="mt-1 flex items-start gap-1.5 text-xs text-toned"
            >
              <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-3.5 shrink-0 text-warning" />
              {{ message }}
            </p>
          </li>
        </ul>

        <p class="text-xs text-muted">{{ t('export.closeNotExact') }}</p>
        <UAlert
          v-if="failed"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="t('export.failed')"
        />
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :label="t('common.cancel')"
          @click="target.open = false"
        />
        <UButton
          type="submit"
          form="export-ppt"
          icon="i-lucide-download"
          :loading="exporting"
          :disabled="nothing || !name"
          :label="hasWarnings && !nothing ? t('export.exportAnyway') : t('export.export')"
        />
      </div>
    </template>
  </UModal>
</template>
