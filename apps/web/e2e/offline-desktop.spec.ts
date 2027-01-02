import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Opening without internet, and changing versions (docs/tech/offline.md). Each
// test has a site of its own that can be taken down, or deployed to.
test.use({ serviceWorkers: 'allow' })

const SITE = join(import.meta.dirname, '../.output/public')
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
}

/** Serves the built site as S3 does: only by a file's full path, `/` aside. */
class Site {
  server?: Server
  port = 0
  requests: string[] = []
  changed = new Map<string, string>()

  async up() {
    this.server = createServer((req, res) => {
      const { pathname } = new URL(req.url ?? '/', 'http://site')
      const path = pathname === '/' ? '/index.html' : pathname
      this.requests.push(path)
      const body = this.changed.get(path) ?? readFile(join(SITE, path))
      Promise.resolve(body).then(
        (data) => res.setHeader('content-type', TYPES[extname(path)] ?? '').end(data),
        () => res.writeHead(404).end(),
      )
    })
    await new Promise<void>((done) => this.server!.listen(this.port, '127.0.0.1', done))
    this.port = (this.server.address() as AddressInfo).port
  }
  async down() {
    const { server } = this
    if (!server?.listening) return
    await new Promise((done) => {
      server.close(done)
      server.closeAllConnections()
    })
  }
  /** A new version, with another page title. `broken`: the page isn't the one listed. */
  async deploy({ broken = false } = {}) {
    const html = await readFile(join(SITE, 'index.html'), 'utf8')
    const sw = await readFile(join(SITE, 'sw.js'), 'utf8')
    const next = html.replace('<html>', '<html data-version="next">')
    const sha = (text: string) => createHash('sha256').update(text).digest('base64')
    expect(sw).toContain(sha(html))
    this.changed.set('/index.html', broken ? html : next)
    this.changed.set('/sw.js', sw.replace(sha(html), sha(next)))
  }
  get url() {
    return `http://localhost:${this.port}/`
  }
}

let site: Site
test.beforeEach(async () => {
  site = new Site()
  await site.up()
})
test.afterEach(() => site.down())

const songTitle = (page: Page) => page.getByRole('textbox', { name: 'Song' })
const bar = (page: Page) => page.getByRole('region', { name: 'Live display' })
const slideOn = (display: Page) => display.getByTestId('shown-slide').last()
const updateButton = (page: Page) => page.getByRole('button', { name: 'Update', exact: true })

/** Opens the site and waits until its files are kept. */
async function visit(page: Page, path = '') {
  await page.goto(site.url + path)
  await expect(songTitle(page)).toBeVisible()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
}
const lookForUpdate = (page: Page) =>
  page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    await reg!.update().catch(() => {})
  })
const openPresentations = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Left panels' })
    .getByRole('button', { name: 'Presentations' })
    .click()
async function present(page: Page): Promise<Page> {
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await page.getByRole('radio', { name: /window I'll drag/ }).click()
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Start presenting' }).click()
  const display = await popup
  await expect(bar(page).getByRole('button', { name: 'Full screen' })).toBeVisible()
  await expect(slideOn(display)).toBeVisible()
  return display
}

test('a reload without internet brings back the presentation', async ({ page }) => {
  await visit(page)
  await songTitle(page).fill('Amazing Grace')
  await page.waitForTimeout(800)
  await site.down()
  await page.reload()
  await expect(songTitle(page)).toHaveValue('Amazing Grace')
  // And a new tab, with the Continue link.
  const next = await page.context().newPage()
  await page.close()
  await next.goto(site.url)
  await next.getByRole('button', { name: /Continue Amazing Grace/ }).click()
  await expect(songTitle(next)).toHaveValue('Amazing Grace')
})

test('both windows carry on after reloading without internet', async ({ page }) => {
  await visit(page, '?sample')
  const display = await present(page)
  await page.keyboard.press('PageDown')
  await page.waitForTimeout(800)
  const text = await slideOn(display).innerText()
  await site.down()

  await page.reload()
  await expect(bar(page)).toBeVisible()
  await expect(slideOn(display)).toHaveText(text, { useInnerText: true })
  await display.reload()
  await expect(slideOn(display)).toHaveText(text, { useInnerText: true })
  await page.keyboard.press('PageDown')
  await expect(slideOn(display)).not.toHaveText(text, { useInnerText: true })
})

test('exports a PPT without internet', async ({ page }) => {
  await visit(page, '?sample')
  await page.waitForTimeout(800)
  await site.down()
  await page.reload()
  await page.getByRole('button', { name: 'Export PPT' }).click()
  const download = page.waitForEvent('download')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Export|Download/ })
    .last()
    .click()
  expect((await download).suggestedFilename()).toMatch(/\.pptx$/)
})

test('asks no other site for anything, icons included', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (r) => {
    if (/^http/.test(r.url()) && !r.url().startsWith(site.url)) outside.push(r.url())
  })
  await visit(page, '?sample')
  await openPresentations(page)
  await page.waitForTimeout(1000)
  expect(outside).toEqual([])
})

test('a font is kept once used', async ({ page }) => {
  await visit(page)
  const load = () =>
    page.evaluate(async () => {
      const r = await fetch('/fonts/noto-serif/NotoSerif-Regular.ttf')
      return (await r.arrayBuffer()).byteLength
    })
  expect(site.requests).not.toContain('/fonts/noto-serif/NotoSerif-Regular.ttf')
  const size = await load()
  await site.down()
  expect(await load()).toBe(size)
})

test('a new version waits for Update, which keeps the presentation', async ({ page }) => {
  await visit(page)
  await songTitle(page).fill('Amazing Grace')
  await openPresentations(page)
  await expect(updateButton(page)).toBeHidden()
  site.requests = []
  await site.deploy()
  await lookForUpdate(page)
  await expect(updateButton(page)).toBeVisible()
  // Only what changed is downloaded.
  expect(site.requests.filter((r) => r !== '/sw.js')).toEqual(['/index.html'])

  // A reload stays on the same version.
  await page.reload()
  await expect(songTitle(page)).toHaveValue('Amazing Grace')
  await expect(page.locator('html')).not.toHaveAttribute('data-version')
  await openPresentations(page)
  await expect(updateButton(page)).toBeVisible()

  await updateButton(page).click()
  await expect(page.locator('html')).toHaveAttribute('data-version', 'next')
  await expect(songTitle(page)).toHaveValue('Amazing Grace')
  await openPresentations(page)
  await expect(updateButton(page)).toBeHidden()
})

test('no update while a display window is open, in this tab or another', async ({
  page,
  context,
}) => {
  await visit(page, '?sample')
  await openPresentations(page)
  const other = await context.newPage()
  await other.goto(site.url)
  await openPresentations(other)
  await present(page)
  await site.deploy()
  await lookForUpdate(page)
  await expect(updateButton(other)).toBeVisible()
  await expect(updateButton(page)).toBeHidden()
  await updateButton(other).click()
  await expect(other.getByText('Close the display window first').first()).toBeVisible()
  await expect(other.locator('html')).not.toHaveAttribute('data-version')
})

test('closing every tab changes to the new version', async ({ page, context }) => {
  await visit(page)
  await site.deploy()
  await lookForUpdate(page)
  await page.waitForFunction(async () =>
    Boolean((await navigator.serviceWorker.getRegistration())?.waiting),
  )
  const blank = await context.newPage()
  await page.close()
  await expect(async () => {
    await blank.goto(site.url)
    await expect(blank.locator('html')).toHaveAttribute('data-version', 'next', { timeout: 500 })
    await blank.goto('about:blank')
  }).toPass()
})

test('a half-finished deploy is not used', async ({ page }) => {
  await visit(page)
  await openPresentations(page)
  await site.deploy({ broken: true })
  await lookForUpdate(page)
  await page.waitForTimeout(1000)
  await expect(updateButton(page)).toBeHidden()
  await site.down()
  await page.reload()
  await expect(songTitle(page)).toBeVisible()
})

test('Install asks the browser, and Update takes its place', async ({ page }) => {
  await visit(page)
  await openPresentations(page)
  const button = page.getByRole('button', { name: 'Install', exact: true })
  // Headless Chromium makes no offer of its own.
  const offer = () =>
    page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true })
      const prompt = () => Promise.resolve(document.body.setAttribute('data-prompted', ''))
      window.dispatchEvent(Object.assign(event, { prompt }))
    })
  await expect(button).toBeHidden()
  await offer()
  await button.click()
  await expect(page.locator('body')).toHaveAttribute('data-prompted')
  await expect(button).toBeHidden()

  await offer()
  await expect(button).toBeVisible()
  await site.deploy()
  await lookForUpdate(page)
  await expect(updateButton(page)).toBeVisible()
  await expect(button).toBeHidden()
})
