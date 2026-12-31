<script setup lang="ts">
import { useEditorStore } from '~/stores/editor'
import { useServiceStore } from '~/stores/service'

// Every service slide, with this week's details filled in from one list
// (docs/tech/ui.md#service-slides).
// Opening, adding or duplicating a slide: the phone drawer closes.
const emit = defineEmits<{ picked: [] }>()
const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const service = useServiceStore()

function add() {
  service.addSlide()
  emit('picked')
}
function clearDetails() {
  const undo = service.clearDetails()
  toast.add({
    title: t('slides.detailsCleared'),
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}
</script>

<template>
  <div class="flex h-full w-full min-w-0 flex-col bg-muted/40">
    <EditorPanelHeader
      :title="t('panels.slides')"
      :subtitle="
        editor.preset && service.slides.length
          ? t('slides.fromPreset', { name: editor.preset.name })
          : undefined
      "
    />
    <p v-if="service.slides.length === 0" class="flex-1 p-6 text-center text-sm text-muted">
      {{ t('slides.none') }}
    </p>
    <ul
      v-else
      class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2"
      :aria-label="t('panels.slides')"
      data-details
    >
      <EditorSlideCard
        v-for="slide in service.slides"
        :key="slide.id"
        :slide="slide"
        @picked="emit('picked')"
      />
    </ul>

    <div class="flex shrink-0 flex-col gap-1.5 border-t border-default p-2">
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        block
        class="border-dashed"
        @click="add"
      >
        {{ t('slides.add') }}
      </UButton>
      <UButton
        v-if="service.slides.length"
        color="neutral"
        variant="ghost"
        block
        :disabled="!service.hasDetails"
        @click="clearDetails"
      >
        {{ t('slides.clearDetails') }}
      </UButton>
    </div>
  </div>
</template>
