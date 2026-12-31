<script setup lang="ts">
import {
  fontsUsed,
  unfilledBoxes,
  layoutPresentation,
  presentationOrder,
  type LeftOutReason,
  type SlideWarning,
  type SongWarning,
  type ServiceSlide,
} from '@wallwriting/core'
import { useLocalStorage } from '@vueuse/core'
import { exportPpt } from '~/lib/export-ppt'
import { browserMeasurer, fontsVersion } from '~/lib/measure'
import { safeFileName } from '~/lib/save-file'
import { slideImageUrl } from '~/lib/slide-images'
import { shownVersionNames } from '~/lib/song-label'
import { useEditorStore } from '~/stores/editor'
import { useServiceStore } from '~/stores/service'
import { useExportStore } from '~/stores/export'
import { usePresetsStore } from '~/stores/presets'

// The export summary (docs/features/export.md#export-summary): every song with
// the versions chosen and every service slide, in the order they're exported,
// with their warnings; what's left out; and the file's name.
const { t } = useI18n()
const toast = useToast()
const target = useExportStore()
const presets = usePresetsStore()
const editor = useEditorStore()
const service = useServiceStore()

/** One option for all the service slides, remembered on this device. */
const withSlides = useLocalStorage('wallwriting:export-slides', true)
const hasSlides = computed(
  () => !target.itemId && (target.presentation?.serviceSlides?.length ?? 0) > 0,
)
const { baseURL } = useRuntimeConfig().app

const laid = computed(() => {
  const p = target.presentation
  if (!target.open || !p) return null
  void fontsVersion.value
  return layoutPresentation(p, {
    preset: presets.byId(p.settings?.presetId ?? null)?.settings ?? {},
    measurer: browserMeasurer,
    serviceSlides: withSlides.value,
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
  id: string
  title: string
  /** Under the title: a song's versions. */
  versions: string
  slides: number
  warnings: string[]
  leftOut: string | null
  service: boolean
}

function serviceRow(slide: ServiceSlide, leftOut: boolean): Row {
  const laidOut = laid.value!.slides.filter((s) => s.itemId === slide.id && s.kind === 'service')
  const { image } = slide.design
  return {
    id: slide.id,
    title: slide.design.name.trim() || t('slides.untitled'),
    versions: '',
    slides: laidOut.length,
    warnings: leftOut
      ? []
      : [
          ...unfilledBoxes(slide).map((b) => t('export.notFilledIn', { name: b.name })),
          ...(image && slideImageUrl(image.id) === null ? [t('slides.imageMissing')] : []),
          ...(checked.value
            ? [
                ...laidOut.flatMap((s) => s.warnings.map((w) => t(`preview.warning.${w}`))),
                ...fontsUsed({ slides: laidOut }).notBundled.map((font) =>
                  t('export.missingFont', { font }),
                ),
              ]
            : []),
        ],
    leftOut: leftOut ? t('export.leftOut.no-position') : null,
    service: true,
  }
}

/** Opens a slide to fix it; only for the presentation being edited. */
const canGoTo = computed(() => target.presentation?.id === editor.presentation.id)
function goTo(id: string) {
  target.open = false
  service.open(id)
}

/** Every song and slide in the order they're exported, then the hidden slides. */
const rows = computed<Row[]>(() => {
  const p = target.presentation
  const l = laid.value
  if (!p || !l) return []
  const { ordered, unplaced, hidden } = presentationOrder({
    items: p.items.filter((i) => !target.itemId || i.id === target.itemId),
    serviceSlides: hasSlides.value && withSlides.value ? (p.serviceSlides ?? []) : [],
  })
  return [
    ...ordered.map((entry): Row => {
      if (entry.kind === 'service') return serviceRow(entry.slide, false)
      const { item } = entry
      const slides = l.slides.filter((s) => s.itemId === item.id && s.kind !== 'blank')
      const song = l.songs.find((s) => s.item.id === item.id)
      const bySlide = new Map<SlideWarning, number>()
      for (const s of slides) {
        for (const w of s.warnings) bySlide.set(w, (bySlide.get(w) ?? 0) + 1)
      }
      return {
        id: item.id,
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
        leftOut: leftOutText(l.leftOut.find((x) => x.item.id === item.id)?.reason),
        service: false,
      }
    }),
    ...unplaced.map((s) => serviceRow(s, false)),
    ...hidden.map((s) => serviceRow(s, true)),
  ]
})

function leftOutText(reason: LeftOutReason | undefined): string | null {
  return reason ? t(`export.leftOut.${reason}`) : null
}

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

        <UCheckbox v-if="hasSlides" v-model="withSlides" :label="t('export.withSlides')" />

        <ul
          class="divide-y divide-default rounded-md border border-default"
          :aria-label="hasSlides ? t('export.order') : t('export.songs')"
        >
          <li v-for="row in rows" :key="row.id" class="px-3 py-2">
            <div class="flex items-baseline gap-3">
              <span
                class="min-w-0 flex-1 truncate font-medium"
                :class="row.leftOut ? 'text-muted line-through' : 'text-highlighted'"
              >
                {{ row.title }}
              </span>
              <UButton
                v-if="row.service && canGoTo && (row.leftOut || row.warnings.length)"
                size="xs"
                variant="link"
                class="p-0"
                :label="t('export.goToSlide')"
                @click="goTo(row.id)"
              />
              <span v-if="!row.leftOut" class="shrink-0 text-xs text-muted tabular-nums">
                {{ row.service ? t('slides.slide') : t('export.slides', row.slides) }}
              </span>
            </div>
            <div v-if="row.versions" class="truncate text-xs text-muted">{{ row.versions }}</div>
            <p
              v-for="message in row.leftOut ? [row.leftOut] : row.warnings"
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
