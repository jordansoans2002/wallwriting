<script setup lang="ts">
import { useServiceStore } from '~/stores/service'

// A service slide open in place of the lyrics: its name, then the slide itself
// (docs/tech/ui.md#service-slides). On phones (`compact`) its details sit below
// it, so the slide stays in view while typing.
defineProps<{ compact?: boolean }>()
const { t } = useI18n()
const service = useServiceStore()

const name = computed({
  get: () => service.selected?.design.name ?? '',
  set: (value: string) => {
    if (service.selected) service.design(service.selected, (d) => (d.name = value))
  },
})
</script>

<template>
  <div v-if="service.selected" class="flex h-full min-h-0 w-full flex-col overflow-y-auto">
    <div class="shrink-0" :class="compact ? 'p-2' : 'px-4 pt-3 pb-3'">
      <UFormField :label="compact ? undefined : t('slides.nameLabel')">
        <UInput
          v-model="name"
          :size="compact ? 'lg' : 'xl'"
          class="w-full"
          :placeholder="t('slides.untitled')"
          :aria-label="t('slides.nameLabel')"
        />
      </UFormField>
    </div>
    <EditorSlideStage
      :key="service.selected.id"
      :slide="service.selected"
      :compact="compact"
      :class="compact ? 'shrink-0' : 'min-h-0 flex-1'"
    />
    <div v-if="compact" data-details class="flex flex-col gap-3 p-2">
      <EditorSlideDetails :slide="service.selected" large @focused="service.boxId = $event" />
    </div>
  </div>
</template>
