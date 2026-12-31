// Background images of service slides, kept on this device
// (docs/tech/device-storage.md). Each is stored once, under an id made from its
// contents, however many slides, presets and presentations use it. In a
// database of its own, so adding it needn't wait for other open tabs to close.
import type { PptxImage, ServiceImage, ServiceSlideDesign } from '@wallwriting/core'
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { newId } from './id'

interface StoredImage {
  data: ArrayBuffer
  type: PptxImage['type']
  /** When it was last added, in ms since 1970. */
  added: number
}
interface Schema extends DBSchema {
  images: { key: string; value: StoredImage }
}

let db: Promise<IDBPDatabase<Schema>> | null = null
function open() {
  db ??= openDB<Schema>('wallwriting-images', 1, {
    upgrade: (database) => void database.createObjectStore('images'),
  })
  return db
}

/** Images are shrunk to cover a full HD screen. */
const SCREEN = { width: 1920, height: 1080 }
const LONGEST_SIDE = 4096
const JPEG_QUALITY = 0.9

/** The same contents give the same id. Plain http (the dev site on a phone) can't hash. */
async function idFor(data: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto.subtle) return newId()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(hash.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function store(data: ArrayBuffer, type: StoredImage['type']): Promise<string> {
  const id = await idFor(data)
  await (await open()).put('images', { data, type, added: Date.now() }, id)
  urls.delete(id)
  return id
}

/**
 * Adds an image the user picked, shrunk to screen size. Always redrawn, so a
 * photo taken sideways is upright in PowerPoint too, and its location is
 * dropped. Throws if the browser can't read the file as an image.
 */
export async function addSlideImage(file: Blob): Promise<ServiceImage> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(
      1,
      Math.max(SCREEN.width / bitmap.width, SCREEN.height / bitmap.height),
      LONGEST_SIDE / Math.max(bitmap.width, bitmap.height),
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas to draw the image on')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    // See-through images stay PNG; the slide's colour shows through them.
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let clear = false
    for (let i = 3; i < pixels.length && !clear; i += 4) clear = pixels[i]! < 255
    const type = clear ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, type, clear ? undefined : JPEG_QUALITY),
    )
    if (!blob) throw new Error("Couldn't save the image")
    return {
      id: await store(await blob.arrayBuffer(), type),
      width: canvas.width,
      height: canvas.height,
      focusX: 0.5,
      focusY: 0.5,
    }
  } finally {
    bitmap.close()
  }
}

/** Image addresses for showing: undefined while loading, null when it isn't on this device. */
const urls = shallowReactive(new Map<string, string | null>())
const loading = new Set<string>()

export function slideImageUrl(id: string): string | null | undefined {
  const url = urls.get(id)
  if (url === undefined && !loading.has(id)) {
    loading.add(id)
    open()
      .then((d) => d.get('images', id))
      .then((image) =>
        urls.set(
          id,
          image ? URL.createObjectURL(new Blob([image.data], { type: image.type })) : null,
        ),
      )
      .catch(() => urls.set(id, null))
      .finally(() => loading.delete(id))
  }
  return url
}

/** The images with these ids that are on this device, for the PPT. */
export async function slideImages(ids: readonly string[]): Promise<Record<string, PptxImage>> {
  const d = await open()
  const found: Record<string, PptxImage> = {}
  for (const id of ids) {
    const image = await d.get('images', id)
    if (image) found[id] = { data: new Uint8Array(image.data), type: image.type }
  }
  return found
}

/** The images some designs use, as base64 for a preset file. */
export async function imagesForFile(designs: readonly ServiceSlideDesign[]) {
  const ids = [...new Set(designs.flatMap((d) => (d.image ? [d.image.id] : [])))]
  const images = await slideImages(ids)
  return Object.fromEntries(
    Object.entries(images).map(([id, { data, type }]) => {
      let binary = ''
      // In pieces: there's a limit to how many arguments a call can take.
      for (let i = 0; i < data.length; i += 0x8000) {
        binary += String.fromCharCode(...data.subarray(i, i + 0x8000))
      }
      return [id, { type, data: btoa(binary) }]
    }),
  )
}

/**
 * Keeps the images from a preset file, and points its designs at them. An image
 * that can't be read is left out; `damaged` counts the slides that lose one.
 */
export async function keepFileImages(
  designs: readonly ServiceSlideDesign[],
  images: Record<string, { type: PptxImage['type']; data: string }>,
): Promise<{ designs: ServiceSlideDesign[]; damaged: number }> {
  const kept = new Map<string, Pick<ServiceImage, 'id' | 'width' | 'height'>>()
  for (const [id, { type, data }] of Object.entries(images)) {
    try {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type }))
      const { width, height } = bitmap
      bitmap.close()
      kept.set(id, { id: await store(bytes.buffer, type), width, height })
    } catch {
      // Not an image: its slides are counted below.
    }
  }
  let damaged = 0
  return {
    designs: designs.map((design) => {
      if (!design.image) return design
      const image = kept.get(design.image.id)
      if (!image) damaged++
      return { ...design, image: image ? { ...design.image, ...image } : null }
    }),
    damaged,
  }
}

/** Long enough for an Undo, or another tab, to still need the image. */
const KEPT_UNUSED_MS = 24 * 60 * 60 * 1000

/** Deletes images nothing uses any more, a day or more after they were added. */
export async function deleteUnusedImages(used: ReadonlySet<string>) {
  const d = await open()
  for (const id of await d.getAllKeys('images')) {
    if (used.has(id)) continue
    const image = await d.get('images', id)
    if (image && Date.now() - image.added > KEPT_UNUSED_MS) await d.delete('images', id)
  }
}
