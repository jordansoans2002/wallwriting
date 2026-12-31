<script setup lang="ts">
import { useEventListener, useLocalStorage } from '@vueuse/core'
import { canListScreens, listScreens, type ScreenInfo } from '~/lib/screens'
import { useLiveStore } from '~/stores/live'

// Where to show the slides (docs/features/live-display.md#starting-a-presentation).
// Audience only: the stage display comes in Phase 4.
const { t } = useI18n()
const live = useLiveStore()

type Found = 'looking' | 'found' | 'refused' | 'none' | 'cant-list'
const found = ref<Found>('looking')
const screens = shallowRef<ScreenInfo[]>([])

/** The last choice, remembered: "window", "here", or a screen's name. */
const remembered = useLocalStorage('wallwriting:present-on', '')
const choice = ref('window')
const blocked = ref(false)

const nameOf = (s: ScreenInfo, i: number) => s.label || t('live.screenName', { n: i + 1 })
const options = computed(() => [
  ...screens.value.map((s, i) => ({
    value: `screen:${nameOf(s, i)}:${i}`,
    label: `${nameOf(s, i)} · ${s.width} × ${s.height}`,
    screen: s,
  })),
  { value: 'window', label: t('live.window'), description: t('live.windowHint') },
  { value: 'here', label: t('live.here'), description: t('live.hereHint') },
])

const extended = () => (window.screen as Screen & { isExtended?: boolean }).isExtended
async function look() {
  screens.value = []
  if (!canListScreens()) found.value = 'cant-list'
  // Known without asking permission.
  else if (extended() === false) found.value = 'none'
  else {
    found.value = 'looking'
    try {
      screens.value = (await listScreens()).filter((s) => !s.isCurrent)
      found.value = screens.value.length ? 'found' : 'none'
    } catch {
      found.value = 'refused'
    }
  }
  const values = options.value.map((o) => o.value)
  if (values.includes(remembered.value)) choice.value = remembered.value
  else if (screens.value.length) choice.value = values[0]!
  else choice.value = found.value === 'none' ? 'here' : 'window'
}
watch(
  () => live.dialogOpen,
  (open) => {
    blocked.value = false
    if (open) void look()
  },
)
// A projector plugged in while the dialog is open.
useEventListener(
  () => window.screen as unknown as EventTarget,
  'change',
  () => {
    if (live.dialogOpen) void look()
  },
)

function start() {
  const option = options.value.find((o) => o.value === choice.value)
  if (!option) return
  remembered.value = option.value
  const screen = 'screen' in option ? option.screen : null
  blocked.value = !live.start(option.value === 'here' ? 'here' : 'window', screen)
  if (!blocked.value) live.dialogOpen = false
}

const hint = computed(
  () =>
    ({
      looking: t('live.findingScreens'),
      found: '',
      refused: t('live.refused'),
      none: t('live.noSecond'),
      'cant-list': t('live.cantList'),
    })[found.value],
)
</script>

<template>
  <UModal v-model:open="live.dialogOpen" :title="t('live.title')" :description="t('live.where')">
    <template #body>
      <form id="present" class="flex flex-col gap-4" @submit.prevent="start">
        <p v-if="hint" class="text-sm text-muted" role="status">{{ hint }}</p>
        <URadioGroup
          v-model="choice"
          :items="options"
          variant="table"
          :aria-label="t('live.where')"
        />
        <UAlert
          v-if="blocked"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="t('live.blocked')"
        />
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :label="t('common.cancel')"
          @click="live.dialogOpen = false"
        />
        <UButton
          type="submit"
          form="present"
          icon="i-lucide-play"
          :disabled="found === 'looking'"
          :label="t('live.start')"
        />
      </div>
    </template>
  </UModal>
</template>
