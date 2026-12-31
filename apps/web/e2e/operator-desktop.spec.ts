import { expect, test, type Page } from '@playwright/test'

// The operator view (docs/features/live-display.md#operator-view), and service
// slides while presenting (docs/features/service-slides.md#showing-them).
const view = (page: Page) => page.getByRole('region', { name: 'Operator view' })
const all = (page: Page) => page.getByRole('region', { name: 'All slides' })
const current = (page: Page) => page.getByTestId('operator-current')
const previous = (page: Page) => page.getByTestId('operator-previous')
const next = (page: Page) => page.getByTestId('operator-next')
const bar = (page: Page) => page.getByRole('region', { name: 'Live display' })
const slides = (page: Page) => page.getByRole('region', { name: 'Slides', exact: true })
const songs = (page: Page) => page.locator('#panel-songs')
/** Without the Slides section below it. */
const songList = (page: Page) => songs(page).getByRole('list', { name: 'Songs' })
const slideOn = (display: Page) => display.getByTestId('shown-slide').last()

async function present(page: Page): Promise<Page> {
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await page.getByRole('radio', { name: /window I'll drag/ }).click()
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Start presenting' }).click()
  const display = await popup
  // Presenting starts here.
  await expect(view(page)).toBeVisible()
  return display
}
/** A "Reading" slide, with a "Reader" that isn't filled in. */
async function addReading(page: Page) {
  const tab = (side: string, name: string) =>
    page
      .getByRole('navigation', { name: `${side} panels` })
      .getByRole('button', { name, exact: true })
      .click()
  await tab('Left', 'Slides')
  await page.locator('#panel-slides').getByRole('button', { name: 'Add slide' }).click()
  await page.getByRole('textbox', { name: /^Slide name/ }).fill('Reading')
  await tab('Right', 'Slide settings')
  const settings = page.locator('#panel-slide-settings')
  await settings.getByRole('textbox', { name: 'Text', exact: true }).fill('Scripture reading')
  await settings.getByRole('button', { name: 'Text box', exact: true }).click()
  await settings.getByRole('textbox', { name: 'Box name' }).fill('Reader')
  await settings.getByRole('checkbox', { name: 'Changes each week' }).check()
  await settings.getByRole('textbox', { name: 'Prefix' }).fill('Read by')
  await settings.getByRole('textbox', { name: 'Text', exact: true }).fill('')
  await tab('Right', 'Slide settings')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?sample')
  await expect(page.getByRole('textbox', { name: 'Song' })).toBeVisible()
})

test('shows the slide on screen, those before and after it, and every song’s slides', async ({
  page,
}) => {
  const display = await present(page)
  await expect(all(page).getByRole('heading')).toHaveCount(4)
  await expect(previous(page)).toContainText('Previous · The start')

  // Songs are added in the editor.
  await expect(songs(page).getByRole('button', { name: 'Add song' })).toBeHidden()

  // A song scrolls to its slides, and the display stays as it was.
  await songs(page)
    .getByRole('button', { name: /Holy, Holy, Holy/ })
    .click()
  await expect(all(page).getByRole('heading', { name: '4. Holy, Holy, Holy' })).toBeInViewport()
  await expect(current(page)).not.toContainText('Holy')
  // One click on a slide shows it.
  const grace = all(page).getByRole('region', { name: '3. Amazing Grace' })
  await grace.locator('figure').first().click()
  await expect(current(page)).toContainText('On screen · Amazing Grace · Title')
  await expect(next(page)).toContainText('How sweet the sound')
  await expect(slideOn(display)).toContainText('Amazing Grace')

  await grace.locator('figure').nth(2).click()
  await expect(slideOn(display)).toContainText('grace that taught my heart')
  await expect(previous(page)).toContainText('How sweet the sound')
  await expect(grace.locator('figure').nth(2)).toContainText('On screen')

  // So are the slides before and after it.
  await previous(page).click()
  await expect(slideOn(display)).toContainText('How sweet the sound')
  await next(page).click()
  await expect(slideOn(display)).toContainText('grace that taught my heart')

  await page.keyboard.press('b')
  await expect(current(page)).toContainText('Black screen')
  await page.keyboard.press('b')
  await page.keyboard.press('Control+ArrowDown')
  await expect(current(page)).toContainText('Holy, Holy, Holy · Title')

  await bar(page).getByRole('button', { name: 'Editor' }).click()
  await expect(page.getByRole('textbox', { name: 'Song' })).toHaveValue('Holy, Holy, Holy')
  // The editor stays open through a reload.
  await page.reload()
  await expect(bar(page)).toContainText('Holy, Holy, Holy')
  await expect(view(page)).toBeHidden()
})

test('brings up a service slide at any time, and Next carries on', async ({ page }) => {
  await addReading(page)
  const display = await present(page)
  await all(page).getByRole('region', { name: '3. Amazing Grace' }).locator('figure').nth(1).click()
  await expect(slideOn(display)).toContainText('How sweet the sound')

  // The pencil opens its settings without showing it.
  await slides(page).getByRole('button', { name: 'Edit Reading' }).click()
  await expect(page.locator('#panel-slide-settings')).toBeVisible()
  await expect(slideOn(display)).toContainText('How sweet the sound')

  await slides(page).getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(slideOn(display)).toContainText('Scripture reading')
  await expect(current(page)).toContainText('On screen · Reading')
  // The slide it interrupted.
  await expect(previous(page)).toContainText('How sweet the sound')
  await expect(next(page)).toContainText('Amazing Grace')

  // Filled in from its warning; the audience sees it after Update display.
  await slides(page)
    .getByRole('button', { name: /Reader isn't filled in/ })
    .click()
  const text = page
    .locator('#panel-slide-settings')
    .getByRole('textbox', { name: 'Text', exact: true })
  await text.fill('ಥಾಮಸ್')
  await expect(slides(page)).not.toContainText("isn't filled in")
  await expect(slideOn(display)).not.toContainText('ಥಾಮಸ್')
  await bar(page).getByRole('button', { name: 'Update display' }).click()
  await expect(slideOn(display)).toContainText('Read by ಥಾಮಸ್')

  await bar(page).getByRole('button', { name: 'Next slide' }).click()
  await expect(slideOn(display)).toContainText('grace that taught my heart')
})

test('a placed slide joins its song’s row; Next skips one that isn’t placed', async ({ page }) => {
  await addReading(page)
  await page
    .getByRole('navigation', { name: 'Left panels' })
    .getByRole('button', { name: 'Songs', exact: true })
    .click()
  const move = async () => {
    await songs(page).getByRole('button', { name: 'More actions for Reading' }).click()
    await page.getByRole('menuitem', { name: 'Move up' }).click()
  }
  const display = await present(page)
  const holy = all(page).getByRole('region', { name: '4. Holy, Holy, Holy' })
  await expect(all(page).locator('figure').last()).toBeVisible()
  await expect(all(page)).not.toContainText('Reading')
  await expect(songList(page).getByRole('listitem')).toHaveCount(4)
  await holy.locator('figure').last().click()
  await expect(next(page)).toContainText('The end')

  // Above the line, then above the last song.
  await bar(page).getByRole('button', { name: 'Editor' }).click()
  await move()
  await move()
  await bar(page).getByRole('button', { name: 'Operator' }).click()
  await expect(all(page).getByRole('heading')).toHaveCount(4)
  const grace = all(page).getByRole('region', { name: '3. Amazing Grace' })
  const reading = grace.locator('figure').filter({ hasText: 'Reading' })
  await expect(reading).toHaveCount(1)
  await reading.click()
  await expect(slideOn(display)).toContainText('Scripture reading')
  // A blank slide, then the song.
  await bar(page).getByRole('button', { name: 'Next slide' }).click()
  await expect(slideOn(display)).toHaveText('')
  await bar(page).getByRole('button', { name: 'Next slide' }).click()
  await expect(slideOn(display)).toContainText('Holy, Holy, Holy')
  await bar(page).getByRole('button', { name: 'Editor' }).click()

  // Before the first song: at the start of its row, after the blank slide every presentation begins with.
  for (let i = 0; i < 3; i++) await move()
  await bar(page).getByRole('button', { name: 'Operator' }).click()
  await expect(all(page).getByRole('heading')).toHaveCount(4)
  const first = all(page).getByRole('region', { name: /^1\./ })
  await expect(first.locator('figure').nth(1)).toContainText('Reading')
  // Clicked in the Songs panel: scrolls to it.
  await songList(page)
    .getByRole('listitem')
    .first()
    .getByRole('button', { name: 'Reading' })
    .first()
    .click()
  await expect(first.locator('figure').nth(1)).toBeInViewport()
})

test('a service slide hidden from this service can still be shown', async ({ page }) => {
  await addReading(page)
  await page.locator('#panel-slides').getByRole('button', { name: 'Hide Reading' }).click()
  const display = await present(page)
  await expect(all(page).getByRole('heading')).toHaveCount(4)
  await slides(page).getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(slideOn(display)).toContainText('Scripture reading')
})
