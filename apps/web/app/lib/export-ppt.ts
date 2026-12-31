// Writes and saves the audience PPT (docs/features/export.md).
import {
  fontsUsed,
  imagesUsed,
  presentationPptx,
  type LaidOutPresentation,
  type PptxFont,
} from '@wallwriting/core'
import { saveFile } from './save-file'
import { slideImages } from './slide-images'

const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'

/** The bundled font files the slides use, to embed. */
async function loadFonts(laid: LaidOutPresentation, baseUrl: string): Promise<PptxFont[]> {
  return Promise.all(
    fontsUsed(laid).embed.map(async ({ path, style }) => {
      const response = await fetch(`${baseUrl}fonts/${path}`)
      if (!response.ok) throw new Error(`Couldn't load ${path} (${response.status})`)
      return { data: new Uint8Array(await response.arrayBuffer()), style }
    }),
  )
}

export async function exportPpt(laid: LaidOutPresentation, name: string, baseUrl: string) {
  const [fonts, images] = await Promise.all([
    loadFonts(laid, baseUrl),
    slideImages(imagesUsed(laid)),
  ])
  // An image that's gone from this device: the slide's colour shows instead (the
  // export popup says so).
  const slides = laid.slides.map((s) => {
    if (!s.layout.image || images[s.layout.image.id]) return s
    const { image: _, ...layout } = s.layout
    return { ...s, layout }
  })
  saveFile(
    `${name}.pptx`,
    presentationPptx({ ...laid, slides }, { fonts, images, title: name }),
    PPTX_TYPE,
  )
}
