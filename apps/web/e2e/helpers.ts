import { expect, type Locator, type Page } from '@playwright/test'

/** Opens or closes a side panel with its edge tab. */
export async function tab(page: Page, side: 'Left' | 'Right', name: string) {
  await page
    .getByRole('navigation', { name: `${side} panels` })
    .getByRole('button', { name, exact: true })
    .click()
}

/** Drags a list entry by its handle to a height on the page. */
export async function dragTo(page: Page, entry: Locator, y: number) {
  const from = (await entry.locator('.drag-handle').boundingBox())!
  const x = from.x + from.width / 2
  const start = from.y + from.height / 2
  await page.mouse.move(x, start)
  await page.mouse.down()
  // At a person's speed: moves during the list's 150 ms animation are ignored.
  for (let i = 1; i <= 15; i++) {
    await page.mouse.move(x, start + ((y - start) * i) / 15)
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
}

/** Adds a slide called "Reading", with a "Reader" that changes each week and isn't filled in. */
export async function addReading(page: Page) {
  await tab(page, 'Left', 'Slides')
  await page.locator('#panel-slides').getByRole('button', { name: 'Add slide' }).click()
  await page.getByRole('textbox', { name: /^Slide name/ }).fill('Reading')
  await tab(page, 'Right', 'Slide settings')
  const settings = page.locator('#panel-slide-settings')
  await settings.getByRole('textbox', { name: 'Text', exact: true }).fill('Scripture reading')
  await settings.getByRole('button', { name: 'Text box', exact: true }).click()
  await settings.getByRole('textbox', { name: 'Box name' }).fill('Reader')
  await settings.getByRole('checkbox', { name: 'Changes each week' }).check()
  await settings.getByRole('textbox', { name: 'Prefix' }).fill('Read by')
  await settings.getByRole('textbox', { name: 'Text', exact: true }).fill('')
}

// Presenting
const presentDialog = (page: Page) => page.getByRole('dialog', { name: 'Present' })

/** The slide on the display window: the last one, while it fades in over the one before. */
export const slideOn = (display: Page) => display.getByTestId('shown-slide').last()

export async function openPresentDialog(page: Page) {
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await expect(presentDialog(page)).toBeVisible()
}

/** Presses Start presenting, and returns the display window. */
export async function startPresenting(page: Page): Promise<Page> {
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Start presenting' }).click()
  const display = await popup
  // Until the dialog has closed it has the focus, and the slide keys do nothing.
  await expect(presentDialog(page)).toBeHidden()
  return display
}

/** Presents in a window without a chosen screen: headless Chromium has only one. */
export async function presentInWindow(page: Page): Promise<Page> {
  await openPresentDialog(page)
  await page.getByRole('radio', { name: /window I'll drag/ }).click()
  return startPresenting(page)
}
