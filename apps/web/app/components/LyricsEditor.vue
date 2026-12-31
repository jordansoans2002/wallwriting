<script setup lang="ts">
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView, keymap, placeholder as placeholderExt } from '@codemirror/view'
import {
  highlightLines,
  lineHighlight,
  lyricsDecorations,
  lyricsTheme,
  type LineWarning,
} from '~/lib/lyrics-editor/decorations'

export interface CursorPosition {
  /** 1-based line number. */
  line: number
  /** 0-based offset within the line, in UTF-16 code units. */
  column: number
  /** 0-based offset in the whole text. */
  offset: number
}

const props = withDefaults(
  defineProps<{
    /** The song's break marker; null when switched off. */
    breakMarker?: string | null
    warnings?: readonly LineWarning[]
    placeholder?: string
    ariaLabel?: string
  }>(),
  { breakMarker: undefined, warnings: () => [], placeholder: '', ariaLabel: undefined },
)

const model = defineModel<string>({ required: true })

const emit = defineEmits<{
  /** `focused` is false when the text changed from outside while the cursor was elsewhere. */
  cursor: [position: CursorPosition, focused: boolean]
}>()

const host = useTemplateRef<HTMLDivElement>('host')
let view: EditorView | undefined

function cursorOf(state: EditorState): CursorPosition {
  const offset = state.selection.main.head
  const line = state.doc.lineAt(offset)
  return { line: line.number, column: offset - line.from, offset }
}

onMounted(() => {
  view = new EditorView({
    parent: host.value!,
    state: EditorState.create({
      doc: model.value,
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.lineWrapping,
        // A function, so the label follows the version's name.
        EditorView.contentAttributes.of(() => ({
          'aria-label': props.ariaLabel ?? '',
          'aria-multiline': 'true',
        })),
        placeholderExt(props.placeholder),
        lyricsDecorations({
          breakMarker: () => props.breakMarker,
          warnings: () => props.warnings,
        }),
        lineHighlight,
        lyricsTheme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) model.value = update.state.doc.toString()
          const entered = update.focusChanged && update.view.hasFocus
          if (update.docChanged || update.selectionSet || entered) {
            emit('cursor', cursorOf(update.state), update.view.hasFocus)
          }
        }),
      ],
    }),
  })
})

// Text changed from outside (e.g. loading another song): replace the contents.
watch(model, (value) => {
  if (view && value !== view.state.doc.toString()) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
  }
})

// Warnings, the break marker or the label changed without the text changing: redraw.
watch(
  () => [props.warnings, props.breakMarker, props.ariaLabel],
  () => view?.dispatch({}),
)

// How long the lines of a clicked slide stay highlighted.
const HIGHLIGHT_MS = 1500
let highlightTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => {
  clearTimeout(highlightTimer)
  view?.destroy()
  view = undefined
})

defineExpose({
  focus: () => view?.focus(),
  /** Scrolls to some lines and briefly highlights them, leaving the cursor where it is. */
  showLines(from: number, to: number) {
    if (!view) return
    const { doc } = view.state
    const line = (n: number) => doc.line(Math.min(Math.max(n, 1), doc.lines))
    view.dispatch({
      effects: [
        highlightLines.of({ from, to }),
        EditorView.scrollIntoView(EditorSelection.range(line(from).from, line(to).to), {
          y: 'center',
        }),
      ],
    })
    clearTimeout(highlightTimer)
    highlightTimer = setTimeout(
      () => view?.dispatch({ effects: highlightLines.of(null) }),
      HIGHLIGHT_MS,
    )
  },
  /** Moves the cursor to a line and scrolls it into view. */
  goToLine(lineNumber: number) {
    if (!view) return
    const line = view.state.doc.line(Math.min(Math.max(lineNumber, 1), view.state.doc.lines))
    view.dispatch({
      selection: EditorSelection.cursor(line.from),
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    })
    view.focus()
  },
})
</script>

<template>
  <div ref="host" class="lyrics-editor" />
</template>
