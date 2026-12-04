import { expect, test } from '@playwright/test'

import { open, reload, storedGame } from './app.mjs'

test.use({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' })

// A page being reloaded is gone before a game's write has read the stored copy, so the play time
// since the last checkpoint is kept in local storage and joins the game when the app next starts.
test('play time up to a reload is saved with the game', async ({ page }) => {
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await page.getByRole('button', { name: 'Shuffle characters', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  await page.getByRole('button', { name: 'Deal at random', exact: true }).click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)

  // Later than the deal, the last change that saved the game.
  const leftAt = await page.evaluate(() => Date.now())
  await reload(page)
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)
  await expect.poll(async () => (await storedGame(page)).playTime.at(-1).end).toBeGreaterThanOrEqual(leftAt)
  // Once added, the span no longer waits.
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('botc-play-tail:')))).toEqual([])
})
