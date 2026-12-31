// Writes and saves the audience PPT (docs/features/export.md).
import {
  fontsUsed,
  presentationPptx,
  type LaidOutPresentation,
  type PptxFont,
} from '@wallwriting/core'
import { saveFile } from './save-file'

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
  const fonts = await loadFonts(laid, baseUrl)
  saveFile(`${name}.pptx`, presentationPptx(laid, { fonts, title: name }), PPTX_TYPE)
}
