<script setup lang="ts">
import { detectScript, fontsForScript, textDefaults, type ServiceTextBox } from '@wallwriting/core'
import { addSlideImage, slideImageUrl } from '~/lib/slide-images'
import { useEditorStore } from '~/stores/editor'
import { useServiceStore } from '~/stores/service'

// Slide settings: the slide's background, then the selected text
// box (docs/tech/ui.md#service-slides). Details typed here and on the
// slide's card are the same.
const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const service = useServiceStore()

const slide = computed(() => service.selected)
const box = computed(() => service.box)

// Background image.
const fileInput = useTemplateRef<HTMLInputElement>('file')
const adding = ref(false)
const imageProblem = ref(false)
watch(
  () => slide.value?.id,
  () => (imageProblem.value = false),
)
const thumbnail = computed(
  () => slide.value?.design.image && slideImageUrl(slide.value.design.image.id),
)

async function pickImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const id = slide.value?.id
  if (!file || !id) return
  adding.value = true
  imageProblem.value = false
  try {
    const image = await addSlideImage(file)
    // The slide it was picked for, which may no longer be the one open.
    const target = service.slides.find((s) => s.id === id)
    if (target) service.design(target, (d) => (d.image = image))
  } catch (e) {
    console.error(e)
    imageProblem.value = true
  } finally {
    adding.value = false
  }
}
function removeImage() {
  if (slide.value) service.design(slide.value, (d) => (d.image = null))
}

/** One of the selected box's settings. */
function boxValue<K extends keyof ServiceTextBox>(key: K, empty: ServiceTextBox[K]) {
  return computed({
    get: () => box.value?.[key] ?? empty,
    set: (value: ServiceTextBox[K]) => {
      if (slide.value && box.value) service.changeBox(slide.value, box.value.id, { [key]: value })
    },
  })
}
const name = boxValue('name', '')
const prefix = boxValue('prefix', '')
const bold = boxValue('bold', false)
const italic = boxValue('italic', false)
const align = boxValue('align', 'center')
const anchor = boxValue('anchor', 'middle')
const size = computed({
  get: () => box.value?.size ?? 40,
  // Emptied while typing: keeps the last size.
  set: (value: number | null | undefined) => {
    if (value && slide.value && box.value) {
      service.changeBox(slide.value, box.value.id, { size: value })
    }
  },
})
const colour = computed({
  get: () => `#${box.value?.colour ?? 'FFFFFF'}`,
  set: (value: string | null) => {
    if (!value || !slide.value || !box.value) return
    service.changeBox(slide.value, box.value.id, { colour: value.replace('#', '').toUpperCase() })
  },
})
const weekly = computed({
  get: () => box.value?.weekly ?? false,
  set: (value: boolean) => {
    if (slide.value && box.value) service.setWeekly(slide.value, box.value, value)
  },
})
const text = computed({
  get: () => (slide.value && box.value ? service.textOf(slide.value, box.value) : ''),
  set: (value: string) => {
    if (slide.value && box.value) service.setText(slide.value, box.value, value)
  },
})

// Font and line spacing follow the text's script until they're set.
const defaults = computed(() => textDefaults(text.value))
function setOrDefault<K extends 'font' | 'lineSpacing'>(key: K, value: ServiceTextBox[K]) {
  if (!slide.value || !box.value || value == null) return
  const id = box.value.id
  service.design(slide.value, (d) => {
    const target = d.boxes.find((b) => b.id === id)
    if (!target) return
    if ((value as unknown) === defaults.value[key]) Reflect.deleteProperty(target, key)
    else target[key] = value
  })
}
const font = computed({
  get: () => box.value?.font ?? defaults.value.font,
  set: (value: string) => setOrDefault('font', value),
})
const lineSpacing = computed({
  get: () => box.value?.lineSpacing ?? defaults.value.lineSpacing,
  set: (value: number) => setOrDefault('lineSpacing', value),
})
const fonts = computed(() => {
  const families = fontsForScript(detectScript(text.value) ?? 'latin').map((f) => f.family)
  return families.includes(font.value) ? families : [...families, font.value]
})

const alignments = computed(() => [
  { label: t('settings.left'), value: 'left' as const, icon: 'i-lucide-align-left' },
  { label: t('settings.centre'), value: 'center' as const, icon: 'i-lucide-align-center' },
  { label: t('settings.right'), value: 'right' as const, icon: 'i-lucide-align-right' },
])
const verticals = computed(() => [
  {
    label: t('settings.top'),
    value: 'top' as const,
    icon: 'i-lucide-align-vertical-justify-start',
  },
  {
    label: t('settings.middle'),
    value: 'middle' as const,
    icon: 'i-lucide-align-vertical-justify-center',
  },
  {
    label: t('settings.bottom'),
    value: 'bottom' as const,
    icon: 'i-lucide-align-vertical-justify-end',
  },
])

function withUndo(title: string, undo: () => void) {
  toast.add({
    title,
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}
function removeBox() {
  if (!slide.value || !box.value) return
  withUndo(
    t('slides.boxRemoved', { name: box.value.name }),
    service.removeBox(slide.value, box.value.id),
  )
}
function reset() {
  if (!slide.value) return
  withUndo(t('slides.wasReset', { name: slide.value.design.name }), service.reset(slide.value.id))
}
async function updatePreset() {
  const preset = editor.preset?.name ?? ''
  await editor.updatePreset()
  toast.add({ title: t('presets.updated', { name: preset }), icon: 'i-lucide-save' })
}
const saveOpen = ref(false)
</script>

<template>
  <div class="flex h-full min-h-0 w-full flex-col">
    <EditorPanelHeader :title="t('panels.slideSettings')" :subtitle="slide?.design.name" />
    <EditorSavePreset v-model:open="saveOpen" />

    <div v-if="slide" class="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      <section class="flex flex-col gap-2 border-b border-default py-3 text-sm">
        <div class="flex items-center gap-2">
          <span class="w-24 shrink-0">{{ t('slides.background') }}</span>
          <img
            v-if="thumbnail"
            :src="thumbnail"
            alt=""
            class="h-7 w-12 rounded-sm object-cover ring-1 ring-accented"
          />
          <input
            ref="file"
            type="file"
            accept="image/*"
            class="hidden"
            :aria-label="t('slides.imageFile')"
            @change="pickImage"
          />
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :loading="adding"
            :label="slide.design.image ? t('slides.changeImage') : t('slides.addImage')"
            @click="fileInput?.click()"
          />
          <UButton
            v-if="slide.design.image"
            size="sm"
            color="neutral"
            variant="ghost"
            :label="t('slides.removeImage')"
            @click="removeImage"
          />
        </div>
        <p v-if="imageProblem" role="alert" class="text-xs text-error">
          {{ t('slides.imageProblem') }}
        </p>
        <p v-else-if="slide.design.image && thumbnail === null" class="text-xs text-warning">
          {{ t('slides.imageMissing') }}
        </p>
      </section>

      <EditorSettingsGroup :title="t('slides.textBoxes')">
        <div class="flex flex-wrap gap-1.5 py-1">
          <UButton
            v-for="b in slide.design.boxes"
            :key="b.id"
            size="sm"
            :color="b.id === service.boxId ? 'primary' : 'neutral'"
            :variant="b.id === service.boxId ? 'soft' : 'outline'"
            :aria-pressed="b.id === service.boxId"
            :label="b.name"
            @click="service.boxId = b.id"
          />
          <UButton
            size="sm"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            class="border-dashed"
            :label="t('slides.addBox')"
            @click="service.addBox(slide)"
          />
        </div>
      </EditorSettingsGroup>

      <div v-if="box" :key="box.id" class="flex flex-col gap-3 py-3 text-sm">
        <UFormField :label="t('slides.boxName')">
          <UInput v-model="name" class="w-full" />
        </UFormField>
        <UCheckbox
          v-model="weekly"
          :label="t('slides.weekly')"
          :description="t('slides.weeklyHint')"
        />
        <UFormField v-if="weekly" :label="t('slides.prefix')" :help="t('slides.prefixHelp')">
          <UTextarea
            v-model="prefix"
            :rows="1"
            autoresize
            class="w-full"
            :placeholder="t('common.none')"
          />
        </UFormField>
        <UFormField :label="t('slides.text')">
          <UTextarea
            v-model="text"
            :rows="2"
            autoresize
            class="w-full"
            :placeholder="weekly ? t('slides.notFilledIn') : undefined"
          />
        </UFormField>

        <div class="flex items-center gap-2">
          <span class="w-24 shrink-0">{{ t('songSettings.font') }}</span>
          <USelect
            v-model="font"
            :items="fonts"
            size="sm"
            class="min-w-0 flex-1"
            :aria-label="t('songSettings.font')"
          />
        </div>
        <div class="flex items-center gap-2">
          <span class="w-24 shrink-0">{{ t('songSettings.size') }}</span>
          <UInputNumber
            v-model="size"
            :min="8"
            :max="400"
            size="sm"
            class="w-28"
            :aria-label="t('songSettings.size')"
          />
          <UButton
            icon="i-lucide-bold"
            size="sm"
            :color="bold ? 'primary' : 'neutral'"
            :variant="bold ? 'soft' : 'ghost'"
            :aria-label="t('songSettings.bold')"
            :aria-pressed="bold"
            @click="bold = !bold"
          />
          <UButton
            icon="i-lucide-italic"
            size="sm"
            :color="italic ? 'primary' : 'neutral'"
            :variant="italic ? 'soft' : 'ghost'"
            :aria-label="t('songSettings.italic')"
            :aria-pressed="italic"
            @click="italic = !italic"
          />
        </div>
        <div class="flex items-center gap-2">
          <span class="w-24 shrink-0">{{ t('songSettings.lineSpacing') }}</span>
          <UInputNumber
            v-model="lineSpacing"
            :min="0.8"
            :max="5"
            :step="0.05"
            size="sm"
            class="w-28"
            :aria-label="t('songSettings.lineSpacing')"
          />
        </div>
        <div class="flex items-center gap-2">
          <span class="w-24 shrink-0">{{ t('slides.colour') }}</span>
          <EditorSettingsColor v-model="colour" :label="t('slides.colour')" />
        </div>
        <div class="flex items-center gap-2">
          <span class="w-24 shrink-0">{{ t('presentationSettings.alignment') }}</span>
          <EditorSettingsSegmented
            v-model="align"
            :items="alignments"
            :label="t('presentationSettings.alignment')"
          />
          <EditorSettingsSegmented
            v-model="anchor"
            :items="verticals"
            :label="t('presentationSettings.verticalAlignment')"
          />
        </div>
        <UButton
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          size="sm"
          class="self-start"
          :label="t('slides.removeBox')"
          @click="removeBox"
        />
      </div>
      <p v-else class="py-3 text-sm text-muted">{{ t('slides.pickBox') }}</p>
    </div>

    <div v-if="slide" class="flex shrink-0 flex-col gap-1.5 border-t border-default px-4 py-2.5">
      <p class="text-xs text-muted">
        {{ editor.preset ? t('slides.presetHint') : t('slides.noPresetHint') }}
      </p>
      <div class="flex gap-1.5">
        <template v-if="editor.preset">
          <UButton
            class="flex-1 justify-center"
            size="sm"
            color="neutral"
            variant="outline"
            :disabled="!service.canReset(slide)"
            :label="t('slides.reset')"
            @click="reset"
          />
          <UButton
            class="flex-1 justify-center"
            size="sm"
            color="neutral"
            variant="outline"
            :disabled="!editor.hasChanges"
            :label="t('slides.updatePreset')"
            :title="t('presets.update', { name: editor.preset.name })"
            @click="updatePreset"
          />
        </template>
        <UButton
          v-else
          class="flex-1 justify-center"
          size="sm"
          color="neutral"
          variant="outline"
          :label="t('presets.saveAsNew')"
          @click="saveOpen = true"
        />
      </div>
    </div>
  </div>
</template>
