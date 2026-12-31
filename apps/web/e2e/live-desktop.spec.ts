import { expect, test, type Page } from '@playwright/test'

// Presenting from the editor (docs/features/live-display.md). Headless Chromium
// has one screen, so the slides go to a window without a chosen screen.
const bar = (page: Page) => page.getByRole('region', { name: 'Live display' })
const slideOn = (display: Page) => display.getByTestId('shown-slide').last()

async function openDialog(page: Page) {
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Present' })).toBeVisible()
}
async function present(page: Page): Promise<Page> {
  await openDialog(page)
  await page.getByRole('radio', { name: /window I'll drag/ }).click()
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Start presenting' }).click()
  const display = await popup
  await expect(bar(page).getByRole('button', { name: 'Full screen' })).toBeVisible()
  await bar(page).getByRole('button', { name: 'Editor' }).click()
  return display
}
/** Shows Amazing Grace from the song list. */
async function presentAmazingGrace(page: Page, display: Page) {
  await page
    .locator('#panel-songs')
    .getByRole('button', { name: /Amazing Grace/ })
    .dblclick()
  await expect(slideOn(display)).toContainText('Amazing Grace')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?sample')
  await expect(page.getByRole('textbox', { name: 'Song' })).toBeVisible()
})

test('shows slides in the display window, from the bar, the keys and double-clicks', async ({
  page,
}) => {
  const display = await present(page)
  await presentAmazingGrace(page, display)
  await expect(bar(page)).toContainText('Amazing Grace · Title')

  await page.keyboard.press('PageDown')
  await expect(slideOn(display)).toContainText('How sweet the sound')
  await expect(page.locator('figure').nth(1)).toContainText('On screen')
  await bar(page).getByRole('button', { name: 'Previous slide' }).click()
  await expect(bar(page)).toContainText('Amazing Grace · Title')

  await page.locator('figure').nth(2).dblclick()
  await expect(page.locator('figure').nth(2)).toContainText('On screen')
  // Keys pressed in the display window work too: it may have the focus.
  await display.keyboard.press('ArrowLeft')
  await expect(page.locator('figure').nth(1)).toContainText('On screen')

  const closed = display.waitForEvent('close')
  await bar(page).getByRole('button', { name: 'Stop' }).click()
  await closed
  await expect(bar(page)).toBeHidden()
})

test('black stays on for the next slide; cleared text comes back', async ({ page }) => {
  const display = await present(page)
  await presentAmazingGrace(page, display)
  await page.keyboard.press('b')
  await expect(display.getByTestId('shown-slide')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(bar(page)).toContainText('1 / ')
  await expect(display.getByTestId('shown-slide')).toHaveCount(0)
  await page.keyboard.press('b')
  await expect(slideOn(display)).toContainText('How sweet the sound')

  await bar(page).getByRole('button', { name: 'Clear text' }).click()
  await expect(slideOn(display)).toHaveText('')
  await page.keyboard.press('ArrowRight')
  await expect(slideOn(display)).not.toHaveText('')
})

test('typing changes nothing on screen until Update display', async ({ page }) => {
  const display = await present(page)
  await presentAmazingGrace(page, display)
  const update = bar(page).getByRole('button', { name: 'Update display' })
  await expect(update).toBeDisabled()

  const title = page.getByRole('textbox', { name: 'Song' })
  await title.click()
  await title.press('End')
  // B and the arrow keys are only typing here.
  await title.pressSequentially(' b')
  await title.press('ArrowLeft')
  await expect(update).toBeEnabled()
  await expect(slideOn(display)).not.toContainText('Amazing Grace b')
  await expect(bar(page)).toContainText('· Title')
  await update.click()
  await expect(slideOn(display)).toContainText('Amazing Grace b')
  await expect(update).toBeDisabled()

  // Esc leaves the text box, and the keys work again.
  await title.click()
  await title.press('Escape')
  await page.keyboard.press('ArrowRight')
  await expect(bar(page)).toContainText('1 / ')
})

test('goes full-screen from the bar, and either window can reload', async ({ page }) => {
  const display = await present(page)
  await presentAmazingGrace(page, display)
  await bar(page).getByRole('button', { name: 'Full screen' }).click()
  await expect(bar(page).getByRole('button', { name: 'Full screen' })).toBeHidden()
  expect(await display.evaluate(() => document.fullscreenElement !== null)).toBe(true)

  await display.reload()
  await expect(slideOn(display)).toContainText('Amazing Grace')

  await page.reload()
  await expect(bar(page)).toContainText('Amazing Grace · Title')
  await expect(slideOn(display)).toContainText('Amazing Grace')
  await page.keyboard.press('ArrowRight')
  await expect(slideOn(display)).toContainText('How sweet the sound')
  // The reloaded tab can still reach the window.
  await bar(page).getByRole('button', { name: 'Full screen' }).click()
  await expect(bar(page).getByRole('button', { name: 'Full screen' })).toBeHidden()
})

test('a chosen screen: the next key press makes the window full-screen', async ({ page }) => {
  // Headless Chromium has one screen, so a second one is made up.
  await page.addInitScript(() => {
    const one = { label: 'Laptop', left: 0, top: 0, width: 1280, height: 800, isPrimary: true }
    const two = { ...one, label: 'Projector', left: 1280, isPrimary: false }
    Object.defineProperty(Screen.prototype, 'isExtended', { get: () => true })
    Object.assign(window, {
      getScreenDetails: () => Promise.resolve({ screens: [one, two], currentScreen: one }),
    })
  })
  await page.reload()
  await openDialog(page)
  await expect(page.getByRole('radio', { name: 'Projector · 1280 × 800' })).toBeChecked()
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Start presenting' }).click()
  const display = await popup
  await expect(bar(page).getByRole('button', { name: 'Full screen' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(bar(page).getByRole('button', { name: 'Full screen' })).toBeHidden()
  expect(await display.evaluate(() => document.fullscreenElement !== null)).toBe(true)
  await expect(slideOn(display)).not.toHaveText('')
})

test('says when the display window is closed, and opens it again', async ({ page }) => {
  const display = await present(page)
  await presentAmazingGrace(page, display)
  await display.close({ runBeforeUnload: true })
  await expect(bar(page)).toContainText('The display window is closed.')
  const popup = page.waitForEvent('popup')
  await bar(page).getByRole('button', { name: 'Open it again' }).click()
  await expect(slideOn(await popup)).toContainText('Amazing Grace')
})

test('one screen: full-screen here, with the keys, until it’s left', async ({ page }) => {
  await openDialog(page)
  await page.getByRole('radio', { name: 'This screen only' }).click()
  await page.getByRole('button', { name: 'Start presenting' }).click()
  const screen = page.getByTestId('one-screen')
  await expect(screen).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect(screen.getByTestId('shown-slide').last()).not.toHaveText('')
  await page.evaluate(() => document.exitFullscreen())
  await expect(screen).toBeHidden()
  await expect(page.getByRole('button', { name: 'Present', exact: true })).toBeVisible()
})

test('asks before switching presentation, and keeps the slide until another is shown', async ({
  page,
}) => {
  const display = await present(page)
  await presentAmazingGrace(page, display)
  await page
    .getByRole('navigation', { name: 'Left panels' })
    .getByRole('button', { name: 'Presentations' })
    .click()
  await page.getByRole('button', { name: 'New presentation' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Switch' }).click()
  await expect(page.getByRole('textbox', { name: 'Song' })).toHaveValue('')
  await expect(slideOn(display)).toContainText('Amazing Grace')
  await expect(bar(page)).toContainText('Amazing Grace · Title')
})
