import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'

// Service slides (docs/features/service-slides.md).
const panel = (page: Page) => page.locator('#panel-slides')
/** The Songs list: songs, with the slides among them. */
const songs = (page: Page) => page.locator('#panel-songs').getByRole('listitem')
/** The line above the slides that aren't placed. */
const line = (page: Page) => page.locator('#panel-songs').getByText('Not placed', { exact: true })
const stage = (page: Page) => page.getByTestId('slide-stage')
const settings = (page: Page) => page.locator('#panel-slide-settings')
const slideName = (page: Page) => page.getByRole('textbox', { name: /^Slide name/ })

async function tab(page: Page, side: 'Left' | 'Right', name: string) {
  await page
    .getByRole('navigation', { name: `${side} panels` })
    .getByRole('button', { name, exact: true })
    .click()
}
/** Hides a slide from its card, or shows it again. */
const toggle = (page: Page, name: string) =>
  panel(page).getByRole('button', { name, exact: true }).click()

/** Drags an entry by its handle to a height on the page. */
async function dragTo(page: Page, entry: number, y: number) {
  const from = (await songs(page).nth(entry).locator('.drag-handle').boundingBox())!
  const x = from.x + from.width / 2
  const start = from.y + from.height / 2
  await page.mouse.move(x, start)
  await page.mouse.down()
  for (let i = 1; i <= 15; i++) {
    await page.mouse.move(x, start + ((y - start) * i) / 15)
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
}

/** Picks an option from a select that's already open. */
const choose = (page: Page, name: string | RegExp) => page.getByRole('option', { name }).click()

/** A picture drawn in the page: left half red, right half blue. */
async function picture(page: Page, width: number, height: number): Promise<Buffer> {
  const url = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w!
      canvas.height = h!
      const c = canvas.getContext('2d')!
      c.fillStyle = '#b91c1c'
      c.fillRect(0, 0, w! / 2, h!)
      c.fillStyle = '#1d4ed8'
      c.fillRect(w! / 2, 0, w! / 2, h!)
      return canvas.toDataURL('image/png')
    },
    [width, height],
  )
  return Buffer.from(url.split(',')[1]!, 'base64')
}

/** A reading slide with a title and a "Reader" that changes each week. */
async function addReading(page: Page) {
  await tab(page, 'Left', 'Slides')
  await panel(page).getByRole('button', { name: 'Add slide' }).click()
  await slideName(page).fill('Reading')
  await tab(page, 'Right', 'Slide settings')
  await settings(page).getByRole('textbox', { name: 'Text', exact: true }).fill('Scripture reading')
  await settings(page).getByRole('button', { name: 'Text box', exact: true }).click()
  await settings(page).getByRole('textbox', { name: 'Box name' }).fill('Reader')
  await settings(page).getByRole('checkbox', { name: 'Changes each week' }).check()
  await settings(page).getByRole('textbox', { name: 'Prefix' }).fill('Read by')
  await settings(page).getByRole('textbox', { name: 'Text', exact: true }).fill('')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?sample')
  await expect(songs(page)).toHaveCount(4)
})

test('a slide opens in place of the lyrics, and details are filled in from the list', async ({
  page,
}) => {
  await addReading(page)
  await expect(page.getByRole('region', { name: 'Preview' })).toBeHidden()
  await expect(stage(page)).toContainText("Reader isn't filled in")
  await expect(stage(page)).not.toContainText('Read by')

  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Elder Thomas')
  await expect(stage(page)).toContainText('Read by Elder Thomas')
  // The same detail in Slide settings.
  await expect(settings(page).getByRole('textbox', { name: 'Text', exact: true })).toHaveValue(
    'Elder Thomas',
  )

  // Clear details, with Undo.
  await panel(page).getByRole('button', { name: 'Clear details' }).click()
  await expect(stage(page)).not.toContainText('Read by')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(stage(page)).toContainText('Read by Elder Thomas')

  // A song switches the lyrics, the preview and Song settings back.
  await tab(page, 'Left', 'Songs')
  await songs(page).nth(2).getByRole('button').first().click()
  await expect(page.getByRole('textbox', { name: 'Song' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible()
  await expect(page.locator('#panel-song-settings')).toBeVisible()
})

test('a box is dragged only once selected, jumps to the centre, and resizes', async ({ page }) => {
  await addReading(page)
  const box = stage(page).getByRole('button', { name: 'Text box: Text 1' })
  const area = (await stage(page).boundingBox())!
  const middle = async () => {
    const b = (await box.boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, width: b.width }
  }
  const dragBy = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
  }

  // Not selected: pressing it and moving does nothing but select it.
  const before = await middle()
  await dragBy(before.x, before.y, 0, 60)
  expect((await middle()).y).toBeCloseTo(before.y, 0)
  await box.click()
  await expect(box).toHaveAttribute('aria-pressed', 'true')

  // Narrower from the right edge, then near the centre: it jumps there.
  await dragBy(before.x + before.width / 2, before.y, -120, 0)
  const narrow = await middle()
  expect(narrow.width).toBeLessThan(before.width - 80)
  const centre = area.x + area.width / 2
  await dragBy(narrow.x, narrow.y, centre - narrow.x - 4, 60)
  const moved = await middle()
  expect(moved.x).toBeCloseTo(centre, 0)
  expect(moved.y).toBeGreaterThan(before.y + 40)
})

test('slides start below the line, and are dragged among the songs', async ({ page }) => {
  // A new slide isn't placed; nor is a duplicate.
  await addReading(page)
  await panel(page).getByRole('button', { name: 'More actions for Reading' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await tab(page, 'Left', 'Songs')
  await expect(songs(page).nth(4)).toHaveText('Reading')
  await expect(songs(page).nth(5)).toHaveText('Reading 2')
  const y = async (what: Locator) => (await what.boundingBox())!.y
  expect(await y(line(page))).toBeGreaterThan(await y(songs(page).nth(3)))
  expect(await y(line(page))).toBeLessThan(await y(songs(page).nth(4)))

  // Both dragged behind song 2, one after the other.
  for (const entry of [4, 5]) {
    const third = (await songs(page)
      .nth(entry - 2)
      .boundingBox())!
    await dragTo(page, entry, third.y + 2)
  }
  await expect(songs(page).nth(2)).toHaveText('Reading')
  await expect(songs(page).nth(3)).toHaveText('Reading 2')

  // Dragging swaps them, then takes the first to the start.
  const second = (await songs(page).nth(3).boundingBox())!
  await dragTo(page, 2, second.y + second.height * 0.9)
  await expect(songs(page).nth(2)).toHaveText('Reading 2')
  await expect(songs(page).nth(3)).toHaveText('Reading')
  await dragTo(page, 3, (await songs(page).nth(0).boundingBox())!.y + 2)
  await expect(songs(page).nth(0)).toHaveText('Reading')

  // Only the song moves, not the slide next to it.
  await songs(page).nth(2).getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name: 'Move down' }).click()
  await expect(songs(page).nth(2)).toHaveText('Reading 2')

  // Removing the song before a slide leaves the slide in its place; Undo puts it back.
  await songs(page).nth(1).getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await expect(songs(page).nth(1)).toHaveText('Reading 2')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(songs(page).nth(2)).toHaveText('Reading 2')

  // Kept after a refresh.
  await page.waitForTimeout(800)
  await page.goto('/')
  await expect(songs(page).nth(0)).toHaveText('Reading')
  await expect(songs(page).nth(2)).toHaveText('Reading 2')
})

test('the line places a slide after the last song, or takes it out', async ({ page }) => {
  await addReading(page)
  await tab(page, 'Left', 'Songs')
  const y = async (what: Locator) => (await what.boundingBox())!.y
  const isPlaced = () =>
    expect.poll(async () => (await y(songs(page).nth(4))) < (await y(line(page))))
  const move = async (entry: number, to: 'Move up' | 'Move down') => {
    await songs(page)
      .nth(entry)
      .getByRole('button', { name: /^More actions/ })
      .click()
    await page.getByRole('menuitem', { name: to }).click()
  }
  await isPlaced().toBe(false)
  await dragTo(page, 4, (await y(line(page))) + 2)
  await isPlaced().toBe(true)
  await expect(page.locator('#panel-songs')).toContainText('Drag a slide here')

  await move(4, 'Move down')
  await isPlaced().toBe(false)
  await move(4, 'Move up')
  await isPlaced().toBe(true)

  // Dragged back below.
  const below = (await line(page).boundingBox())!
  await dragTo(page, 4, below.y + below.height + 30)
  await isPlaced().toBe(false)

  // A song can't go below the line.
  const reading = (await songs(page).nth(4).boundingBox())!
  await dragTo(page, 3, reading.y + reading.height + 10)
  await expect(songs(page).nth(3)).toContainText('Holy, Holy, Holy')
  await songs(page)
    .nth(3)
    .getByRole('button', { name: /^More actions/ })
    .click()
  await expect(page.getByRole('menuitem', { name: 'Move down' })).toBeDisabled()
})

test('a hidden slide stays on its card, and comes back where it was', async ({ page }) => {
  await addReading(page)
  await tab(page, 'Left', 'Songs')
  await dragTo(page, 4, (await songs(page).nth(1).boundingBox())!.y + 2)
  await expect(songs(page).nth(1)).toHaveText('Reading')

  await tab(page, 'Left', 'Slides')
  await toggle(page, 'Hide Reading')
  await expect(panel(page).getByRole('listitem')).toContainText('Hidden')
  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Priya')
  await tab(page, 'Left', 'Songs')
  await expect(songs(page)).toHaveCount(4)
  await tab(page, 'Left', 'Slides')
  await toggle(page, 'Show Reading')
  await tab(page, 'Left', 'Songs')
  await expect(songs(page).nth(1)).toHaveText('Reading')

  // Hidden from the Songs list, with Undo.
  await songs(page).nth(1).getByRole('button', { name: 'More actions for Reading' }).click()
  await page.getByRole('menuitem', { name: 'Hide' }).click()
  await expect(songs(page)).toHaveCount(4)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(songs(page).nth(1)).toHaveText('Reading')
})

test('a box grows with its text, and shrinks back', async ({ page }) => {
  await addReading(page)
  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Priya')
  const box = stage(page).getByRole('button', { name: 'Text box: Reader' })
  const text = stage(page).getByText('Priya')
  const before = (await box.boundingBox())!
  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Priya\n\n\n\nHello')
  const after = (await box.boundingBox())!
  expect(after.height).toBeGreaterThan(before.height * 1.5)
  // All of the text is inside it, however the box is drawn.
  for (const line of [text, stage(page).getByText('Hello')]) {
    const l = (await line.boundingBox())!
    expect(l.y).toBeGreaterThanOrEqual(after.y - 1)
    expect(l.y + l.height).toBeLessThanOrEqual(after.y + after.height + 1)
  }
  await expect(stage(page)).not.toContainText('May not fit')

  // It can't be dragged smaller than its text.
  await page.mouse.move(after.x + after.width / 2, after.y + after.height)
  await page.mouse.down()
  await page.mouse.move(after.x + after.width / 2, after.y + 20, { steps: 5 })
  await page.mouse.up()
  expect((await box.boundingBox())!.height).toBeCloseTo(after.height, 0)
  expect((await box.boundingBox())!.y).toBeCloseTo(after.y, 0)

  // Picked by name, as the taller box now covers part of it.
  await settings(page).getByRole('button', { name: 'Text 1', exact: true }).click()
  const title = stage(page).getByRole('button', { name: 'Text box: Text 1' })
  const short = (await title.boundingBox())!
  const typed = settings(page).getByRole('textbox', { name: 'Text', exact: true })
  await typed.fill('One\nTwo\nThree')
  expect((await title.boundingBox())!.height).toBeGreaterThan(short.height + 10)
  await typed.fill('One')
  expect((await title.boundingBox())!.height).toBeCloseTo(short.height, 0)
})

test('a song added with an unplaced slide open goes after the last song', async ({ page }) => {
  await addReading(page)
  await tab(page, 'Left', 'Songs')
  await page.getByRole('button', { name: 'Add song' }).click()
  await expect(songs(page)).toHaveCount(6)
  await expect(songs(page).nth(5)).toHaveText('Reading')
})

test('Enter goes through what changes each week, on every slide', async ({ page }) => {
  await addReading(page)
  await panel(page).getByRole('button', { name: 'More actions for Reading' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  const field = (name: string) => panel(page).getByRole('textbox', { name, exact: true })
  // Not the title, which stays the same.
  await expect(panel(page).getByRole('textbox')).toHaveCount(2)

  await field('Reading: Reader').click()
  await page.keyboard.type('Elder Thomas')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('Priya')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Samuel')
  await expect(field('Reading: Reader')).toHaveValue('Elder Thomas\nPriya')
  await expect(field('Reading 2: Reader')).toHaveValue('Samuel')
  await expect(slideName(page)).toHaveValue('Reading 2')
})

test('the background image is made smaller or larger, and moved', async ({ page }) => {
  await addReading(page)
  await settings(page)
    .locator('input[type=file]')
    .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await picture(page, 800, 800) })
  const image = stage(page).locator('img')
  await expect(image).toBeVisible()
  const area = (await stage(page).boundingBox())!
  const place = async () => (await image.boundingBox())!
  expect((await place()).width).toBeCloseTo(area.width, 0)

  await page.getByRole('button', { name: 'Whole image' }).click()
  expect((await place()).height).toBeCloseTo(area.height, 0)
  expect((await place()).x).toBeCloseTo(area.x + (area.width - area.height) / 2, 0)

  // Dragged to the left edge.
  await page.mouse.move(area.x + area.width / 2, area.y + 5)
  await page.mouse.down()
  await page.mouse.move(area.x - 100, area.y + 5, { steps: 5 })
  await page.mouse.up()
  expect((await place()).x).toBeCloseTo(area.x, 0)

  await page.getByRole('slider', { name: 'Image size' }).press('End')
  expect((await place()).width).toBeCloseTo(area.width * 3, 0)
  await page.getByRole('button', { name: 'Fill slide' }).click()
  expect((await place()).width).toBeCloseTo(area.width, 0)
})

test('a preset keeps the design, and brings it to a new presentation', async ({ page }) => {
  await addReading(page)
  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Elder Thomas')
  await settings(page).getByRole('button', { name: 'Save as new preset…' }).click()
  await page.getByRole('textbox', { name: 'Preset name' }).fill('Evening')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(page)).toContainText('from preset “Evening”')
  await expect(settings(page).getByRole('button', { name: 'Update preset' })).toBeDisabled()

  // A change here, then back to the preset; the detail stays.
  await slideName(page).fill('Psalm')
  await settings(page).getByRole('button', { name: 'Reset to preset' }).click()
  await expect(slideName(page)).toHaveValue('Reading')
  await expect(stage(page)).toContainText('Read by Elder Thomas')

  // Update saves a duplicate too.
  await panel(page).getByRole('button', { name: 'More actions for Reading' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await expect(slideName(page)).toHaveValue('Reading 2')
  await settings(page).getByRole('button', { name: 'Update preset' }).click()

  await tab(page, 'Left', 'Presentations')
  await page.getByRole('button', { name: 'New presentation' }).click()
  // An empty song, then both slides.
  await tab(page, 'Left', 'Songs')
  await expect(songs(page)).toHaveCount(3)
  await expect(songs(page).nth(2)).toHaveText('Reading 2')
  await tab(page, 'Left', 'Slides')
  await expect(panel(page).getByRole('textbox', { name: 'Reading: Reader' })).toHaveValue('')

  // The app defaults have no slides; Undo brings these back, filled in.
  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Priya')
  await tab(page, 'Right', 'Presentation settings')
  await page.getByRole('combobox', { name: 'Preset' }).click()
  await choose(page, 'App defaults')
  await expect(panel(page)).toContainText('No slides yet')
  // The notice about the reset may still be up.
  await page
    .getByRole('listitem')
    .filter({ hasText: 'slides replaced' })
    .getByRole('button', { name: 'Undo' })
    .click()
  await expect(panel(page).getByRole('textbox', { name: 'Reading: Reader' })).toHaveValue('Priya')
})

test('Clear songs and details gets ready for the next service', async ({ page }) => {
  await addReading(page)
  await panel(page).getByRole('textbox', { name: 'Reading: Reader' }).fill('Elder Thomas')
  await tab(page, 'Left', 'Presentations')
  const actions = page.locator('#panel-presentations').getByRole('button', { name: /^More/ })
  await actions.first().click()
  await page.getByRole('menuitem', { name: 'Clear songs and details' }).click()
  await tab(page, 'Left', 'Slides')
  await expect(panel(page).getByRole('textbox', { name: 'Reading: Reader' })).toHaveValue('')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Reading: Reader' })).toHaveValue(
    'Elder Thomas',
  )
  await tab(page, 'Left', 'Songs')
  await expect(songs(page)).toHaveCount(5)
})

test('exports slides with their image, and says what’s left out', async ({ page }) => {
  await addReading(page)
  await settings(page)
    .locator('input[type=file]')
    .setInputFiles({
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: await picture(page, 3000, 1000),
    })
  await expect(settings(page).getByRole('button', { name: 'Change…' })).toBeVisible()
  await expect(stage(page).locator('img')).toBeVisible()

  // The image is wider than the slide: dragging it right shows its left side.
  const area = (await stage(page).boundingBox())!
  await page.mouse.click(area.x + 5, area.y + 5)
  await page.mouse.move(area.x + 5, area.y + 5)
  await page.mouse.down()
  await page.mouse.move(area.x + area.width + 400, area.y + 5, { steps: 5 })
  await page.mouse.up()

  await toggle(page, 'Hide Reading')
  const dialog = page.getByRole('dialog', { name: /^Export/ })
  await page.getByRole('button', { name: 'Export PPT' }).click()
  const row = dialog.getByRole('listitem').filter({ hasText: 'Reading' })
  await expect(row).toContainText('Left out: hidden')
  await row.getByRole('button', { name: 'Go to slide' }).click()
  await expect(slideName(page)).toHaveValue('Reading')

  // Not placed: exported at the end.
  await toggle(page, 'Show Reading')
  await page.getByRole('button', { name: 'Export PPT' }).click()
  await expect(dialog.getByRole('listitem').last()).toContainText('Reading')
  await expect(dialog.getByRole('listitem').last()).not.toContainText('Left out')
  await page.keyboard.press('Escape')

  await tab(page, 'Left', 'Songs')
  await dragTo(page, 4, (await songs(page).nth(0).boundingBox())!.y + 2)
  await expect(songs(page).nth(0)).toHaveText('Reading')
  await page.getByRole('button', { name: 'Export PPT' }).click()
  await expect(dialog.getByRole('listitem').first()).toContainText("Reader isn't filled in")

  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: /^Export/ }).click()
  const parts = unzipSync(new Uint8Array(readFileSync(await (await download).path())))
  expect(Object.keys(parts).filter((n) => n.startsWith('ppt/media/'))).toEqual([
    'ppt/media/image1.jpeg',
  ])
  const slide = strFromU8(parts['ppt/slides/slide2.xml']!)
  expect(slide).toContain('Scripture reading')
  expect(slide).not.toContain('Read by')
  // Cropped on the right only.
  expect(slide).toMatch(/<a:srcRect r="\d+"\/>/)

  // Off: only the songs.
  await page.getByRole('button', { name: 'Export PPT' }).click()
  await dialog.getByRole('checkbox', { name: 'Export slides with PPT' }).uncheck()
  await expect(dialog.getByRole('listitem')).toHaveCount(4)
})

test('a preset file carries its slides and images', async ({ page }) => {
  await addReading(page)
  await settings(page)
    .locator('input[type=file]')
    .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await picture(page, 960, 540) })
  await expect(stage(page).locator('img')).toBeVisible()
  await settings(page).getByRole('button', { name: 'Save as new preset…' }).click()
  await page.getByRole('textbox', { name: 'Preset name' }).fill('Evening')
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const manage = async (p: Page) => {
    await p.getByRole('combobox', { name: 'Preset', exact: true }).click()
    await choose(p, 'Manage presets…')
  }
  await tab(page, 'Right', 'Presentation settings')
  await manage(page)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export Evening' }).click()
  const file = readFileSync(await (await download).path())

  // Another device: nothing of the first one's storage.
  const other = await (await page.context().browser()!.newContext()).newPage()
  await other.goto('/')
  await tab(other, 'Right', 'Presentation settings')
  await manage(other)
  await other
    .locator('input[type=file]')
    .setInputFiles({ name: 'Evening.json', mimeType: 'application/json', buffer: file })
  await expect(other.getByText('Imported “Evening”.')).toBeVisible()
  await other.getByRole('button', { name: 'Done' }).click()
  await other.getByRole('combobox', { name: 'Preset', exact: true }).click()
  await choose(other, 'Evening')
  await tab(other, 'Left', 'Slides')
  await panel(other).getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(stage(other)).toContainText('Scripture reading')
  await expect(stage(other).locator('img')).toBeVisible()
  await other.context().close()
})

test('a file that isn’t an image is refused with a message', async ({ page }) => {
  await addReading(page)
  await settings(page)
    .locator('input[type=file]')
    .setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
  await expect(settings(page).getByRole('alert')).toContainText("couldn't be read")
})
