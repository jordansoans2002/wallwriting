import { expect, test, type Locator, type Page } from '@playwright/test'

// The preview and the lyrics follow each other (docs/features/preview.md#cursor-and-click).
// The first sample song's slides: title, 1, Chorus, 2, 2 (cont.), Chorus, 3, Chorus.
const strip = (page: Page) => page.getByRole('region', { name: 'Preview' })
const slides = (page: Page) => strip(page).locator('figure')
const current = (page: Page) => strip(page).locator('figure[aria-current="true"]')
const kannada = (page: Page) => page.getByRole('textbox', { name: 'Kannada lyrics' })
const english = (page: Page) => page.getByRole('textbox', { name: 'English (meaning) lyrics' })
const line = (box: Locator, text: string) => box.locator('.cm-line', { hasText: text })

async function expectCurrent(page: Page, index: number) {
  await expect(current(page)).toHaveCount(1)
  await expect(slides(page).nth(index)).toHaveAttribute('aria-current', 'true')
}

/** How far the strip is scrolled, in px. */
const scrolled = (page: Page) =>
  slides(page)
    .first()
    .evaluate((el) => el.parentElement!.scrollLeft)

/** How far the current slide is from the middle of the strip, in px. */
async function offCentre(page: Page) {
  const box = (await strip(page).boundingBox())!
  const slide = (await current(page).boundingBox())!
  return Math.abs(slide.x + slide.width / 2 - (box.x + box.width / 2))
}

test.beforeEach(async ({ page }) => {
  // Short, so the lyrics have to scroll.
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/?sample')
  await expect(slides(page)).toHaveCount(8)
})

test('the preview follows the cursor in either box, and centres the slide', async ({ page }) => {
  await expectCurrent(page, 0)
  await line(kannada(page), 'ಆತನೇ ನನ್ನ ಬೆಳಕು').click()
  await expectCurrent(page, 1)

  await line(english(page), 'I will never be afraid').click()
  await expectCurrent(page, 4)
  await expect.poll(() => offCentre(page)).toBeLessThan(5)

  // The cursor keys too: up past the break marker is the slide before.
  await page.keyboard.press('ArrowUp')
  await expectCurrent(page, 3)
})

test('a repeated chorus highlights all its slides equally, without scrolling', async ({ page }) => {
  await line(kannada(page), 'ಆತನೇ ನನ್ನ ಬೆಳಕು').click()
  await expectCurrent(page, 1)
  await page.waitForTimeout(700)
  const before = await scrolled(page)

  const expectChoruses = async () => {
    await expect(current(page)).toHaveCount(3)
    for (const i of [2, 5, 7]) {
      await expect(slides(page).nth(i)).toHaveAttribute('aria-current', 'true')
    }
    await expect(strip(page).locator('.ring-3')).toHaveCount(3)
  }
  await line(kannada(page), 'ಹಲ್ಲೆಲೂಯಾ').click()
  await expectChoruses()
  await page.waitForTimeout(700)
  expect(await scrolled(page)).toBe(before)

  // The same when one of them is clicked, also after the pointer leaves.
  await slides(page).nth(2).click()
  await expectChoruses()
  await page.getByRole('textbox', { name: 'Song' }).hover()
  await page.waitForTimeout(700)
  expect(await scrolled(page)).toBe(before)
})

test('a clicked slide moves to the middle only once the pointer leaves the strip', async ({
  page,
}) => {
  await line(english(page), 'I will never be afraid').click()
  await expectCurrent(page, 4)
  await page.waitForTimeout(700)
  const before = await scrolled(page)

  await slides(page).nth(3).click()
  await expectCurrent(page, 3)
  await page.waitForTimeout(700)
  expect(await scrolled(page)).toBe(before)

  await page.getByRole('textbox', { name: 'Song' }).hover()
  await expect.poll(() => offCentre(page)).toBeLessThan(5)
})

test('clicking a slide scrolls both boxes and highlights its lines, not moving the cursor', async ({
  page,
}) => {
  await line(kannada(page), 'ಯೇಸು ನನ್ನ ರಕ್ಷಕನು').click()
  await page.keyboard.press('Home')
  await expectCurrent(page, 1)

  await slides(page).nth(6).click()
  await expectCurrent(page, 6)
  for (const [box, text] of [
    [kannada(page), 'ಆತನ ಪ್ರೀತಿ ಅಪಾರವು'],
    [english(page), 'His love is boundless'],
  ] as const) {
    await expect(box.locator('.cm-lyrics-highlight')).toHaveCount(2)
    await expect(line(box, text)).toHaveClass(/cm-lyrics-highlight/)
    await expect(line(box, text)).toBeInViewport({ ratio: 1 })
  }
  await expect(page.locator('.cm-lyrics-highlight')).toHaveCount(0)

  // Typing goes where the cursor was, and the preview follows it again.
  await kannada(page).focus()
  await page.keyboard.insertText('XYZ')
  await expect(line(kannada(page), 'XYZ')).toHaveText('XYZಯೇಸು ನನ್ನ ರಕ್ಷಕನು')
  await expectCurrent(page, 1)
})

test('in an unselected stanza, no slide is selected and a note says why', async ({ page }) => {
  await page
    .getByRole('navigation', { name: 'Right panels' })
    .getByRole('button', { name: 'Song settings' })
    .click()
  await page
    .locator('#panel-song-settings')
    .getByRole('textbox', { name: 'Stanzas shown' })
    .fill('1, 3')
  await line(kannada(page), 'ಕಷ್ಟಗಳ ನಡುವೆಯೂ').click()
  await expect(current(page)).toHaveCount(0)
  await expect(strip(page).getByText('This stanza isn’t in the presentation')).toBeVisible()

  await line(kannada(page), 'ಆತನೇ ನನ್ನ ಬೆಳಕು').click()
  await expectCurrent(page, 1)
  await expect(strip(page).getByText('This stanza isn’t in the presentation')).toBeHidden()
})

test('another song starts at its first slide', async ({ page }) => {
  await slides(page).nth(3).click()
  await page
    .locator('#panel-songs')
    .getByRole('button', { name: /Holy, Holy/ })
    .click()
  await expect(slides(page)).toHaveCount(3)
  await expectCurrent(page, 0)
})
