import { expect, test } from '@playwright/test'

// Service slides on a phone (docs/tech/ui.md#service-slides): the slide in place
// of the lyrics, with its details below it.
test('a slide’s details sit below it, and its settings are in the drawer', async ({ page }) => {
  await page.goto('/?sample')
  await page.getByRole('button', { name: 'Presentations, songs and slides' }).tap()
  await page.getByRole('tab', { name: 'Slides' }).tap()
  await page.getByRole('button', { name: 'Add slide' }).tap()
  const name = page.getByRole('textbox', { name: /^Slide name/ })
  await expect(name).toHaveValue('New slide')
  await expect(page.getByRole('region', { name: 'Preview' })).toBeHidden()

  await page.getByRole('button', { name: 'Settings and details' }).tap()
  await expect(page.getByRole('tab', { name: 'Slide' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('checkbox', { name: 'Changes each week' }).check()
  await page.getByRole('button', { name: 'Close' }).tap()

  await page.getByRole('textbox', { name: 'New slide: Text 1' }).fill('Welcome everyone')
  await expect(page.getByTestId('slide-stage')).toContainText('Welcome everyone')
  await expect(page.getByTestId('slide-stage')).toBeInViewport()

  await page.getByRole('button', { name: 'Presentations, songs and slides' }).tap()
  await expect(
    page.getByRole('list', { name: 'Slides' }).getByRole('textbox', { name: 'New slide: Text 1' }),
  ).toHaveValue('Welcome everyone')
  await page.getByRole('tab', { name: 'Songs' }).tap()
  const list = page.getByRole('list', { name: 'Songs' }).getByRole('listitem')
  await expect(list).toHaveCount(5)
  await expect(list.last()).toHaveText('New slide')
})
