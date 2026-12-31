import {
  arrangeServiceSlides,
  breakRulesOf,
  canSet,
  clearForNextService,
  detectSections as detect,
  isVersionNameTaken,
  nameForType,
  placeToShow,
  presentationOrder,
  serviceSlidesDiffer,
  serviceSlidesFrom,
  serviceSlidesToPreset,
  suggestVersionName,
  uniqueVersionName,
  versionNameFor,
  type DetectResult,
  type PartialSettings,
  type Presentation,
  type PresentationSettings,
  type ServiceSlide,
  type SettingKey,
  type Settings,
  type SettingsContext,
  type SongItem,
  type SongVersion,
  type VersionNameSuggestion,
  type VersionType,
} from '@wallwriting/core'
import { newId } from '~/lib/id'
import { browserMeasurer, fontsVersion } from '~/lib/measure'
import { previewSong } from '~/lib/preview/slides'
import { storage } from '~/lib/storage'
import { usePresetsStore } from '~/stores/presets'
import { defineStore } from 'pinia'

/** Copies an item with new ids, so the copy keeps its own versions and edits. */
function copyItem(item: SongItem): SongItem {
  const copy = structuredClone(toRaw(item))
  const ids = new Map<string, string>()
  copy.id = newId()
  copy.song.id = newId()
  for (const v of copy.song.versions) {
    const id = newId()
    ids.set(v.id, id)
    v.id = id
  }
  copy.shownVersions = copy.shownVersions.map((id) => (id ? (ids.get(id) ?? null) : null)) as [
    string | null,
    string | null,
  ]
  return copy
}

function emptyItem(): SongItem {
  return {
    kind: 'song',
    id: newId(),
    song: { id: newId(), titles: [], details: { songbooks: [] }, settings: {}, versions: [] },
    title: '',
    shownVersions: [null, null],
    stanzas: '',
  }
}

/** A blank presentation: one empty song, ready to type in. */
export function blankPresentation(settings?: PresentationSettings): Presentation {
  return {
    id: newId(),
    name: '',
    items: [emptyItem()],
    settings: settings ? structuredClone(toRaw(settings)) : { presetId: null, changes: {} },
  }
}

/**
 * The presentation being edited. Which one is open, and keeping it on the
 * device, is the recent store's job (stores/recent.ts).
 */
export const useEditorStore = defineStore('editor', () => {
  const presentation = ref(blankPresentation())
  const selectedId = ref<string | null>(presentation.value.items[0]?.id ?? null)

  const items = computed(() => presentation.value.items)
  const selected = computed(() => items.value.find((i) => i.id === selectedId.value) ?? null)

  // Settings (docs/features/settings.md): the preset chosen, then this
  // presentation's changes for all songs, then each song's own.
  presentation.value.settings ??= { presetId: null, changes: {} }
  const presentationSettings = computed(
    () => (presentation.value.settings ??= { presetId: null, changes: {} }),
  )
  const presets = usePresetsStore()
  /** The chosen preset; null for the app defaults. */
  const preset = computed(() => presets.byId(presentationSettings.value.presetId) ?? null)
  const presetSettings = computed<PartialSettings>(() => preset.value?.settings ?? {})
  /** Whether Update "…" would change the preset: settings, or service slides. */
  const hasChanges = computed(
    () =>
      Object.keys(presentationSettings.value.changes).length > 0 ||
      serviceSlidesDiffer(serviceSlides.value, preset.value?.serviceSlides ?? []),
  )

  // Service slides (docs/features/service-slides.md): this presentation's own
  // copy of the preset's. Changing one is in stores/service.ts.
  const serviceSlides = computed(() => presentation.value.serviceSlides ?? [])
  /** The service slide open in place of the lyrics; null while a song is. */
  const openSlideId = ref<string | null>(null)

  /** Replaces the slides. The function gets a plain copy, not Vue's proxies. */
  function changeServiceSlides(change: (slides: ServiceSlide[]) => ServiceSlide[]) {
    presentation.value.serviceSlides = change(copyOfSlides())
  }
  function copyOfSlides(): ServiceSlide[] {
    return JSON.parse(JSON.stringify(serviceSlides.value)) as ServiceSlide[]
  }
  /** Puts slides back where they were, for Undo; anything typed since stays. */
  function positionsNow(): () => void {
    const before = new Map(copyOfSlides().map((s) => [s.id, s]))
    return () =>
      changeServiceSlides((all) =>
        all.map((s) => {
          const was = before.get(s.id)
          return was ? { ...s, position: was.position, hidden: !!was.hidden } : s
        }),
      )
  }

  const arranged = computed(() => presentationOrder(presentation.value))
  /** The songs and placed slides in the order they're shown. */
  const order = computed(() => arranged.value.ordered)
  /** The slides in this service that the user hasn't placed among the songs. */
  const unplaced = computed(() => arranged.value.unplaced)
  const orderIds = () => order.value.map((e) => (e.kind === 'song' ? e.item.id : e.slide.id))
  const unplacedIds = () => unplaced.value.map((s) => s.id)

  /**
   * Puts songs and slides in the order given, by id: each stays exactly where
   * the list shows it. Slides that are neither there nor in `loose` (the ones
   * not placed) are hidden.
   */
  function arrange(
    ids: string[],
    songs: readonly SongItem[] = items.value,
    loose: string[] = unplacedIds(),
  ) {
    const placed = new Set(ids)
    presentation.value.items = ids.flatMap((id) => songs.find((i) => i.id === id) ?? [])
    changeServiceSlides((all) =>
      arrangeServiceSlides(
        all,
        ids,
        loose.filter((id) => !placed.has(id)),
      ),
    )
  }
  /** Adds a song (already in the presentation, or in `songs`) after another entry; at the end if that isn't in the order. */
  function insertAfter(id: string, previous: string | null, songs?: readonly SongItem[]) {
    const ids = orderIds().filter((other) => other !== id)
    const at = previous === null ? -1 : ids.indexOf(previous)
    ids.splice(at < 0 ? ids.length : at + 1, 0, id)
    arrange(ids, songs)
  }
  /** The list as the Songs panel has it: the order, a line (null), then the slides not placed. */
  function moved(id: string, by: -1 | 1): (string | null)[] | null {
    const all = [...orderIds(), null, ...unplacedIds()]
    const at = all.indexOf(id)
    const to = at + by
    if (at < 0 || to < 0 || to >= all.length) return null
    // Songs are always in the order.
    if (all[to] === null && items.value.some((i) => i.id === id)) return null
    all.splice(at, 1)
    all.splice(to, 0, id)
    return all
  }
  const canMove = (id: string, by: -1 | 1) => moved(id, by) !== null
  /** Moves a song or slide one place up (-1) or down (1). Crossing the line places a slide, or takes it out. */
  function moveEntry(id: string, by: -1 | 1) {
    const all = moved(id, by)
    if (all) arrangeAll(all)
  }
  /** Arranges the whole list, with the line in it. */
  function arrangeAll(all: (string | null)[]) {
    const line = all.indexOf(null)
    const isId = (id: string | null) => id !== null
    arrange(all.slice(0, line).filter(isId), items.value, all.slice(line).filter(isId))
  }
  /** Shows a hidden slide again, where it was; not placed, if it wasn't or its song is gone. */
  function showSlide(id: string) {
    const slide = serviceSlides.value.find((s) => s.id === id)
    if (!slide) return
    const ids = orderIds()
    const at = placeToShow(slide, ids, new Set(items.value.map((i) => i.id)))
    if (at === null) return arrange(ids, items.value, [...unplacedIds(), id])
    ids.splice(at, 0, id)
    arrange(ids)
  }
  /** Hides a slide; returns a function that puts it back. */
  function hideSlide(id: string): () => void {
    const undo = positionsNow()
    const others = (ids: string[]) => ids.filter((other) => other !== id)
    arrange(others(orderIds()), items.value, others(unplacedIds()))
    return undo
  }

  /**
   * Chooses a preset (null for the app defaults), with its service slides. This
   * presentation's changes, details and positions are dropped; returns a function that puts back what was there (for Undo).
   */
  function choosePreset(id: string | null): () => void {
    const before = structuredClone(toRaw(presentationSettings.value))
    const slidesBefore = copyOfSlides()
    presentation.value.settings = { presetId: id, changes: {} }
    presentation.value.serviceSlides = slidesOfPreset(id)
    openSlideId.value = null
    return () => {
      presentation.value.settings = before
      presentation.value.serviceSlides = slidesBefore
      openSlideId.value = null
    }
  }

  /** A preset's service slides, ready to fill in. */
  function slidesOfPreset(id: string | null): ServiceSlide[] {
    const designs = presets.byId(id)?.serviceSlides ?? []
    return serviceSlidesFrom(JSON.parse(JSON.stringify(designs)) as typeof designs, newId)
  }

  /** Saves the preset and this presentation's changes as a new preset, and chooses it. */
  async function saveAsNewPreset(name: string) {
    // Designs are copied under new ids, as this preset is separate from the old one.
    const saved = serviceSlidesToPreset(
      copyOfSlides().map((s) => ({ ...s, presetSlideId: null })),
      [],
      newId,
    )
    const created = await presets.create(
      name,
      { ...presetSettings.value, ...presentationSettings.value.changes },
      { serviceSlides: saved.designs },
    )
    presentation.value.settings = { presetId: created.id, changes: {} }
    presentation.value.serviceSlides = saved.slides
  }

  /** Moves this presentation's changes into the chosen preset. */
  async function updatePreset() {
    const chosen = preset.value
    if (!chosen) return
    const saved = serviceSlidesToPreset(copyOfSlides(), chosen.serviceSlides ?? [], newId)
    await presets.update(chosen.id, {
      settings: { ...chosen.settings, ...presentationSettings.value.changes },
      serviceSlides: saved.designs,
    })
    presentationSettings.value.changes = {}
    presentation.value.serviceSlides = saved.slides
  }

  /**
   * Deletes a preset. If it's the chosen one, its settings become this
   * presentation's changes, and its service slides this presentation's own, so
   * the slides stay as they were.
   */
  async function deletePreset(id: string): Promise<() => Promise<void>> {
    const before = structuredClone(toRaw(presentationSettings.value))
    const slidesBefore = copyOfSlides()
    if (before.presetId === id) {
      changeServiceSlides((all) => all.map((s) => ({ ...s, presetSlideId: null })))
      presentation.value.settings = {
        presetId: null,
        changes: { ...presetSettings.value, ...before.changes },
      }
    }
    const undo = await presets.remove(id)
    return async () => {
      await undo()
      presentation.value.settings = before
      if (before.presetId === id) presentation.value.serviceSlides = slidesBefore
    }
  }

  // Last used settings (docs/tech/settings-model.md, decision 7): given to new
  // presentations, and kept as they change once the app has started.
  const restored = ref(false)
  async function lastUsedSettings(): Promise<PresentationSettings> {
    await presets.load()
    const last = await storage.lastUsedSettings()
    return {
      presetId: last && presets.byId(last.presetId) ? last.presetId : null,
      changes: last?.changes ?? {},
    }
  }

  /** A blank presentation with the last used settings, and the preset's service slides. */
  async function blankWithLastUsed(): Promise<Presentation> {
    const p = blankPresentation(await lastUsedSettings())
    p.serviceSlides = slidesOfPreset(p.settings?.presetId ?? null)
    return p
  }

  /** Opens another presentation in the editor, with its selected song. */
  function replacePresentation(
    p: Presentation,
    selected: string | null,
    autoNamedIds: string[] = [],
  ) {
    p.settings ??= { presetId: null, changes: {} }
    // A preset deleted since: back to the app defaults, keeping its own changes.
    if (!presets.byId(p.settings.presetId)) p.settings.presetId = null
    if (!p.settings.presetId) p.serviceSlides?.forEach((s) => (s.presetSlideId = null))
    presentation.value = p
    openSlideId.value = null
    selectedId.value = p.items.some((i) => i.id === selected) ? selected : (p.items[0]?.id ?? null)
    autoNamed.value = new Set(autoNamedIds)
  }

  /**
   * Removes every song and keeps the name, settings and service slides' details;
   * returns a function that puts them back.
   */
  function clearSongs(): () => void {
    const before = presentation.value.items
    const wasSelected = selectedId.value
    const item = emptyItem()
    const undoPositions = positionsNow()
    // Slides at the start stay there. The others lose their places with the
    // songs, and keep their order.
    const ids = orderIds()
    const firstSong = order.value.findIndex((e) => e.kind === 'song')
    const start = firstSong < 0 ? ids : ids.slice(0, firstSong)
    const rest = ids.slice(start.length).filter((id) => !before.some((i) => i.id === id))
    arrange([...start, item.id], [item], [...rest, ...unplacedIds()])
    selectedId.value = item.id
    return () => {
      presentation.value.items = before
      selectedId.value = wasSelected
      undoPositions()
    }
  }

  /** Ready for the next service: also clears the slides' details, positions and duplicates. */
  function clearSongsAndDetails(): () => void {
    const slidesBefore = copyOfSlides()
    const undoSongs = clearSongs()
    changeServiceSlides((all) => clearForNextService(all))
    openSlideId.value = null
    return () => {
      undoSongs()
      presentation.value.serviceSlides = slidesBefore
    }
  }

  /** Asks the top bar to put the cursor in the presentation's name. */
  const renameRequests = ref(0)
  function requestRename() {
    renameRequests.value++
  }
  watch(
    () => presentation.value.settings,
    (settings) => {
      if (restored.value && settings) {
        void storage.saveLastUsedSettings({
          presetId: settings.presetId,
          changes: settings.changes,
        })
      }
    },
    { deep: true },
  )
  const context = computed<SettingsContext>(() => ({
    preset: presetSettings.value,
    presentation: presentationSettings.value.changes,
  }))

  /** A song's break marker, with the app's default when the song doesn't set one. */
  function breakMarkerOf(item: SongItem) {
    return breakRulesOf(item.song.settings).breakMarker
  }

  /** Changes a setting for all songs in this presentation. */
  function setPresentationSetting<K extends SettingKey>(key: K, value: Settings[K]) {
    if (canSet(key, 'presentation')) presentationSettings.value.changes[key] = value
  }

  /** Drops this presentation's change, back to the preset. */
  function resetPresentationSetting(key: SettingKey) {
    const changes = { ...presentationSettings.value.changes }
    Reflect.deleteProperty(changes, key)
    presentationSettings.value.changes = changes
  }

  /** Changes a setting for the selected song only, in this presentation ("Style for this song"). */
  function setSongStyle<K extends SettingKey>(key: K, value: Settings[K]) {
    const item = selected.value
    if (!item || !canSet(key, 'thisSong')) return
    item.settings = { ...item.settings, [key]: value }
  }

  /** Drops the selected song's change, back to the presentation's value. */
  function resetSongStyle(key: SettingKey) {
    const item = selected.value
    if (!item?.settings) return
    const settings = { ...item.settings }
    Reflect.deleteProperty(settings, key)
    item.settings = settings
  }

  /** The selected song's slides, laid out and checked for fit. Redone when fonts load. */
  const preview = computed(() => {
    void fontsVersion.value
    return previewSong(selected.value, context.value, browserMeasurer)
  })

  /** Opens a song, in place of a service slide if one was open. */
  function select(id: string) {
    selectedId.value = id
    openSlideId.value = null
  }

  /**
   * Adds an empty song after the song or slide that's open, and selects it.
   * Slides at the end stay there: with one of them open, or one that isn't
   * placed, it goes after the last song.
   */
  function addSong(): SongItem {
    const item = emptyItem()
    const last = items.value.at(-1)?.id ?? null
    const slide = serviceSlides.value.find((s) => s.id === openSlideId.value)
    const placed = slide && order.value.some((e) => e.kind === 'service' && e.slide.id === slide.id)
    const open = !slide
      ? selectedId.value
      : placed && slide.position?.after !== last
        ? slide.id
        : last
    insertAfter(item.id, open, [...items.value, item])
    select(item.id)
    return item
  }

  function duplicateSong(id: string) {
    const original = findItem(id)
    if (!original) return
    const copy = copyItem(original)
    insertAfter(copy.id, id, [...items.value, copy])
    select(copy.id)
  }

  /** Removes a song at once; returns a function that puts it back (for the Undo notice). */
  function removeSong(id: string): () => void {
    const at = items.value.findIndex((i) => i.id === id)
    if (at < 0) return () => {}
    const undoPositions = positionsNow()
    const removed = items.value[at]!
    arrange(orderIds().filter((other) => other !== id))
    const wasSelected = selectedId.value === id
    if (wasSelected) selectedId.value = (items.value[at] ?? items.value[at - 1])?.id ?? null
    return () => {
      items.value.splice(Math.min(at, items.value.length), 0, removed)
      if (wasSelected) selectedId.value = id
      undoPositions()
    }
  }

  function findItem(itemId: string) {
    return items.value.find((i) => i.id === itemId)
  }

  function findVersion(itemId: string, versionId: string) {
    const item = findItem(itemId)
    const version = item?.song.versions.find((v) => v.id === versionId)
    return item && version ? { item, version } : null
  }

  /**
   * Picks the version shown first (0) or second (1); null shows nothing there.
   * Picking the version the other box shows swaps the two boxes.
   */
  function showVersion(itemId: string, position: 0 | 1, versionId: string | null) {
    const item = findItem(itemId)
    if (!item) return
    const other = position === 0 ? 1 : 0
    if (versionId !== null && item.shownVersions[other] === versionId) {
      item.shownVersions[other] = item.shownVersions[position]
    }
    item.shownVersions[position] = versionId
  }

  // Versions whose name still follows their lyrics: new versions, until the
  // user names them (docs/features/song-editor.md#adding-and-managing-versions).
  const autoNamed = ref(new Set<string>())

  function otherNames(item: SongItem, versionId: string) {
    return item.song.versions.filter((v) => v.id !== versionId).map((v) => v.name)
  }

  /** Adds an empty version and shows it in the given box. */
  function addVersion(itemId: string, position: 0 | 1, type: VersionType): SongVersion | null {
    const item = findItem(itemId)
    if (!item) return null
    const names = item.song.versions.map((v) => v.name)
    const version: SongVersion = {
      id: newId(),
      name: uniqueVersionName('New version', names),
      type,
      lyrics: '',
    }
    item.song.versions.push(version)
    autoNamed.value.add(version.id)
    showVersion(itemId, position, version.id)
    return version
  }

  /** For a version still named by the app: the name its lyrics suggest, or null otherwise. */
  function nameSuggestion(itemId: string, versionId: string): VersionNameSuggestion | null {
    const found = findVersion(itemId, versionId)
    if (!found || !autoNamed.value.has(versionId)) return null
    const { item, version } = found
    return suggestVersionName(version.lyrics, {
      type: version.type,
      breakMarker: breakMarkerOf(item),
      songLanguage: item.song.details.language,
      takenNames: otherNames(item, versionId),
    })
  }

  /** Renames a version still named by the app to what its lyrics suggest. */
  function followLyrics(itemId: string, versionId: string) {
    const suggestion = nameSuggestion(itemId, versionId)
    const found = findVersion(itemId, versionId)
    if (found && suggestion?.kind === 'name') found.version.name = suggestion.name
  }

  /**
   * Names a version after a language the user picked (for scripts used by
   * several languages), and sets the song's language if it isn't set.
   */
  function pickLanguage(itemId: string, versionId: string, language: string) {
    const found = findVersion(itemId, versionId)
    if (!found) return
    const { item, version } = found
    version.name = uniqueVersionName(
      versionNameFor(language, version.type),
      otherNames(item, versionId),
    )
    if (!item.song.details.language?.trim()) item.song.details.language = language
    autoNamed.value.delete(versionId)
  }

  /** Why a name can't be used, or null if it can. */
  function versionNameProblem(
    itemId: string,
    versionId: string,
    name: string,
  ): 'empty' | 'taken' | null {
    const item = findItem(itemId)
    if (!item) return null
    if (!name.trim()) return 'empty'
    return isVersionNameTaken(name, otherNames(item, versionId)) ? 'taken' : null
  }

  /** Renames a version; returns false, changing nothing, if the name can't be used. */
  function renameVersion(itemId: string, versionId: string, name: string): boolean {
    const found = findVersion(itemId, versionId)
    if (!found || versionNameProblem(itemId, versionId, name)) return false
    found.version.name = name.trim()
    autoNamed.value.delete(versionId)
    return true
  }

  /** Changes script / translation; a name that's a language gains or drops "(meaning)". */
  function setVersionType(itemId: string, versionId: string, type: VersionType) {
    const found = findVersion(itemId, versionId)
    if (!found || found.version.type === type) return
    const { item, version } = found
    version.type = type
    if (autoNamed.value.has(versionId)) return followLyrics(itemId, versionId)
    const renamed = nameForType(version.name, type)
    if (renamed) version.name = uniqueVersionName(renamed, otherNames(item, versionId))
  }

  /** Removes a version; returns a function that puts it back (for the Undo notice). */
  function removeVersion(itemId: string, versionId: string): () => void {
    const item = findItem(itemId)
    const at = item?.song.versions.findIndex((v) => v.id === versionId) ?? -1
    if (!item || at < 0) return () => {}
    const [removed] = item.song.versions.splice(at, 1)
    const shown = [...item.shownVersions] as typeof item.shownVersions
    item.shownVersions = shown.map((id) => (id === versionId ? null : id)) as typeof shown
    const wasAuto = autoNamed.value.delete(versionId)
    return () => {
      item.song.versions.splice(Math.min(at, item.song.versions.length), 0, removed!)
      item.shownVersions = shown
      if (wasAuto) autoNamed.value.add(versionId)
    }
  }

  /**
   * Detect sections in one version's lyrics. Removing repeated choruses also
   * switches chorus repeat on for the song (docs/features/song-editor.md#detect-sections).
   * Returns what changed and a function that undoes both (for the Undo notice).
   */
  function detectSections(
    itemId: string,
    versionId: string,
  ): { result: DetectResult; undo: () => void } | null {
    const found = findVersion(itemId, versionId)
    if (!found) return null
    const { item, version } = found
    const before = { lyrics: version.lyrics, repeatChorus: item.song.settings.repeatChorus }
    const result = detect(version.lyrics, breakMarkerOf(item))
    version.lyrics = result.text
    if (result.removedChoruses > 0) item.song.settings.repeatChorus = true
    return {
      result,
      undo() {
        version.lyrics = before.lyrics
        item.song.settings.repeatChorus = before.repeatChorus
      },
    }
  }

  return {
    presentation,
    items,
    selectedId,
    selected,
    presentationSettings,
    preset,
    presetSettings,
    hasChanges,
    choosePreset,
    saveAsNewPreset,
    updatePreset,
    deletePreset,
    restored,
    lastUsedSettings,
    replacePresentation,
    clearSongs,
    clearSongsAndDetails,
    serviceSlides,
    openSlideId,
    changeServiceSlides,
    slidesOfPreset,
    order,
    unplaced,
    arrangeAll,
    canMove,
    showSlide,
    hideSlide,
    blankWithLastUsed,
    renameRequests,
    requestRename,
    autoNamed,
    context,
    breakMarkerOf,
    setPresentationSetting,
    resetPresentationSetting,
    setSongStyle,
    resetSongStyle,
    preview,
    select,
    addSong,
    duplicateSong,
    moveEntry,
    removeSong,
    showVersion,
    addVersion,
    nameSuggestion,
    followLyrics,
    pickLanguage,
    versionNameProblem,
    renameVersion,
    setVersionType,
    removeVersion,
    detectSections,
  }
})
