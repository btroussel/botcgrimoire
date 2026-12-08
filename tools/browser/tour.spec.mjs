import { expect, test } from '@playwright/test'

import { open, reload } from './app.mjs'

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

// A browser a script drives never sees the tour, so every other spec's taps land on the board.
// This one says it is a person.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
})

const button = (scope, name) => scope.getByRole('button', { name, exact: true })

const openDealt = async page => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  await button(page, 'Shuffle characters').click()
  await button(page, 'Open grimoire').click()
  await button(page, 'Deal at random').click()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Start the first night')).toHaveCount(0)
}

const tour = page => page.getByRole('dialog')

test('the board\'s tour plays once, one step at a time, and More plays it again', async ({ page }) => {
  await openDealt(page)
  await expect(page.getByRole('dialog', { name: 'Hold a token' })).toBeVisible()
  await expect(tour(page).getByText(/^1 \/ [45]$/)).toBeVisible()
  // A tour of several steps offers Skip, never Don't show again.
  await expect(button(tour(page), "Don't show again")).toHaveCount(0)
  for (let step = 0; step < 5 && await button(tour(page), 'Next').count(); step++) await button(tour(page), 'Next').click()
  await expect(page.getByRole('dialog', { name: 'The eye' })).toBeVisible()
  await button(tour(page), 'Got it').click()
  await expect(tour(page)).toHaveCount(0)

  await reload(page)
  await page.waitForTimeout(2000)
  await expect(tour(page)).toHaveCount(0)

  await button(page, 'More').click()
  await button(page, 'Show the tour again').click()
  await expect(page.getByRole('dialog', { name: 'Hold a token' })).toBeVisible()
  await button(tour(page), 'Skip').click()
  await expect(tour(page)).toHaveCount(0)
})

test('Don\'t show again ends every hint, the arrangement\'s too', async ({ page }) => {
  await openDealt(page)
  await button(tour(page), 'Skip').click()
  await expect(tour(page)).toHaveCount(0)

  await button(page, 'More').click()
  await button(page, 'Arrange the seats').click()
  const arrange = page.getByRole('dialog', { name: 'Tap a seat' })
  await expect(arrange).toBeVisible()
  await button(arrange, "Don't show again").click()
  await expect(tour(page)).toHaveCount(0)
  await button(page, 'Done').click()

  await button(page, 'More').click()
  await button(page, 'Show the tour again').waitFor()
  await page.keyboard.press('Escape')
  await reload(page)
  await page.waitForTimeout(2000)
  await expect(tour(page)).toHaveCount(0)
})
