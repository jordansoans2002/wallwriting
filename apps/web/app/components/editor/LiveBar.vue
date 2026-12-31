<script setup lang="ts">
import { useLiveStore } from '~/stores/live'

// Under the top bar while presenting (docs/tech/ui.md#screen-layout): what's on
// screen and the controls. Always dark, so it stands out in both themes. With
// one screen, the slides themselves cover the page.
defineProps<{ compact?: boolean }>()

const { t } = useI18n()
const live = useLiveStore()

const what = computed(() => {
  const now = live.onScreen
  if (!now) return ''
  const { slide } = now
  const parts = [now.title || t('live.untitled')]
  if (slide.kind === 'blank') parts.push(t('live.blank'))
  if (slide.kind === 'title') parts.push(t('live.titleSlide'))
  if (slide.kind === 'lyrics') {
    if (slide.label) {
      parts.push(slide.continued ? t('preview.continued', { label: slide.label }) : slide.label)
    }
    parts.push(t('live.position', { n: slide.number, of: now.of }))
  }
  return parts.join(' · ')
})

/** Buttons keep the focus out of the way, so the slide keys work after a press. */
function released(e: MouseEvent) {
  ;(e.currentTarget as HTMLElement).blur()
}
</script>

<template>
  <section
    class="dark flex shrink-0 flex-wrap items-center gap-2 border-b border-default bg-default py-1.5 text-default"
    :class="compact ? 'px-2' : 'px-4'"
    :aria-label="t('live.controls')"
  >
    <span class="flex shrink-0 items-center gap-1.5 text-sm font-bold text-error uppercase">
      <span class="size-2.5 rounded-full bg-error" />
      {{ t('live.live') }}
    </span>
    <span class="min-w-0 truncate text-sm" role="status">{{ what }}</span>

    <template v-if="live.mode === 'window'">
      <span v-if="!live.connected" class="flex items-center gap-2 text-sm text-warning">
        {{ t('live.closed') }}
        <UButton
          size="sm"
          color="warning"
          variant="soft"
          :label="t('live.reopen')"
          @click="live.reopen()"
        />
      </span>
      <span v-else-if="live.answered && !live.fullScreen" class="flex items-center gap-2 text-sm">
        <UButton
          size="sm"
          color="neutral"
          variant="soft"
          icon="i-lucide-maximize"
          :label="t('live.fullScreen')"
          @click="live.makeFullScreen()"
        />
        <span v-if="live.fullScreenRefused" class="text-warning">{{ t('live.clickWindow') }}</span>
      </span>
    </template>

    <div class="flex-1" />

    <div class="flex flex-wrap items-center gap-2">
      <UButton
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="outline"
        :aria-label="t('live.previous')"
        :disabled="live.place.previous === null"
        @click="(live.step(-1), released($event))"
      />
      <UButton
        icon="i-lucide-chevron-right"
        color="neutral"
        variant="outline"
        :aria-label="t('live.next')"
        :disabled="live.place.next === null"
        @click="(live.step(1), released($event))"
      />
      <UButton
        color="neutral"
        :variant="live.state.black ? 'solid' : 'outline'"
        :aria-pressed="live.state.black"
        :label="t('live.black')"
        @click="(live.toggleBlack(), released($event))"
      />
      <UButton
        color="neutral"
        :variant="live.state.textCleared ? 'solid' : 'outline'"
        :aria-pressed="live.state.textCleared"
        :label="t('live.clearText')"
        @click="(live.toggleText(), released($event))"
      />
      <UButton
        :color="live.canUpdate ? 'primary' : 'neutral'"
        :variant="live.canUpdate ? 'solid' : 'outline'"
        :disabled="!live.canUpdate"
        :title="live.canUpdate ? t('live.updateHint') : undefined"
        :label="t('live.update')"
        @click="(live.update(), released($event))"
      />
      <UButton color="error" variant="outline" :label="t('live.stop')" @click="live.stop()" />
    </div>
  </section>

  <!-- One screen: over everything, full-screen. -->
  <Teleport v-if="live.mode === 'here'" to="body">
    <div class="fixed inset-0 z-[1000] cursor-none" data-testid="one-screen">
      <SlideScreen :layout="live.visible" :fade="live.fade" />
    </div>
  </Teleport>
</template>
