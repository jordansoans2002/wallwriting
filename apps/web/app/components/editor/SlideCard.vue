<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { isSlideHidden, type ServiceSlide } from '@wallwriting/core'
import { useEditorStore } from '~/stores/editor'
import { useServiceStore } from '~/stores/service'

// A service slide in the Slides panel: this week's details to fill in, and
// whether it's in this service. A hidden one is greyed out, and can still be
// filled in (docs/tech/ui.md#service-slides).
const props = defineProps<{ slide: ServiceSlide }>()
// Opened, or duplicated: the phone drawer closes.
const emit = defineEmits<{ picked: [] }>()
const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const service = useServiceStore()
const { isPhone } = useEditorLayout()

const name = computed(() => props.slide.design.name.trim() || t('slides.untitled'))
const isOpen = computed(() => props.slide.id === editor.openSlideId)
const hidden = computed(() => isSlideHidden(props.slide))
function toggleHidden() {
  if (hidden.value) editor.showSlide(props.slide.id)
  else editor.hideSlide(props.slide.id)
}

function open() {
  service.open(props.slide.id)
  emit('picked')
}
function withUndo(title: string, undo: () => void) {
  toast.add({
    title,
    duration: 6000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}

const menu = computed<DropdownMenuItem[][]>(() => {
  const id = props.slide.id
  return [
    [
      {
        label: t('slides.duplicate'),
        icon: 'i-lucide-copy',
        onSelect: () => {
          service.duplicate(id)
          emit('picked')
        },
      },
      {
        label: t('slides.reset'),
        icon: 'i-lucide-rotate-ccw',
        disabled: !service.canReset(props.slide),
        onSelect: () => withUndo(t('slides.wasReset', { name: name.value }), service.reset(id)),
      },
    ],
    [
      {
        label: t('slides.remove'),
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => withUndo(t('slides.removed', { name: name.value }), service.remove(id)),
      },
    ],
  ]
})
</script>

<template>
  <li
    class="flex flex-col gap-1.5 rounded-md border px-2.5 pt-1 pb-2"
    :class="[
      isOpen ? 'border-primary bg-primary/10' : 'border-default bg-default',
      hidden && 'opacity-60',
    ]"
  >
    <div class="flex items-center gap-1">
      <button
        type="button"
        class="min-w-0 flex-1 cursor-pointer truncate py-1 text-left font-medium text-highlighted focus-visible:outline-2 focus-visible:outline-primary pointer-coarse:min-h-11"
        :aria-current="isOpen ? 'true' : undefined"
        @click="open"
      >
        {{ name }}
      </button>
      <span v-if="hidden" class="shrink-0 text-xs text-muted">{{ t('slides.hidden') }}</span>
      <UTooltip :text="hidden ? t('slides.show') : t('slides.hide')">
        <UButton
          :icon="hidden ? 'i-lucide-eye-off' : 'i-lucide-eye'"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="hidden ? t('slides.showNamed', { name }) : t('slides.hideNamed', { name })"
          @click="toggleHidden"
        />
      </UTooltip>
      <UDropdownMenu :items="menu" :content="{ align: 'end' }">
        <UButton
          icon="i-lucide-ellipsis"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="t('slides.actionsFor', { name })"
        />
      </UDropdownMenu>
    </div>
    <EditorSlideDetails :slide="slide" :large="isPhone" @focused="service.open(slide.id, $event)" />
  </li>
</template>
