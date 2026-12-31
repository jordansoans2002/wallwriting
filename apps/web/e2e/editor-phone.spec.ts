import { expect, test } from '@playwright/test'

// Smoke tests for the editor on a phone: the side panels live in drawers
// (docs/tech/ui.md#phone-and-small-tablet).
test.beforeEach(async ({ page }) => {
  await page.goto('/?sample')
  await expect(page.getByRole('textbox', { name: 'Song' })).toBeVisible()
})

test('fills the screen without scrolling', async ({ page }) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test('lyrics show one version at a time with tabs', async ({ page }) => {
  const second = page.getByRole('tab', { name: /2nd/ })
  await expect(page.getByRole('tab', { name: /1st/ })).toHaveAttribute('aria-selected', 'true')
  await second.tap()
  await expect(second).toHaveAttribute('aria-selected', 'true')
})

test('the songs drawer picks a song and closes', async ({ page }) => {
  await page.getByRole('button', { name: 'Presentations, songs and slides' }).tap()
  const drawer = page.getByRole('dialog')
  await expect(drawer.getByRole('tab', { name: 'Songs' })).toHaveAttribute('aria-selected', 'true')

  await drawer.getByRole('button', { name: /Amazing Grace/ }).tap()
  await expect(drawer).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Song' })).toHaveValue('Amazing Grace')
})

test('the settings drawer opens on song settings and switches tabs', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings and details' }).tap()
  const drawer = page.getByRole('dialog')
  await expect(drawer.getByRole('tab', { name: 'Song' })).toHaveAttribute('aria-selected', 'true')

  await drawer.getByRole('tab', { name: 'Presentation' }).tap()
  await expect(drawer.getByRole('tab', { name: 'Presentation' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await drawer.getByRole('button', { name: 'Close' }).tap()
  await expect(drawer).toBeHidden()
})

test('the preview minimises and comes back', async ({ page }) => {
  const preview = page.getByRole('region', { name: 'Preview' })
  await expect(preview.locator('figure').first()).toBeVisible()
  await preview.getByRole('button', { name: 'Minimise preview' }).tap()
  await expect(page.locator('figure')).toHaveCount(0)
  await preview.getByRole('button', { name: 'Audience' }).tap()
  await expect(preview.locator('figure').first()).toBeVisible()
})

test('the top bar shows the presentation name; Library is in the ☰ drawer', async ({ page }) => {
  const name = page.getByRole('textbox', { name: 'Presentation name' })
  await expect(name).toHaveAttribute('placeholder', /ಯೇಸು ನನ್ನ ಬೆಳಕು/)
  await name.fill('Youth night')
  await expect(page).toHaveTitle(/^Youth night/)

  await page.getByRole('button', { name: 'Presentations, songs and slides' }).tap()
  const drawer = page.getByRole('dialog')
  await expect(drawer.getByRole('button', { name: /App library/ })).toBeVisible()
  await drawer.getByRole('tab', { name: 'Presentations' }).tap()
  await expect(drawer.getByText('Youth night')).toBeVisible()
})

test('exports a PPT from the top bar', async ({ page }) => {
  await page.getByRole('button', { name: 'Export', exact: true }).tap()
  const dialog = page.getByRole('dialog', { name: 'Export PPT' })
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: /^Export/ }).tap()
  expect((await download).suggestedFilename()).toBe('Lyrics.pptx')
})

test('songs are reordered by touch in the drawer', async ({ page }) => {
  await page.getByRole('button', { name: 'Presentations, songs and slides' }).tap()
  const songs = page.getByRole('dialog').getByRole('listitem')
  await expect(songs).toHaveCount(4)
  // Let the drawer finish sliding in before measuring.
  await page.waitForTimeout(500)
  const from = (await songs.nth(0).locator('.drag-handle').boundingBox())!
  const to = (await songs.nth(1).boundingBox())!
  const x = from.x + from.width / 2
  const start = from.y + from.height / 2
  const end = to.y + to.height * 0.8

  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] })
  await touch('touchStart', start)
  for (let i = 1; i <= 15; i++) {
    await touch('touchMove', start + ((end - start) * i) / 15)
    await page.waitForTimeout(20)
  }
  await touch('touchEnd')

  await expect(songs.nth(0)).toContainText('यीशु मेरा चरवाहा')
  await expect(songs.nth(1)).toContainText('ಯೇಸು ನನ್ನ ಬೆಳಕು')
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('tapping a slide shows its lines in both versions, the hidden one when opened', async ({
  page,
}) => {
  const slide = page.getByRole('region', { name: 'Preview' }).locator('figure').nth(6)
  await slide.tap()
  await expect(slide).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.cm-lyrics-highlight', { hasText: 'ಆತನ ಪ್ರೀತಿ' })).toBeInViewport()

  await page.getByRole('tab', { name: /2nd/ }).tap()
  const second = page.locator('.cm-lyrics-highlight', { hasText: 'His love is boundless' })
  await expect(second).toBeInViewport({ ratio: 1 })
})
