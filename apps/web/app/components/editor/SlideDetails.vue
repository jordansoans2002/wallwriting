<script setup lang="ts">
import type { ServiceSlide } from '@wallwriting/core'
import { useServiceStore } from '~/stores/service'

// This week's details of one slide: a field for each box that changes each
// week, with its prefix locked at the front
// (docs/features/service-slides.md#filling-in-the-details).
// `large`: touch-sized, for phones.
const props = defineProps<{ slide: ServiceSlide; large?: boolean }>()
// A field was clicked into: the slide opens, with that box selected.
const emit = defineEmits<{ focused: [boxId: string] }>()
const { t } = useI18n()
const service = useServiceStore()

/**
 * Enter goes to the next field, on the next slide too, so a whole service is
 * filled in without the mouse. Shift+Enter starts a new line.
 */
function next(event: KeyboardEvent) {
  // Enter also picks a word in Indic and other keyboards.
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  const field = event.target as HTMLTextAreaElement
  const all = [
    ...(field
      .closest('[data-details]')
      ?.querySelectorAll<HTMLTextAreaElement>('textarea[data-detail]') ?? []),
  ]
  const following = all[all.indexOf(field) + 1]
  if (following) following.focus()
  else field.blur()
}
const boxes = computed(() => props.slide.design.boxes.filter((b) => b.weekly))
const isEmpty = (id: string) => !props.slide.details[id]?.trim()
</script>

<template>
  <label v-for="b in boxes" :key="b.id" class="flex flex-col gap-0.5">
    <span class="text-xs text-muted">{{ b.name }}</span>
    <span
      class="flex overflow-hidden rounded-md border bg-default focus-within:ring-2 focus-within:ring-primary"
      :class="isEmpty(b.id) ? 'border-warning' : 'border-accented'"
    >
      <span
        v-if="b.prefix.trim()"
        class="flex max-w-1/2 shrink-0 items-center border-r border-default bg-elevated px-2 text-muted"
        :class="large ? 'text-base' : 'text-sm'"
        :title="t('slides.prefixHint')"
      >
        <span class="truncate">{{ b.prefix.trim() }}</span>
      </span>
      <UTextarea
        data-detail
        enterkeyhint="next"
        :model-value="slide.details[b.id] ?? ''"
        :rows="1"
        autoresize
        :maxrows="6"
        variant="none"
        :size="large ? 'xl' : 'sm'"
        class="min-w-0 flex-1"
        :ui="{ base: 'resize-none' }"
        :placeholder="t('slides.notFilledIn')"
        :aria-label="t('slides.fieldOf', { slide: slide.design.name, box: b.name })"
        @update:model-value="service.setText(slide, b, String($event ?? ''))"
        @keydown.enter="next"
        @focus="emit('focused', b.id)"
      />
    </span>
  </label>
</template>
