import {
  clearServiceDetails,
  duplicateServiceSlide,
  layoutServiceSlide,
  movedServiceBox,
  resetServiceSlide,
  resizedServiceBox,
  resolveSettings,
  serviceBoxPlace,
  slideStyleFrom,
  type BoxPlace,
  type ResizeEdges,
  type ServiceSlide,
  type ServiceTextBox,
} from '@wallwriting/core'
import { defineStore } from 'pinia'
import { newId } from '~/lib/id'
import { browserMeasurer, fontsVersion } from '~/lib/measure'
import { useEditorStore } from '~/stores/editor'

/** The first name that isn't used: "Text 1", "Text 2"; or "New slide", "New slide 2". */
function unusedName(stem: string, used: string[], first = 1): string {
  let n = first
  const name = () => (n === 0 ? stem : `${stem} ${n}`)
  while (used.includes(name())) n = n === 0 ? 2 : n + 1
  return name()
}

/**
 * Service slides (docs/features/service-slides.md): the one open in place of
 * the lyrics, its selected text box, and changes to the slides. The slides are
 * kept in the presentation (stores/editor.ts).
 */
export const useServiceStore = defineStore('service', () => {
  const editor = useEditorStore()
  // Not useI18n(): that only works inside a component.
  const { t } = useNuxtApp().$i18n

  const slides = computed(() => editor.serviceSlides)
  const selected = computed(() => slides.value.find((s) => s.id === editor.openSlideId) ?? null)

  /** The text box being changed; null when none is. */
  const boxId = ref<string | null>(null)
  const box = computed(() => selected.value?.design.boxes.find((b) => b.id === boxId.value) ?? null)

  /** Opens a slide in place of the lyrics, with one of its boxes selected or none. */
  function open(id: string, selectBox: string | null = null) {
    editor.openSlideId = id
    boxId.value = selectBox
  }

  const find = (id: string) => slides.value.find((s) => s.id === id)
  const style = computed(() => slideStyleFrom(resolveSettings(editor.context).values))

  /** The slide's size, in points. */
  const frame = computed(() => ({ width: style.value.width, height: style.value.height }))
  /** A slide as it's shown and exported. Redone when fonts load. */
  function layoutOf(slide: ServiceSlide) {
    void fontsVersion.value
    return layoutServiceSlide(slide, style.value, browserMeasurer)
  }

  /** Where a box is on the slide, grown to fit its text. Redone when fonts load. */
  function placeOf(slide: ServiceSlide, b: ServiceTextBox): BoxPlace {
    void fontsVersion.value
    return serviceBoxPlace(slide, b, frame.value, browserMeasurer)
  }
  /** Moves a box to a place from `placeOf`. `b` is the box as it was before dragging. */
  function moveBoxTo(slide: ServiceSlide, b: ServiceTextBox, place: BoxPlace) {
    changeBox(slide, b.id, movedServiceBox(b, place))
  }
  /** Resizes a box by its edges, no smaller than its text. `b` is the box as it was before dragging. */
  function resizeBoxTo(
    slide: ServiceSlide,
    b: ServiceTextBox,
    place: BoxPlace,
    edges: ResizeEdges,
  ) {
    changeBox(slide, b.id, resizedServiceBox(slide, b, place, edges, frame.value, browserMeasurer))
  }

  /** Changes a slide's design for this presentation. */
  function design(slide: ServiceSlide, change: (d: ServiceSlide['design']) => void) {
    change(slide.design)
    slide.changed = true
  }
  /** Makes the background image larger or smaller; 1 just fills the slide. */
  function resizeImage(slide: ServiceSlide, scale: number) {
    // Dragging then moves the image, not a text box.
    boxId.value = null
    design(slide, (d) => {
      if (d.image) d.image.scale = scale
    })
  }
  function changeBox(slide: ServiceSlide, id: string, change: Partial<ServiceTextBox>) {
    design(slide, (d) => {
      const at = d.boxes.findIndex((b) => b.id === id)
      if (at >= 0) d.boxes[at] = { ...d.boxes[at]!, ...change }
    })
  }

  /** What a box says: this week's detail, or its own text. */
  function textOf(slide: ServiceSlide, b: ServiceTextBox): string {
    return b.weekly ? (slide.details[b.id] ?? '') : b.text
  }
  function setText(slide: ServiceSlide, b: ServiceTextBox, text: string) {
    if (b.weekly) slide.details[b.id] = text
    else changeBox(slide, b.id, { text })
  }
  /** The text stays on the slide when a box starts or stops changing each week. */
  function setWeekly(slide: ServiceSlide, b: ServiceTextBox, weekly: boolean) {
    const text = textOf(slide, b)
    const { [b.id]: _, ...details } = slide.details
    slide.details = weekly ? { ...details, [b.id]: text } : details
    changeBox(slide, b.id, { weekly, text: weekly ? '' : text })
  }

  function newBox(boxes: readonly ServiceTextBox[]): ServiceTextBox {
    // Each new box below the last one, starting again at the top after four.
    const y = 0.1 + 0.2 * (boxes.length % 4)
    return {
      id: newId(),
      name: unusedName(
        t('slides.boxStem'),
        boxes.map((b) => b.name),
      ),
      x: 0.1,
      y,
      width: 0.8,
      height: 0.18,
      weekly: false,
      text: t('slides.newText'),
      prefix: '',
      size: 40,
      colour: 'FFFFFF',
      bold: false,
      italic: false,
      align: 'center',
      anchor: 'middle',
    }
  }
  function addBox(slide: ServiceSlide) {
    const added = newBox(slide.design.boxes)
    design(slide, (d) => d.boxes.push(added))
    boxId.value = added.id
  }
  /** Removes a box; returns a function that puts it back. */
  function removeBox(slide: ServiceSlide, id: string): () => void {
    const at = slide.design.boxes.findIndex((b) => b.id === id)
    const removed = slide.design.boxes[at]
    if (!removed) return () => {}
    const { changed } = slide
    design(slide, (d) => d.boxes.splice(at, 1))
    if (boxId.value === id) boxId.value = null
    // Its detail stays under its id, for Undo; without the box it's never shown.
    return () => {
      const now = find(slide.id)
      if (!now) return
      now.design.boxes.splice(Math.min(at, now.design.boxes.length), 0, removed)
      now.changed = changed
    }
  }

  /** Adds a slide with one text box, at the end, and opens it. */
  function addSlide() {
    const names = slides.value.map((s) => s.design.name)
    const id = newId()
    const added = newBox([])
    editor.changeServiceSlides((all) => [
      ...all,
      {
        id,
        presetSlideId: null,
        duplicate: false,
        changed: false,
        design: {
          id,
          name: unusedName(t('slides.newSlide'), names, 0),
          image: null,
          boxes: [added],
        },
        details: {},
        position: null,
      },
    ])
    editor.insertAfter(id, null)
    open(id, added.id)
  }
  function duplicate(id: string) {
    const copy = newId()
    editor.changeServiceSlides((all) => duplicateServiceSlide(all, id, copy))
    // A copy of a hidden slide goes last.
    editor.insertAfter(copy, id)
    open(copy)
  }
  /** Removes a slide; returns a function that puts it back. */
  function remove(id: string): () => void {
    const at = slides.value.findIndex((s) => s.id === id)
    if (at < 0) return () => {}
    const removed = JSON.parse(JSON.stringify(slides.value[at])) as ServiceSlide
    const wasOpen = editor.openSlideId === id
    const presentationId = editor.presentation.id
    editor.changeServiceSlides((all) => all.filter((s) => s.id !== id))
    if (wasOpen) editor.openSlideId = null
    return () => {
      if (editor.presentation.id !== presentationId) return
      editor.changeServiceSlides((all) => [...all.slice(0, at), removed, ...all.slice(at)])
      if (wasOpen) open(id)
    }
  }

  /** Whether the preset has this slide's design to go back to. */
  function canReset(slide: ServiceSlide) {
    return slide.changed && !!presetDesign(slide)
  }
  function presetDesign(slide: ServiceSlide) {
    return editor.preset?.serviceSlides?.find((d) => d.id === slide.presetSlideId)
  }
  /** Goes back to the preset's design; returns a function that undoes it. */
  function reset(id: string): () => void {
    const preset = find(id) && presetDesign(find(id)!)
    if (!preset) return () => {}
    const before = JSON.parse(JSON.stringify(find(id)!)) as ServiceSlide
    const replace = (change: (s: ServiceSlide) => ServiceSlide) =>
      editor.changeServiceSlides((all) => all.map((s) => (s.id === id ? change(s) : s)))
    replace((s) => resetServiceSlide(s, preset))
    return () => replace((s) => ({ ...s, design: before.design, changed: true }))
  }

  /** Empties what changes each week; Undo fills in the boxes still empty. */
  function clearDetails(): () => void {
    const before = new Map(slides.value.map((s) => [s.id, { ...s.details }]))
    editor.changeServiceSlides(clearServiceDetails)
    return () =>
      editor.changeServiceSlides((all) =>
        all.map((s) => {
          const typed = Object.entries(s.details).filter(([, text]) => text.trim())
          return { ...s, details: { ...before.get(s.id), ...Object.fromEntries(typed) } }
        }),
      )
  }
  const hasDetails = computed(() =>
    slides.value.some((s) => s.design.boxes.some((b) => b.weekly && s.details[b.id]?.trim())),
  )

  return {
    slides,
    selected,
    boxId,
    box,
    open,
    frame,
    layoutOf,
    placeOf,
    moveBoxTo,
    resizeBoxTo,
    design,
    changeBox,
    resizeImage,
    textOf,
    setText,
    setWeekly,
    addBox,
    removeBox,
    addSlide,
    duplicate,
    remove,
    canReset,
    reset,
    clearDetails,
    hasDetails,
  }
})
