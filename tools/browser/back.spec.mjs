import { expect, test } from '@playwright/test'

import { choosePlayers, open } from './app.mjs'

// Android's Back reaches a page through a CloseWatcher. This stand-in takes its place so a test
// can press Back: the newest live watcher closes, or with none the page goes back in its history.
const pressBack = page => page.evaluate(() => globalThis.backPressed())
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const watchers = []
    globalThis.CloseWatcher = class {
      constructor() { this.onclose = null; this.live = true; watchers.push(this) }
      destroy() { this.live = false }
      close() { if (!this.live) return; this.live = false; this.onclose?.(new Event('close')) }
    }
    globalThis.backPressed = () => {
      const watcher = watchers.filter(each => each.live).at(-1)
      if (watcher) watcher.close()
      // After the call returns, so the test's evaluate is not cut off by the navigation.
      else setTimeout(() => history.back(), 0)
    }
  })
})

const openBoard = async (page, players) => {
  await open(page, '/')
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await choosePlayers(page, players)
  await page.getByRole('button', { name: 'Shuffle characters', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  await page.getByRole('button', { name: 'Deal at random', exact: true }).click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(players)
}
const seat = (page, index) => page.locator('[data-seat-context-target]').nth(index).getByRole('button').first()

test.use({ isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })

test('Back closes the card, a seat menu, a window and the reference one at a time before it leaves the board', async ({ page }) => {
  await openBoard(page, 7)
  const board = page.url()
  const card = page.getByRole('dialog', { name: 'Show a card' })
  await page.getByRole('button', { name: 'Show a card', exact: true }).tap()
  await expect(card).toBeVisible()
  await pressBack(page)
  await expect(card).toHaveCount(0)
  expect(page.url()).toBe(board)

  const menu = page.getByRole('group', { name: 'Seat 2', exact: true })
  await seat(page, 1).tap()
  await expect(menu).toBeVisible()
  await pressBack(page)
  await expect(menu).toHaveCount(0)

  // The reference, then End game over it: Back closes End game first, then the reference.
  const reference = page.getByRole('button', { name: 'Characters', exact: true })
  await reference.tap()
  await expect(reference).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: 'More', exact: true }).tap()
  await page.getByRole('button', { name: 'End game', exact: true }).tap()
  const end = page.getByRole('dialog', { name: 'End game' })
  await expect(end).toBeVisible()
  await pressBack(page)
  await expect(end).toHaveCount(0)
  await expect(reference).toHaveAttribute('aria-expanded', 'true')
  await pressBack(page)
  await expect(reference).toHaveAttribute('aria-expanded', 'false')
  expect(page.url()).toBe(board)

  // With nothing open, Back leaves the board as before.
  await pressBack(page)
  await expect(page).not.toHaveURL(board)
})
