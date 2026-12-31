import { expect, test, type Page } from '@playwright/test'
import { dragTo } from './helpers'

// Reordering songs (docs/features/presentations.md#building-the-presentation).
const songs = (page: Page) => page.locator('#panel-songs').getByRole('listitem')
const KANNADA = 'ಯೇಸು ನನ್ನ ಬೆಳಕು'
const HINDI = 'यीशु मेरा चरवाहा'

test.beforeEach(async ({ page }) => {
  await page.goto('/?sample')
  await expect(songs(page)).toHaveCount(4)
})

test('dragging the handle moves a song, and a refresh keeps the order', async ({ page }) => {
  const third = (await songs(page).nth(2).boundingBox())!
  await dragTo(page, songs(page).nth(0), third.y + third.height * 0.75)

  const order = [HINDI, 'Amazing Grace', KANNADA, 'Holy, Holy, Holy'].map(
    (title, i) => new RegExp(`${i + 1}\\. ${title}`),
  )
  await expect(songs(page)).toHaveText(order)
  // The song being edited stays selected.
  await expect(page.getByRole('textbox', { name: 'Song' })).toHaveValue(KANNADA)

  await page.waitForTimeout(800)
  await page.goto('/')
  await expect(songs(page)).toHaveText(order)
})

test('Move up and Move down work from the keyboard', async ({ page }) => {
  const menu = (i: number) => songs(page).nth(i).getByRole('button', { name: 'More actions' })
  await menu(0).press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Move up' })).toBeDisabled()
  await page.getByRole('menuitem', { name: 'Move down' }).press('Enter')
  await expect(songs(page).nth(0)).toContainText(HINDI)
  await expect(songs(page).nth(1)).toContainText(KANNADA)

  await menu(3).press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Move down' })).toBeDisabled()
  await page.getByRole('menuitem', { name: 'Move up' }).press('Enter')
  await expect(songs(page).nth(2)).toContainText('Holy, Holy, Holy')
})
