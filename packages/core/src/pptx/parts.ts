// Fixed parts every generated presentation contains: one theme, one slide
// master and one blank layout. Slides draw everything themselves, so these
// hold only what PowerPoint requires.

import { esc, NS, PML_NAMESPACES, XML_HEADER } from './xml'

/** An empty shape tree: the group header every slide, layout and master starts with. */
export function spTree(shapes = ''): string {
  return (
    '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/>' +
    '<a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    shapes +
    '</p:spTree>'
  )
}

/** A solid background, for a slide or the master. */
export function backgroundXml(colour: string): string {
  return `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${colour}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`
}

/**
 * An image filling the background, cropped by shares of its width and height.
 * Written as PowerPoint does for backgrounds: stretched past the slide's edges
 * (negative offsets), not as a source crop.
 */
export function imageBackgroundXml(
  relId: string,
  crop: { left: number; top: number; right: number; bottom: number },
): string {
  // Offsets are thousandths of a percent of the slide, not of the image.
  const side = (name: string, share: number, visible: number) => {
    const value = Math.round((share / visible) * 100_000)
    return value > 0 ? ` ${name}="-${value}"` : ''
  }
  const across = 1 - crop.left - crop.right
  const down = 1 - crop.top - crop.bottom
  const offsets =
    side('l', crop.left, across) +
    side('t', crop.top, down) +
    side('r', crop.right, across) +
    side('b', crop.bottom, down)
  return (
    '<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1">' +
    `<a:blip r:embed="${relId}"/><a:srcRect/><a:stretch><a:fillRect${offsets}/></a:stretch>` +
    '</a:blipFill><a:effectLst/></p:bgPr></p:bg>'
  )
}

const COLOURS: [string, string][] = [
  ['dk1', '000000'],
  ['lt1', 'FFFFFF'],
  ['dk2', '1F2937'],
  ['lt2', 'E5E7EB'],
  ['accent1', '2563EB'],
  ['accent2', 'DC2626'],
  ['accent3', '16A34A'],
  ['accent4', 'CA8A04'],
  ['accent5', '9333EA'],
  ['accent6', '0891B2'],
  ['hlink', '2563EB'],
  ['folHlink', '7C3AED'],
]

export function themeXml(fontFace: string): string {
  const font = `<a:latin typeface="${esc(fontFace)}"/><a:ea typeface=""/><a:cs typeface=""/>`
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
  const line = `<a:ln w="6350">${fill}</a:ln>`
  const effect = '<a:effectStyle><a:effectLst/></a:effectStyle>'
  return (
    XML_HEADER +
    `<a:theme xmlns:a="${NS.a}" name="Wall Writing"><a:themeElements>` +
    '<a:clrScheme name="Wall Writing">' +
    COLOURS.map(([n, v]) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`).join('') +
    '</a:clrScheme>' +
    `<a:fontScheme name="Wall Writing"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme>` +
    '<a:fmtScheme name="Wall Writing">' +
    `<a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst>` +
    `<a:lnStyleLst>${line}${line}${line}</a:lnStyleLst>` +
    `<a:effectStyleLst>${effect}${effect}${effect}</a:effectStyleLst>` +
    `<a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst>` +
    '</a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>'
  )
}

/** Slide master id; layout ids follow it. Both must be at least 2^31. */
export const MASTER_ID = 2147483648

const CLR_MAP =
  '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" ' +
  'accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'

export function slideMasterXml(background?: string): string {
  const level = (size: number) => `<a:lvl1pPr><a:defRPr sz="${size}"/></a:lvl1pPr>`
  return (
    XML_HEADER +
    `<p:sldMaster ${PML_NAMESPACES}>` +
    `<p:cSld>${background ? backgroundXml(background) : ''}${spTree()}</p:cSld>` +
    CLR_MAP +
    `<p:sldLayoutIdLst><p:sldLayoutId id="${MASTER_ID + 1}" r:id="rId1"/></p:sldLayoutIdLst>` +
    '<p:txStyles>' +
    `<p:titleStyle>${level(4400)}</p:titleStyle>` +
    `<p:bodyStyle>${level(2800)}</p:bodyStyle>` +
    `<p:otherStyle>${level(1800)}</p:otherStyle>` +
    '</p:txStyles></p:sldMaster>'
  )
}

export function slideLayoutXml(): string {
  return (
    XML_HEADER +
    `<p:sldLayout ${PML_NAMESPACES} type="blank" preserve="1">` +
    `<p:cSld name="Blank">${spTree()}</p:cSld>` +
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'
  )
}

export function presPropsXml(): string {
  return XML_HEADER + `<p:presentationPr ${PML_NAMESPACES}/>`
}

export function viewPropsXml(): string {
  return XML_HEADER + `<p:viewPr ${PML_NAMESPACES}/>`
}

export function tableStylesXml(): string {
  // The default table style id PowerPoint itself writes ("Medium Style 2 - Accent 1").
  return (
    XML_HEADER + `<a:tblStyleLst xmlns:a="${NS.a}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`
  )
}

/** Notes pages are A4-like portrait, as `notesSz` in presentation.xml: the slide above, its notes below. */
const NOTES_SLIDE_FRAME = '<a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/>'
const NOTES_TEXT_FRAME = '<a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/>'

/** The two placeholders of a notes page. The master gives their places; pages inherit them. */
function notesShapes(master: boolean, paragraphs: string): string {
  const frame = (xfrm: string) =>
    master
      ? `<p:spPr><a:xfrm>${xfrm}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>`
      : '<p:spPr/>'
  return (
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/>' +
    '<p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>' +
    `<p:nvPr><p:ph type="sldImg"${master ? ' idx="2"' : ''}/></p:nvPr></p:nvSpPr>${frame(NOTES_SLIDE_FRAME)}</p:sp>` +
    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/>' +
    '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>' +
    `<p:nvPr><p:ph type="body"${master ? ' sz="quarter" idx="1"' : ' idx="1"'}/></p:nvPr></p:nvSpPr>${frame(NOTES_TEXT_FRAME)}` +
    `<p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  )
}

export function notesMasterXml(): string {
  return (
    XML_HEADER +
    `<p:notesMaster ${PML_NAMESPACES}>` +
    `<p:cSld>${spTree(notesShapes(true, '<a:p><a:endParaRPr lang="en-US"/></a:p>'))}</p:cSld>` +
    CLR_MAP +
    '<p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle></p:notesMaster>'
  )
}

export function notesSlideXml(text: string): string {
  const paragraphs = text
    .split('\n')
    .map((line) => `<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(line)}</a:t></a:r></a:p>`)
    .join('')
  return (
    XML_HEADER +
    `<p:notes ${PML_NAMESPACES}><p:cSld>${spTree(notesShapes(false, paragraphs))}</p:cSld>` +
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>'
  )
}
