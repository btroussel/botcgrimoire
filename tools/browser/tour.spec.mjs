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
  // The new game's sheet shows its one card first: a long press puts in one more copy.
  await expect(page.getByRole('dialog', { name: 'Hold a character' })).toBeVisible()
  await button(page.getByRole('dialog'), 'Got it').click()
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
  await expect(tour(page).getByText(/^1 \/ [56]$/)).toBeVisible()
  for (let step = 0; step < 6 && await button(tour(page), 'Next').count(); step++) await button(tour(page), 'Next').click()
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

test('the arrangement\'s two cards show once, the tap then the drag', async ({ page }) => {
  await openDealt(page)
  await button(tour(page), 'Skip').click()
  await expect(tour(page)).toHaveCount(0)

  await button(page, 'More').click()
  await button(page, 'Arrange the seats').click()
  await expect(page.getByRole('dialog', { name: 'Tap a seat' })).toBeVisible()
  await expect(tour(page).getByText('1 / 2', { exact: true })).toBeVisible()
  await button(tour(page), 'Next').click()
  await expect(page.getByRole('dialog', { name: 'Hold a seat' })).toBeVisible()
  await expect(tour(page).getByText(/velvet/)).toBeVisible()
  await button(tour(page), 'Got it').click()
  await expect(tour(page)).toHaveCount(0)
  await button(page, 'Done').click()

  await button(page, 'More').click()
  await button(page, 'Arrange the seats').click()
  await page.waitForTimeout(2000)
  await expect(tour(page)).toHaveCount(0)
})

test('a player\'s screen has its own tour of their grimoire, and a sheet of the reference says it pulls wider', async ({ page, browser }) => {
  await openDealt(page)
  await button(tour(page), 'Skip').click()
  await button(page, 'More').click()
  await button(page, 'Share the town').click()
  const shown = page.getByLabel(/^Town code /)
  await expect(shown).toHaveText(/^[A-Z2-9]{6}$/)
  const code = await shown.innerText()
  await page.keyboard.press('Escape')

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: true, isMobile: true })
  await phone.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
  const player = await phone.newPage()
  await open(player, `/town?code=${code}`)
  const chooser = player.getByRole('dialog', { name: 'Choose your seat' })
  await button(chooser, 'Seat 2').click()
  await button(player.getByRole('dialog', { name: 'Seat 2, is that you?' }), 'See my token').click()

  await expect(player.getByRole('dialog', { name: 'Tap a token' })).toBeVisible()
  for (let step = 0; step < 6 && await button(tour(player), 'Next').count(); step++) await button(tour(player), 'Next').click()
  await expect(player.getByRole('dialog', { name: 'The eye' })).toBeVisible()
  await button(tour(player), 'Got it').click()
  await expect(tour(player)).toHaveCount(0)

  // The reference's own step, the first time a sheet is out, alone and on its own card.
  await button(player, 'Characters').click()
  const wider = player.getByRole('dialog', { name: 'Pull the tab' })
  await expect(wider).toBeVisible()
  await button(wider, 'Got it').click()
  await expect(tour(player)).toHaveCount(0)
  await phone.close()
})
