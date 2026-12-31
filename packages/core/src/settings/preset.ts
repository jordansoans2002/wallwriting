// Presets (docs/features/settings.md#presets): a named set of settings. My
// presets are kept on the device and can be exported to a readable .json file,
// with their service slides and images (docs/tech/settings-model.md, decisions 5
// and 6).

import { readServiceSlideDesign, type ServiceSlideDesign } from '../model/service-slide'
import { FORMAT_VERSION } from '../version'
import { readSettings, type PartialSettings } from './definition'

export interface Preset {
  id: string
  name: string
  /** Only what the preset changes from the app defaults. */
  settings: PartialSettings
  /** The designs of its service slides (docs/features/service-slides.md). */
  serviceSlides?: ServiceSlideDesign[]
  /** Settings this version of the app doesn't know, kept as they were. */
  unknown?: Record<string, unknown>
  formatVersion: number
}

const FILE_KIND = 'wallwriting-preset'

/** An image inside a preset file, as base64. */
export interface PresetFileImage {
  type: 'image/jpeg' | 'image/png'
  data: string
}

/**
 * The preset as a file: readable JSON, without its device id. `images` holds
 * the images its slides use, by id.
 */
export function presetToFile(preset: Preset, images: Record<string, PresetFileImage> = {}): string {
  const slides = preset.serviceSlides ?? []
  const used = new Set(slides.flatMap((s) => (s.image ? [s.image.id] : [])))
  const included = Object.entries(images).filter(([id]) => used.has(id))
  return (
    JSON.stringify(
      {
        kind: FILE_KIND,
        formatVersion: FORMAT_VERSION,
        name: preset.name,
        settings: { ...preset.unknown, ...preset.settings },
        ...(slides.length > 0 && { serviceSlides: slides }),
        // Last, so the readable part comes first.
        ...(included.length > 0 && { images: Object.fromEntries(included) }),
      },
      null,
      2,
    ) + '\n'
  )
}

export type PresetFileResult =
  | {
      ok: true
      name: string
      settings: PartialSettings
      unknown: Record<string, unknown>
      serviceSlides: ServiceSlideDesign[]
      /** The slides' images, by the id the slides use. */
      images: Record<string, PresetFileImage>
      /** How many slides couldn't be read, or lost an image that couldn't be. */
      damagedSlides: number
      /** Settings that were left out: not preset settings, or not valid values. */
      dropped: string[]
    }
  | { ok: false; reason: 'not-json' | 'not-a-preset' }

/** Reads a preset file. Bad values are left out and reported; the rest is kept. */
export function presetFromFile(text: string): PresetFileResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  if (typeof data !== 'object' || data === null) return { ok: false, reason: 'not-a-preset' }
  const file = data as Record<string, unknown>
  if (file.kind !== FILE_KIND || typeof file.settings !== 'object') {
    return { ok: false, reason: 'not-a-preset' }
  }
  const read = readSettings(file.settings, 'preset')
  const name =
    typeof file.name === 'string' && file.name.trim() ? file.name.trim() : 'Imported preset'
  return {
    ok: true,
    name,
    settings: read.settings,
    unknown: read.unknown,
    dropped: read.dropped,
    ...readSlides(file),
  }
}

function readSlides(file: Record<string, unknown>) {
  const serviceSlides: ServiceSlideDesign[] = []
  const images: Record<string, PresetFileImage> = {}
  let damagedSlides = 0
  const given = new Map(
    typeof file.images === 'object' && file.images !== null ? Object.entries(file.images) : [],
  )
  const ids = new Set<string>()
  for (const data of Array.isArray(file.serviceSlides) ? file.serviceSlides : []) {
    const design = readServiceSlideDesign(data)
    if (!design || ids.has(design.id)) {
      damagedSlides++
      continue
    }
    ids.add(design.id)
    if (design.image) {
      const image: unknown = given.get(design.image.id)
      if (isFileImage(image)) {
        images[design.image.id] = { type: image.type, data: image.data }
      } else {
        design.image = null
        damagedSlides++
      }
    }
    serviceSlides.push(design)
  }
  return { serviceSlides, images, damagedSlides }
}

function isFileImage(data: unknown): data is PresetFileImage {
  if (typeof data !== 'object' || data === null) return false
  const { type, data: base64 } = data as Record<string, unknown>
  return (
    (type === 'image/jpeg' || type === 'image/png') &&
    typeof base64 === 'string' &&
    base64.length > 0 &&
    base64.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(base64)
  )
}
