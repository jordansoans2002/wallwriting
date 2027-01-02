// Writes the service worker into the built site, with the list of its files.
// Runs after `nuxt generate` (package.json).
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const SITE = join(import.meta.dirname, '../.output/public')

/** Not needed to run the app: error pages, test pages, Nuxt's build info, licences. */
const LEFT_OUT = /^\/(200\.html|404\.html|sw\.js|dev\/.*|_nuxt\/builds\/.*|.*\.txt)$/
const FONT = /^\/fonts\//
/** The default font, in every script: slides fall back to it, so it's always needed. */
const DEFAULT_FONT = /^\/fonts\/noto-sans(-|\/)/

const appFiles = {}
const otherFonts = {}
const entries = await readdir(SITE, { recursive: true, withFileTypes: true })
const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
for (const file of files.sort()) {
  const path = `/${relative(SITE, file).split(sep).join('/')}`
  if (LEFT_OUT.test(path)) continue
  const hash = createHash('sha256')
    .update(await readFile(file))
    .digest('base64')
  const list = FONT.test(path) && !DEFAULT_FONT.test(path) ? otherFonts : appFiles
  list[path] = hash
}
if (!appFiles['/index.html'] || !appFiles['/display/index.html']) {
  throw new Error('The editor or display page is missing from the built site')
}

const template = await readFile(join(import.meta.dirname, 'sw.js'), 'utf8')
const json = (list) => JSON.stringify(list, null, 2)
await writeFile(
  join(SITE, 'sw.js'),
  template
    .replace('= __APP_FILES__', () => `= ${json(appFiles)}`)
    .replace('= __OTHER_FONTS__', () => `= ${json(otherFonts)}`),
)
const count = (list) => Object.keys(list).length
console.log(`Service worker: ${count(appFiles)} files, and ${count(otherFonts)} fonts when used`)
