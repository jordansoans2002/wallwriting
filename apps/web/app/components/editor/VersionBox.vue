<script setup lang="ts">
import type { SelectItem } from '@nuxt/ui'
import { detectSections, type SongItem, type VersionType } from '@wallwriting/core'
import { useElementSize } from '@vueuse/core'
import { lyricLineFits } from '~/lib/preview/slides'
import { useEditorStore } from '~/stores/editor'
import { usePreviewLinkStore } from '~/stores/preview-link'

// One lyrics box. The dropdown above it picks which version it shows, so the
// order of versions is set here (docs/tech/ui.md#screen-layout).
const props = defineProps<{ item: SongItem; position: 0 | 1 }>()

const { t } = useI18n()
const toast = useToast()
const editor = useEditorStore()
const link = usePreviewLinkStore()

const NONE = '__none__'

const positionLabel = computed(() =>
  props.position === 0 ? t('editor.first') : t('editor.second'),
)

const versionId = computed({
  get: () => props.item.shownVersions[props.position] ?? NONE,
  set: (id: string) => editor.showVersion(props.item.id, props.position, id === NONE ? null : id),
})

const version = computed(() => props.item.song.versions.find((v) => v.id === versionId.value))

// The text editor is replaced when another version is picked, but kept when
// typing creates the version: replacing it then would lose the focus, the undo
// history and any character still being composed.
const editorKey = ref(0)
let keepEditor = false
watch(
  versionId,
  () => {
    if (!keepEditor) editorKey.value++
  },
  { flush: 'sync' },
)
function keepingEditor(change: () => void) {
  keepEditor = true
  change()
  keepEditor = false
}

// The box can always be typed in: with no version shown, the first text creates
// one (docs/features/song-editor.md#adding-and-managing-versions).
let cleared = false
const lyrics = computed({
  get: () => version.value?.lyrics ?? '',
  set: (text: string) => {
    if (!version.value) {
      if (!text) return
      keepingEditor(() => editor.addVersion(props.item.id, props.position, 'script'))
    }
    if (version.value) version.value.lyrics = text
    cleared = !text.trim()
  },
})

// Leaving a box whose text was cleared removes the version, unless the user
// named it. Switching to another window (to copy lyrics, say) isn't leaving.
function onLeave() {
  const v = version.value
  if (!cleared || !document.hasFocus()) return
  cleared = false
  if (!v || v.lyrics.trim() || !editor.autoNamed.has(v.id)) return
  keepingEditor(() => editor.removeVersion(props.item.id, v.id))
}

// The app can't tell another script from a translation, so the second box asks.
const versionType = computed({
  get: () => version.value?.type ?? 'script',
  set: (type: VersionType) => {
    if (version.value) editor.setVersionType(props.item.id, version.value.id, type)
  },
})
const versionTypes = computed<{ label: string; value: VersionType }[]>(() => [
  { label: t('versions.script'), value: 'script' },
  { label: t('versions.translation'), value: 'translation' },
])

// Detect sections (docs/features/song-editor.md#detect-sections): only on a
// click, and the button is off when there's nothing to convert.
// Lines too wide for the slide, underlined in the lyrics (docs/features/preview.md#warnings).
const lineWarnings = computed(() =>
  editor.selected?.id === props.item.id
    ? lyricLineFits(editor.preview, props.position).map((f) => ({
        line: f.line,
        message: t(`preview.lineWarning.${f.warning}`),
      }))
    : [],
)

// A clicked preview slide: show its lines here. A box hidden behind the other
// tab can't scroll, so it does this when it's next shown.
const lyricsBox = useTemplateRef<{ showLines: (from: number, to: number) => void }>('lyricsBox')
const lyricsArea = useTemplateRef<HTMLElement>('lyricsArea')
const { width: lyricsWidth } = useElementSize(lyricsArea)
let shownClick: typeof link.clicked = null
watch(
  [() => link.clicked, () => lyricsWidth.value > 0],
  ([clicked, visible]) => {
    if (!clicked || !visible || clicked === shownClick) return
    shownClick = clicked
    const lines = editor.preview.slides[clicked.index]?.slide?.versions[props.position]
    if (lines) lyricsBox.value?.showLines(lines.fromLine, lines.toLine)
  },
  { flush: 'post' },
)

const breakMarker = computed(() => editor.breakMarkerOf(props.item))

const canDetect = computed(() => {
  const lyrics = version.value?.lyrics
  return lyrics !== undefined && detectSections(lyrics, breakMarker.value).text !== lyrics
})

function detect() {
  const v = version.value
  if (!v) return
  const detected = editor.detectSections(props.item.id, v.id)
  if (!detected) return
  const { result, undo } = detected
  const parts: string[] = []
  if (result.labelled > 0) parts.push(t('editor.detected.labelled', result.labelled))
  if (result.removedChoruses > 0) {
    parts.push(t('editor.detected.removedChoruses', result.removedChoruses))
  }
  toast.add({
    title: parts.join(' '),
    icon: 'i-lucide-list-ordered',
    duration: 8000,
    actions: [{ label: t('common.undo'), color: 'neutral', variant: 'outline', onClick: undo }],
  })
}

const NEW_SCRIPT = '__new_script__'
const NEW_TRANSLATION = '__new_translation__'
const MANAGE = '__manage__'

const manageOpen = ref(false)

// The dropdown's last items are actions, not versions.
function pick(value: string) {
  if (value === NEW_SCRIPT) editor.addVersion(props.item.id, props.position, 'script')
  else if (value === NEW_TRANSLATION) {
    editor.addVersion(props.item.id, props.position, 'translation')
  } else if (value === MANAGE) manageOpen.value = true
  else versionId.value = value
}

const options = computed<SelectItem[]>(() => [
  ...props.item.song.versions.map((v) => ({ label: v.name, value: v.id })),
  { label: t('common.none'), value: NONE },
  { type: 'separator' },
  { label: t('editor.newScript'), value: NEW_SCRIPT, icon: 'i-lucide-plus' },
  { label: t('editor.newTranslation'), value: NEW_TRANSLATION, icon: 'i-lucide-plus' },
  { label: t('editor.manageVersions'), value: MANAGE, icon: 'i-lucide-settings-2' },
])

// A new version's name follows its lyrics until the user names it.
const suggestion = computed(() =>
  version.value ? editor.nameSuggestion(props.item.id, version.value.id) : null,
)
watch(
  () => (suggestion.value?.kind === 'name' ? suggestion.value.name : null),
  (name) => {
    if (name && version.value) editor.followLyrics(props.item.id, version.value.id)
  },
  { immediate: true },
)
// A script used by several languages, with no song language: ask which.
const askLanguages = computed(() =>
  suggestion.value?.kind === 'ask' ? suggestion.value.languages : [],
)

function pickLanguage(language: string) {
  if (version.value) editor.pickLanguage(props.item.id, version.value.id, language)
}
</script>

<template>
  <section
    class="version-box flex min-h-0 flex-col overflow-hidden rounded-md border border-accented bg-default focus-within:border-primary"
  >
    <header
      class="flex shrink-0 items-center gap-2 border-b border-default bg-elevated/50 px-2 py-1.5"
    >
      <span class="w-8 text-center text-xs font-medium text-muted @max-[764px]:hidden">
        {{ positionLabel }}
      </span>
      <USelect
        :model-value="versionId"
        :items="options"
        size="sm"
        variant="ghost"
        class="min-w-32 font-semibold"
        :ui="{ content: 'min-w-fit' }"
        :aria-label="t('editor.versionShown', { position: positionLabel })"
        @update:model-value="pick($event as string)"
      />
      <EditorSettingsSegmented
        v-if="position === 1 && version"
        v-model="versionType"
        class="ml-auto"
        :items="versionTypes"
        :label="t('versions.type', { name: version.name })"
      />
    </header>

    <div ref="lyricsArea" class="min-h-0 flex-1 overflow-hidden" @focusout="onLeave">
      <LyricsEditor
        ref="lyricsBox"
        :key="editorKey"
        v-model="lyrics"
        :break-marker="breakMarker"
        :warnings="lineWarnings"
        class="h-full"
        :placeholder="
          position === 0 ? t('editor.lyricsPlaceholder') : t('editor.secondLyricsPlaceholder')
        "
        :aria-label="
          version
            ? t('editor.lyricsLabel', { version: version.name })
            : t('editor.emptyLyricsLabel', { position: positionLabel })
        "
        @cursor="(at, focused) => version && link.cursorMoved(version.id, at.line, focused)"
      />
    </div>

    <div
      v-if="askLanguages.length"
      class="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-default bg-primary/5 px-2 py-1.5 text-sm"
    >
      <span class="font-medium">{{ t('editor.whichLanguage') }}</span>
      <UButton
        v-for="language in askLanguages"
        :key="language"
        :label="language"
        size="xs"
        color="primary"
        variant="soft"
        @click="pickLanguage(language)"
      />
      <UButton
        :label="t('editor.otherLanguage')"
        size="xs"
        color="neutral"
        variant="ghost"
        @click="manageOpen = true"
      />
    </div>

    <footer
      class="flex shrink-0 items-center gap-2 border-t border-default bg-elevated/30 px-2 py-1.5"
    >
      <UTooltip :text="canDetect ? t('editor.detectHint') : t('editor.nothingToDetect')">
        <span>
          <UButton
            icon="i-lucide-list-ordered"
            size="xs"
            color="neutral"
            variant="outline"
            :disabled="!canDetect"
            @click="detect"
          >
            {{ t('editor.detectSections') }}
          </UButton>
        </span>
      </UTooltip>
      <!-- Saving lyrics to the song: with the app library (Phase 3). -->
      <UTooltip :text="t('common.comingLater')">
        <span>
          <UButton icon="i-lucide-save" size="xs" color="neutral" variant="outline" disabled>
            {{ t('editor.saveLyrics') }}
          </UButton>
        </span>
      </UTooltip>
    </footer>
    <EditorManageVersions v-model:open="manageOpen" :item="item" />
  </section>
</template>

<style scoped>
/* The box draws the border; the editor fills it and scrolls inside. */
.version-box :deep(.lyrics-editor),
.version-box :deep(.cm-editor) {
  height: 100%;
}
.version-box :deep(.cm-editor) {
  border: 0;
  border-radius: 0;
}
.version-box :deep(.cm-editor.cm-focused) {
  outline: none;
}
</style>
