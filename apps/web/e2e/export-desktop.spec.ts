import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'

// Exporting the audience PPT (docs/features/export.md).
test.beforeEach(async ({ page }) => {
  await page.goto('/?sample')
  await expect(page.getByRole('textbox', { name: 'Song' })).toBeVisible()
})

const dialog = (page: Page) => page.getByRole('dialog', { name: /^Export/ })

/** Presses the export button and returns the downloaded file's name and parts. */
async function exported(page: Page) {
  const download = page.waitForEvent('download')
  await dialog(page)
    .getByRole('button', { name: /^Export/ })
    .click()
  const file = await download
  const parts = unzipSync(new Uint8Array(readFileSync(await file.path())))
  const names = Object.keys(parts)
  return {
    name: file.suggestedFilename(),
    slides: names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length,
    fonts: names.filter((n) => n.endsWith('.fntdata')).length,
    presentation: strFromU8(parts['ppt/presentation.xml']!),
  }
}

test('exports the whole presentation, named after it', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Presentation name' }).fill('Sunday: morning')
  await page.getByRole('button', { name: 'Export PPT' }).click()

  const songs = dialog(page).getByRole('list', { name: 'Songs in the PPT' })
  await expect(songs.getByRole('listitem')).toHaveCount(4)
  await expect(songs.getByRole('listitem').first()).toContainText('Kannada + English (meaning)')
  await expect(dialog(page).getByRole('textbox', { name: 'File name' })).toHaveValue(
    'Sunday- morning',
  )

  const ppt = await exported(page)
  expect(ppt.name).toBe('Sunday- morning.pptx')
  expect(ppt.presentation.match(/<p14:section /g)).toHaveLength(4)
  expect(ppt.presentation).toContain('typeface="Noto Sans Kannada"')
  expect(ppt.fonts).toBeGreaterThan(1)
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByText('Exported “Sunday- morning.pptx”', { exact: true })).toBeVisible()
})

test('exports one song, without blank slides', async ({ page }) => {
  await page
    .locator('#panel-songs')
    .getByRole('listitem')
    .filter({ hasText: 'Holy, Holy, Holy' })
    .getByRole('button', { name: 'More actions' })
    .click()
  await page.getByRole('menuitem', { name: 'Export this song' }).click()
  await expect(dialog(page).getByRole('listitem')).toHaveCount(1)
  await expect(dialog(page).getByRole('listitem')).toContainText('3 slides')

  const ppt = await exported(page)
  expect(ppt.name).toBe('Holy, Holy, Holy.pptx')
  expect(ppt.slides).toBe(3)
})

test('shows warnings and songs left out, and exports anyway', async ({ page }) => {
  await page.getByRole('button', { name: 'Add song' }).click()
  await page.getByRole('button', { name: 'Export PPT' }).click()
  const left = dialog(page).getByRole('listitem').filter({ hasText: 'Untitled song' })
  await expect(left).toContainText('Left out: nothing to show.')
  await expect(dialog(page).getByRole('button', { name: 'Export anyway' })).toBeEnabled()
  const name = dialog(page).getByRole('textbox', { name: 'File name' })
  await expect(name).toHaveValue('Lyrics')
  await name.fill('')
  await expect(dialog(page).getByText('The file needs a name.')).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'Export anyway' })).toBeDisabled()
})

test('says so when a font can’t be loaded, and stays open', async ({ page }) => {
  await page.getByRole('button', { name: 'Export PPT' }).click()
  await expect(dialog(page)).toBeVisible()
  await page.route('**/fonts/**/*.ttf', (route) => route.abort())
  await dialog(page)
    .getByRole('button', { name: /^Export/ })
    .click()
  await expect(dialog(page).getByText("The PPT couldn't be made.")).toBeVisible()
})

test('a blank presentation has nothing to export', async ({ page }) => {
  await page
    .getByRole('navigation', { name: 'Left panels' })
    .getByRole('button', { name: 'Presentations' })
    .click()
  await page.getByRole('button', { name: 'New presentation' }).click()
  await expect(page.getByRole('button', { name: 'Export PPT' })).toBeDisabled()
})
