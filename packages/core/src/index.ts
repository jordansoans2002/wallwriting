export { FORMAT_VERSION, formatVersion } from './version'
export type {
  Song,
  SongbookEntry,
  SongDetails,
  SongSettings,
  VersionTextSettings,
  SongVersion,
  VersionType,
} from './model/song'
export type {
  Presentation,
  PresentationItem,
  PresentationSettings,
  SongItem,
} from './model/presentation'
export {
  arrangeServiceSlides,
  clearForNextService,
  clearServiceDetails,
  duplicateServiceSlide,
  hasServiceWork,
  isSlideHidden,
  placeToShow,
  presentationOrder,
  readServiceSlideDesign,
  remapServicePositions,
  resetServiceSlide,
  serviceBoxText,
  serviceSlidesDiffer,
  serviceSlidesFrom,
  serviceSlidesToPreset,
  slidesAfter,
  unfilledBoxes,
  type OrderedItem,
  type ServiceImage,
  type ServicePosition,
  type ServiceSlide,
  type ServiceSlideDesign,
  type ServiceTextBox,
} from './model/service-slide'
export {
  CONTINUE_WITHIN_MS,
  RECENT_KEPT,
  continueCandidate,
  copiesToDrop,
  isBlankPresentation,
  presentationTitles,
  readRecoveryCopy,
  type RecoveryCopy,
} from './model/recovery'
export {
  appDefaults,
  canSet,
  LEVELS,
  readSettings,
  SETTING_KEYS,
  SETTINGS,
  type Level,
  type PartialSettings,
  type ReadSettings,
  type SettingKey,
  type Settings,
} from './settings/definition'
export {
  presetFromFile,
  presetToFile,
  type Preset,
  type PresetFileImage,
  type PresetFileResult,
} from './settings/preset'
export {
  levelBelow,
  resolveSettings,
  settingsForItem,
  songLayer,
  type Layers,
  type Resolved,
  type SettingsContext,
} from './settings/resolve'
export {
  DEFAULT_BREAK_MARKER,
  classifyLine,
  findChords,
  removeChords,
  type ChordMatch,
  type LineInfo,
} from './lyrics/lines'
export { detectSections, type DetectResult } from './lyrics/detect'
export { slidesAtLine, type SlidesAtLine } from './lyrics/cursor'
export {
  breakRulesFrom,
  breakRulesOf,
  DEFAULT_BREAK_RULES,
  splitLyrics,
  type BreakRules,
  type LyricsSection,
  type LyricsSlide,
} from './lyrics/slides'
export {
  parseStanzas,
  songSlides,
  songSlidesOf,
  type SongSlide,
  type SongSlides,
  type SongSlidesInput,
  type SongSlideWarning,
  type SongWarning,
  type StanzaSelection,
} from './lyrics/sequence'
export {
  detectScript,
  isVersionNameTaken,
  languagesOf,
  nameForType,
  suggestVersionName,
  uniqueVersionName,
  versionNameFor,
  type Script,
  type VersionNameOptions,
  type VersionNameSuggestion,
} from './lyrics/version-name'
export {
  fontSizeFor,
  layoutSlide,
  layoutTitleSlide,
  textBackgroundOf,
  type Align,
  type Anchor,
  type BoxRole,
  type TitleDetails,
  type LayoutWarning,
  type PositionStyle,
  type SlideBox,
  type SlideImage,
  type SlideLayout,
  type SlideShape,
  type SlideStyle,
  type Stacking,
  type TextBackground,
  type TitleStyle,
  type VersionLayout,
  type VersionStyle,
} from './slides/layout'
export {
  DEFAULT_LINE_SPACING,
  DEFAULT_SLIDE_STYLE,
  DEFAULT_TITLE_STYLE,
  PT_PER_CM,
  fontForText,
  footerHeight,
  slideStyleFrom,
  textDefaults,
  titleStyleFrom,
  versionStyleOf,
} from './slides/style'
export {
  checkFit,
  WRAP_SAFETY,
  type FitResult,
  type FitWarning,
  type LineFit,
  type MeasureFont,
  type TextMeasurer,
} from './slides/fit'
export {
  moveBox,
  resizeBox,
  type BoxPlace,
  type Guides,
  type ResizeEdges,
  type SnapDistance,
} from './slides/arrange'
export {
  imageScales,
  layoutServiceBox,
  layoutServiceSlide,
  movedServiceBox,
  placeImage,
  resizedServiceBox,
  serviceBoxPlace,
} from './slides/service'
export {
  layoutSong,
  slideWarnings,
  type LaidOutSlide,
  type LaidOutSong,
  type SlideWarning,
  type SongLayoutOptions,
} from './slides/song'
export {
  BUNDLED_FONTS,
  bundledFont,
  fontFilePath,
  fontsForScript,
  type BundledFont,
} from './fonts/catalogue'
export {
  layoutPresentation,
  layoutServiceSlides,
  type LaidOutPresentation,
  type LeftOutReason,
  type PresentationGroup,
  type PresentationLayoutOptions,
  type PresentationSlide,
  type PresentationSong,
} from './slides/presentation'
export {
  LIVE_START,
  firstSlideOf,
  livePlace,
  needsUpdate,
  placeOf,
  sectionSlide,
  showAside,
  showSlide,
  slideOnScreen,
  stepItem,
  stepSlide,
  updateShown,
  visibleLayout,
  type LivePlace,
  type LiveState,
  type ShownSlide,
} from './live/live'
export {
  FADE_MS,
  fontsUsed,
  imagesUsed,
  presentationPptx,
  type FontFile,
  type FontsUsed,
  type PresentationPptxOptions,
} from './pptx/presentation'
export {
  writePptx,
  type Colour,
  type FontEmbedding,
  type FontStyle,
  type PptxDocument,
  type PptxFont,
  type PptxImage,
  type PptxSection,
  type PptxShape,
  type PptxSlide,
  type PptxTextBox,
} from './pptx/writer'
export { canEmbed, readFontInfo, renameFont, toEot, type FontInfo } from './pptx/font'
export {
  buildFontTestFiles,
  FONT_TEST_FAMILY,
  FONT_TEST_LINES,
  type FontTestFile,
} from './pptx/font-test-files'
