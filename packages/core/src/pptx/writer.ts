// Our own small PPTX writer (docs/tech/ppt-generation.md). Returns the file's
// bytes; saving or downloading them is up to the platform.

import { strToU8, zipSync, type Zippable } from 'fflate'
import { canEmbed, readFontInfo, toEot, type FontInfo } from './font'
import {
  backgroundXml,
  MASTER_ID,
  notesMasterXml,
  notesSlideXml,
  presPropsXml,
  slideLayoutXml,
  slideMasterXml,
  spTree,
  tableStylesXml,
  themeXml,
  viewPropsXml,
} from './parts'
import { centipoints, emu, esc, NS, PML_NAMESPACES, XML_HEADER } from './xml'

/** A colour as six hex digits, e.g. "FFFFFF". */
export type Colour = string

export interface PptxTextBox {
  /** Position and size in points, from the slide's top left. */
  x: number
  y: number
  width: number
  height: number
  /** One paragraph per lyric line; an empty string is an empty line. */
  paragraphs: string[]
  /** Font family, set in every font slot (Latin, East Asian, complex script). */
  font: string
  /** Font size in points. */
  size: number
  colour: Colour
  /** Language of the text, e.g. "kn-IN", "hi-IN", "en-US". */
  lang: string
  /** Fixed line spacing in points. */
  lineSpacing: number
  align?: 'left' | 'center' | 'right'
  anchor?: 'top' | 'middle' | 'bottom'
  bold?: boolean
  italic?: boolean
  /** Fills the whole box; none when unset. */
  background?: Colour
}

/** A solid rectangle with no text, e.g. a band behind lyrics. */
export interface PptxShape {
  /** Position and size in points, from the slide's top left. */
  x: number
  y: number
  width: number
  height: number
  colour: Colour
}

/** An image file, stored once however many slides use it. */
export interface PptxImage {
  data: Uint8Array
  type: 'image/jpeg' | 'image/png'
}

export interface PptxSlide {
  background: Colour
  /** Behind everything else, cropped by shares of the image; its id is a key of the document's images. */
  image?: {
    id: string
    x: number
    y: number
    width: number
    height: number
    crop: { left: number; top: number; right: number; bottom: number }
  }
  /** Drawn first, behind the text boxes. */
  shapes?: PptxShape[]
  boxes: PptxTextBox[]
  /** Speaker notes, shown in presenter view. */
  notes?: string
}

/** A named group in PowerPoint's slide list. */
export interface PptxSection {
  name: string
  /** How many slides it holds. Sections follow each other, and cover every slide. */
  slideCount: number
}

export type FontStyle = 'regular' | 'bold' | 'italic' | 'boldItalic'

export interface PptxFont {
  /** The font file (TrueType or OpenType). */
  data: Uint8Array
  style?: FontStyle
}

/**
 * How font files are stored in the PPTX. Which one PowerPoint accepts is what
 * the PPT milestone tests: `plain` stores the font file as it is, `eot` wraps it
 * as uncompressed Embedded OpenType.
 */
export type FontEmbedding = 'plain' | 'eot'

export interface PptxDocument {
  /** Slide size in points; 16:9 is 960 x 540. */
  width: number
  height: number
  slides: PptxSlide[]
  /**
   * The slide master's background. Slides with this colour take it from the
   * master, so it can be changed for all of them at once in PowerPoint.
   */
  background?: Colour
  sections?: PptxSection[]
  /** Every slide fades in, over this many milliseconds; no fade when unset. */
  fadeMs?: number
  title?: string
  fonts?: PptxFont[]
  fontEmbedding?: FontEmbedding
  images?: Record<string, PptxImage>
  /** Written as the file's created and modified time. Fixed in tests so output is repeatable. */
  created?: Date
}

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PML = 'application/vnd.openxmlformats-officedocument.presentationml'

const ALIGN = { left: 'l', center: 'ctr', right: 'r' } as const
const ANCHOR = { top: 't', middle: 'ctr', bottom: 'b' } as const
const FONT_SLOTS: FontStyle[] = ['regular', 'bold', 'italic', 'boldItalic']

function relsXml(rels: { id: string; type: string; target: string }[]): string {
  return (
    XML_HEADER +
    `<Relationships xmlns="${NS.rels}">` +
    rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`).join('') +
    '</Relationships>'
  )
}

function solidFill(colour: Colour): string {
  return `<a:solidFill><a:srgbClr val="${colour}"/></a:solidFill>`
}

function runPropsXml(box: PptxTextBox, tag: 'rPr' | 'endParaRPr'): string {
  const font = esc(box.font)
  const altLang = box.lang === 'en-US' ? '' : ' altLang="en-US"'
  const bold = box.bold ? ' b="1"' : ''
  const italic = box.italic ? ' i="1"' : ''
  return (
    `<a:${tag} lang="${esc(box.lang)}"${altLang} sz="${centipoints(box.size)}"${bold}${italic} dirty="0">` +
    solidFill(box.colour) +
    `<a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/>` +
    `</a:${tag}>`
  )
}

function textBoxXml(box: PptxTextBox, id: number): string {
  const pPr =
    `<a:pPr algn="${ALIGN[box.align ?? 'center']}">` +
    `<a:lnSpc><a:spcPts val="${centipoints(box.lineSpacing)}"/></a:lnSpc>` +
    '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft></a:pPr>'
  const paragraphs = (box.paragraphs.length > 0 ? box.paragraphs : [''])
    .map(
      (text) =>
        '<a:p>' +
        pPr +
        (text === '' ? '' : `<a:r>${runPropsXml(box, 'rPr')}<a:t>${esc(text)}</a:t></a:r>`) +
        runPropsXml(box, 'endParaRPr') +
        '</a:p>',
    )
    .join('')
  return (
    '<p:sp>' +
    `<p:nvSpPr><p:cNvPr id="${id}" name="Text ${id - 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${emu(box.x)}" y="${emu(box.y)}"/>` +
    `<a:ext cx="${emu(box.width)}" cy="${emu(box.height)}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
    (box.background ? solidFill(box.background) : '<a:noFill/>') +
    '</p:spPr>' +
    // No inner padding (margins come from the layout), wrapping on, no autofit.
    '<p:txBody>' +
    `<a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${ANCHOR[box.anchor ?? 'middle']}" rtlCol="0"><a:noAutofit/></a:bodyPr>` +
    '<a:lstStyle/>' +
    paragraphs +
    '</p:txBody></p:sp>'
  )
}

function shapeXml(shape: PptxShape, id: number): string {
  return (
    '<p:sp>' +
    `<p:nvSpPr><p:cNvPr id="${id}" name="Background ${id - 1}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${emu(shape.x)}" y="${emu(shape.y)}"/>` +
    `<a:ext cx="${emu(shape.width)}" cy="${emu(shape.height)}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
    `${solidFill(shape.colour)}<a:ln><a:noFill/></a:ln></p:spPr>` +
    '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US" dirty="0"/></a:p></p:txBody></p:sp>'
  )
}

/**
 * A picture behind the text, cropped by shares of its width and height. Not a
 * background fill: some apps ignore the crop there and squash
 * the image. Locked, so it isn't moved by accident when editing the text.
 */
function imageXml(image: NonNullable<PptxSlide['image']>, id: number): string {
  // Thousandths of a percent.
  const side = (name: string, share: number) => {
    const value = Math.round(share * 100_000)
    return value > 0 ? ` ${name}="${value}"` : ''
  }
  const { left, top, right, bottom } = image.crop
  const crop = side('l', left) + side('t', top) + side('r', right) + side('b', bottom)
  return (
    `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Background image"/>` +
    '<p:cNvPicPr><a:picLocks noGrp="1" noSelect="1" noMove="1" noResize="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>' +
    `<p:blipFill><a:blip r:embed="${IMAGE_REL}"/><a:srcRect${crop}/>` +
    '<a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
    `<p:spPr><a:xfrm><a:off x="${emu(image.x)}" y="${emu(image.y)}"/><a:ext cx="${emu(image.width)}" cy="${emu(image.height)}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>'
  )
}

/** A fade in, with its exact length for PowerPoint 2010 and later. */
function fadeXml(ms: number): string {
  const p14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main'
  return (
    '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' +
    `<mc:Choice xmlns:p14="${p14}" Requires="p14">` +
    `<p:transition spd="med" p14:dur="${Math.round(ms)}"><p:fade/></p:transition></mc:Choice>` +
    '<mc:Fallback><p:transition spd="med"><p:fade/></p:transition></mc:Fallback>' +
    '</mc:AlternateContent>'
  )
}

/** The section list, an extension at the end of presentation.xml. */
function sectionsXml(sections: PptxSection[]): string {
  let slide = 0
  const list = sections
    .map(({ name, slideCount }, i) => {
      const ids = Array.from(
        { length: slideCount },
        () => `<p14:sldId id="${SLIDE_ID + slide++}"/>`,
      )
      const guid = `{00000000-0000-4000-8000-${(i + 1).toString(16).toUpperCase().padStart(12, '0')}}`
      return (
        `<p14:section name="${esc(name)}" id="${guid}">` +
        `<p14:sldIdLst>${ids.join('')}</p14:sldIdLst></p14:section>`
      )
    })
    .join('')
  return (
    '<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}">' +
    '<p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main">' +
    `${list}</p14:sectionLst></p:ext></p:extLst>`
  )
}

/** The relationship from a slide to its background image. */
const IMAGE_REL = 'rId3'

/** The first slide's id in presentation.xml; the lowest allowed. */
const SLIDE_ID = 256

function slideXml(slide: PptxSlide, doc: PptxDocument): string {
  const shapes = slide.shapes ?? []
  // Ids from 2, back to front: the image, shapes, then text.
  const first = slide.image ? 3 : 2
  return (
    XML_HEADER +
    `<p:sld ${PML_NAMESPACES}><p:cSld>` +
    (slide.background === doc.background ? '' : backgroundXml(slide.background)) +
    spTree(
      (slide.image ? imageXml(slide.image, 2) : '') +
        shapes.map((shape, i) => shapeXml(shape, i + first)).join('') +
        slide.boxes.map((box, i) => textBoxXml(box, shapes.length + i + first)).join(''),
    ) +
    '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' +
    (doc.fadeMs ? fadeXml(doc.fadeMs) : '') +
    '</p:sld>'
  )
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

/** Windows pitch-and-family byte: variable pitch, plus Swiss (sans) or Roman (serif) from PANOSE. */
function pitchFamily(info: FontInfo): number {
  const serifStyle = info.panose[1] ?? 0
  const sans = serifStyle >= 11 && serifStyle <= 13
  return (sans ? 0x20 : 0x10) | 0x02
}

interface EmbeddedFace {
  info: FontInfo
  style: FontStyle
  part: string
  relId: string
}

function checkColour(colour: Colour) {
  if (!/^[0-9A-Fa-f]{6}$/.test(colour)) throw new Error(`Invalid colour "${colour}"`)
}

export function writePptx(doc: PptxDocument): Uint8Array {
  if (doc.slides.length === 0) throw new Error('A presentation needs at least one slide')
  for (const slide of doc.slides) {
    checkColour(slide.background)
    slide.shapes?.forEach((s) => checkColour(s.colour))
    slide.boxes.forEach((b) => {
      checkColour(b.colour)
      if (b.background) checkColour(b.background)
    })
  }
  if (doc.background) checkColour(doc.background)
  const sections = doc.sections ?? []
  const inSections = sections.reduce((sum, s) => sum + s.slideCount, 0)
  if (sections.length > 0 && inSections !== doc.slides.length) {
    throw new Error(`Sections hold ${inSections} of ${doc.slides.length} slides`)
  }
  /** Slides with notes; their notes pages are numbered in this order. */
  const noted = doc.slides.flatMap((slide, i) => (slide.notes ? [i] : []))
  const created = (doc.created ?? new Date()).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const files: Zippable = {}
  const put = (path: string, xml: string) => (files[path] = strToU8(xml))

  // presentation.xml relationships: master, slides, theme, props, then fonts.
  const slideCount = doc.slides.length
  const presRels = [
    { id: 'rId1', type: `${REL}/slideMaster`, target: 'slideMasters/slideMaster1.xml' },
    ...doc.slides.map((_, i) => ({
      id: `rId${i + 2}`,
      type: `${REL}/slide`,
      target: `slides/slide${i + 1}.xml`,
    })),
  ]
  const next = () => `rId${presRels.length + 1}`
  presRels.push({ id: next(), type: `${REL}/theme`, target: 'theme/theme1.xml' })
  presRels.push({ id: next(), type: `${REL}/presProps`, target: 'presProps.xml' })
  presRels.push({ id: next(), type: `${REL}/viewProps`, target: 'viewProps.xml' })
  presRels.push({ id: next(), type: `${REL}/tableStyles`, target: 'tableStyles.xml' })

  const notesMasterRel = noted.length > 0 ? next() : null
  if (notesMasterRel) {
    presRels.push({
      id: notesMasterRel,
      type: `${REL}/notesMaster`,
      target: 'notesMasters/notesMaster1.xml',
    })
  }

  const faces: EmbeddedFace[] = []
  // Added to the zip last, so [Content_Types].xml stays the first entry.
  const fontFiles: Zippable = {}
  for (const [i, font] of (doc.fonts ?? []).entries()) {
    const info = readFontInfo(font.data)
    if (!canEmbed(info))
      throw new Error(`The licence of "${info.fullName}" doesn't allow embedding`)
    const part = `fonts/font${i + 1}.fntdata`
    const relId = next()
    presRels.push({ id: relId, type: `${REL}/font`, target: part })
    const data = doc.fontEmbedding === 'eot' ? toEot(font.data, info) : font.data
    fontFiles[`ppt/${part}`] = [data, { level: 0 }]
    faces.push({ info, style: font.style ?? 'regular', part, relId })
  }

  // Group faces by family: one <p:embeddedFont> per family, a slot per style.
  const families = new Map<string, EmbeddedFace[]>()
  for (const face of faces) {
    const list = families.get(face.info.family) ?? []
    if (list.some((f) => f.style === face.style)) {
      throw new Error(`Two "${face.style}" fonts given for "${face.info.family}"`)
    }
    families.set(face.info.family, [...list, face])
  }
  const embeddedFontLst =
    families.size === 0
      ? ''
      : '<p:embeddedFontLst>' +
        [...families]
          .map(([family, list]) => {
            const first = list[0]!.info
            return (
              '<p:embeddedFont>' +
              `<p:font typeface="${esc(family)}" panose="${hex(first.panose)}" pitchFamily="${pitchFamily(first)}" charset="0"/>` +
              FONT_SLOTS.map((style) => list.find((f) => f.style === style))
                .filter((f) => f !== undefined)
                .map((f) => `<p:${f.style} r:id="${f.relId}"/>`)
                .join('') +
              '</p:embeddedFont>'
            )
          })
          .join('') +
        '</p:embeddedFontLst>'

  // Background images: one file each, in the order they're first used.
  const media = new Map<string, { file: string; image: PptxImage }>()
  for (const { image: used } of doc.slides) {
    if (!used || media.has(used.id)) continue
    const image = doc.images?.[used.id]
    if (!image) throw new Error(`Image "${used.id}" wasn't given`)
    const extension = image.type === 'image/png' ? 'png' : 'jpeg'
    media.set(used.id, { file: `image${media.size + 1}.${extension}`, image })
  }
  const imageTypes = new Set([...media.values()].map(({ image }) => image.type))

  // Content types and package relationships.
  put(
    '[Content_Types].xml',
    XML_HEADER +
      `<Types xmlns="${NS.types}">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      (faces.length > 0
        ? '<Default Extension="fntdata" ContentType="application/x-fontdata"/>'
        : '') +
      [...imageTypes]
        .map(
          (type) => `<Default Extension="${type.slice('image/'.length)}" ContentType="${type}"/>`,
        )
        .join('') +
      `<Override PartName="/ppt/presentation.xml" ContentType="${PML}.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${PML}.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${PML}.slideLayout+xml"/>` +
      doc.slides
        .map(
          (_, i) =>
            `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${PML}.slide+xml"/>`,
        )
        .join('') +
      (noted.length > 0
        ? `<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${PML}.notesMaster+xml"/>` +
          '<Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
        : '') +
      noted
        .map(
          (_, n) =>
            `<Override PartName="/ppt/notesSlides/notesSlide${n + 1}.xml" ContentType="${PML}.notesSlide+xml"/>`,
        )
        .join('') +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      `<Override PartName="/ppt/presProps.xml" ContentType="${PML}.presProps+xml"/>` +
      `<Override PartName="/ppt/viewProps.xml" ContentType="${PML}.viewProps+xml"/>` +
      `<Override PartName="/ppt/tableStyles.xml" ContentType="${PML}.tableStyles+xml"/>` +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>',
  )
  put(
    '_rels/.rels',
    relsXml([
      { id: 'rId1', type: `${REL}/officeDocument`, target: 'ppt/presentation.xml' },
      {
        id: 'rId2',
        type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
        target: 'docProps/core.xml',
      },
      { id: 'rId3', type: `${REL}/extended-properties`, target: 'docProps/app.xml' },
    ]),
  )

  // Document properties.
  put(
    'docProps/core.xml',
    XML_HEADER +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      `<dc:title>${esc(doc.title ?? '')}</dc:title><dc:creator>Wall Writing</dc:creator>` +
      `<dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created>` +
      `<dcterms:modified xsi:type="dcterms:W3CDTF">${created}</dcterms:modified>` +
      '</cp:coreProperties>',
  )
  put(
    'docProps/app.xml',
    XML_HEADER +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
      `<Application>Wall Writing</Application><Slides>${slideCount}</Slides>` +
      '</Properties>',
  )

  // The presentation.
  put(
    'ppt/presentation.xml',
    XML_HEADER +
      `<p:presentation ${PML_NAMESPACES} saveSubsetFonts="0"${faces.length > 0 ? ' embedTrueTypeFonts="1"' : ''}>` +
      `<p:sldMasterIdLst><p:sldMasterId id="${MASTER_ID}" r:id="rId1"/></p:sldMasterIdLst>` +
      (notesMasterRel
        ? `<p:notesMasterIdLst><p:notesMasterId r:id="${notesMasterRel}"/></p:notesMasterIdLst>`
        : '') +
      '<p:sldIdLst>' +
      doc.slides.map((_, i) => `<p:sldId id="${SLIDE_ID + i}" r:id="rId${i + 2}"/>`).join('') +
      '</p:sldIdLst>' +
      `<p:sldSz cx="${emu(doc.width)}" cy="${emu(doc.height)}"/>` +
      '<p:notesSz cx="6858000" cy="9144000"/>' +
      embeddedFontLst +
      (sections.length > 0 ? sectionsXml(sections) : '') +
      '</p:presentation>',
  )
  put('ppt/_rels/presentation.xml.rels', relsXml(presRels))

  // Master, layout, theme and properties.
  const firstFont = doc.slides.find((s) => s.boxes.length > 0)?.boxes[0]?.font ?? 'Arial'
  put('ppt/slideMasters/slideMaster1.xml', slideMasterXml(doc.background))
  put(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    relsXml([
      { id: 'rId1', type: `${REL}/slideLayout`, target: '../slideLayouts/slideLayout1.xml' },
      { id: 'rId2', type: `${REL}/theme`, target: '../theme/theme1.xml' },
    ]),
  )
  put('ppt/slideLayouts/slideLayout1.xml', slideLayoutXml())
  put(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    relsXml([
      { id: 'rId1', type: `${REL}/slideMaster`, target: '../slideMasters/slideMaster1.xml' },
    ]),
  )
  put('ppt/theme/theme1.xml', themeXml(firstFont))
  put('ppt/presProps.xml', presPropsXml())
  put('ppt/viewProps.xml', viewPropsXml())
  put('ppt/tableStyles.xml', tableStylesXml())

  // Slides.
  doc.slides.forEach((slide, i) => {
    put(`ppt/slides/slide${i + 1}.xml`, slideXml(slide, doc))
    put(
      `ppt/slides/_rels/slide${i + 1}.xml.rels`,
      relsXml([
        { id: 'rId1', type: `${REL}/slideLayout`, target: '../slideLayouts/slideLayout1.xml' },
        ...(slide.notes
          ? [
              {
                id: 'rId2',
                type: `${REL}/notesSlide`,
                target: `../notesSlides/notesSlide${noted.indexOf(i) + 1}.xml`,
              },
            ]
          : []),
        ...(slide.image
          ? [
              {
                id: IMAGE_REL,
                type: `${REL}/image`,
                target: `../media/${media.get(slide.image.id)!.file}`,
              },
            ]
          : []),
      ]),
    )
  })

  // Speaker notes: one master with its own theme, and a notes page per slide.
  if (noted.length > 0) {
    put('ppt/notesMasters/notesMaster1.xml', notesMasterXml())
    put(
      'ppt/notesMasters/_rels/notesMaster1.xml.rels',
      relsXml([{ id: 'rId1', type: `${REL}/theme`, target: '../theme/theme2.xml' }]),
    )
    put('ppt/theme/theme2.xml', themeXml('Arial'))
    noted.forEach((slideAt, n) => {
      put(`ppt/notesSlides/notesSlide${n + 1}.xml`, notesSlideXml(doc.slides[slideAt]!.notes!))
      put(
        `ppt/notesSlides/_rels/notesSlide${n + 1}.xml.rels`,
        relsXml([
          { id: 'rId1', type: `${REL}/notesMaster`, target: '../notesMasters/notesMaster1.xml' },
          { id: 'rId2', type: `${REL}/slide`, target: `../slides/slide${slideAt + 1}.xml` },
        ]),
      )
    })
  }

  // Already compressed, like the fonts.
  for (const { file, image } of media.values()) {
    files[`ppt/media/${file}`] = [image.data, { level: 0 }]
  }
  Object.assign(files, fontFiles)

  // Fixed timestamps in the zip too, so the same input gives the same bytes.
  return zipSync(files, { level: 6, mtime: doc.created ?? new Date() })
}
