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

test('Back walks up through the script library one level at a time before it leaves', async ({ page }) => {
  await open(page, '/')
  await open(page, '/scripts')
  const library = page.getByRole('button', { name: 'Compose a script', exact: true })
  const heading = name => page.getByRole('heading', { name, exact: true })

  // A script read over the library goes back to the library.
  await page.getByText('Trouble Brewing', { exact: true }).first().tap()
  await expect(heading('First night')).toBeVisible()
  await pressBack(page)
  await expect(library).toBeVisible()

  // A new script: Back lowers its catalogue, closes the character being written over it, asks
  // before a written one is lost, and only then returns to the library.
  await library.tap()
  const catalogue = page.getByRole('button', { name: 'Add characters', exact: true })
  await expect(catalogue).toHaveAttribute('aria-expanded', 'true')
  await pressBack(page)
  await expect(catalogue).toHaveAttribute('aria-expanded', 'false')
  await catalogue.tap()
  await page.getByRole('button', { name: 'Create a character', exact: true }).tap()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Lamplighter')
  const leave = page.getByRole('alertdialog', { name: 'Leave without saving?' })
  await pressBack(page)
  await expect(leave).toBeVisible()
  // react-native-web hears Escape in its newest Modal a render after that Modal shows, sooner
  // than a thumb can press Back again.
  await page.waitForTimeout(100)
  await pressBack(page)
  await expect(leave).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Lamplighter')
  await pressBack(page)
  await leave.getByRole('button', { name: 'Discard changes', exact: true }).tap()
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveCount(0)
  await pressBack(page)
  await expect(catalogue).toHaveAttribute('aria-expanded', 'false')
  await pressBack(page)
  await expect(library).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/scripts')

  await pressBack(page)
  await expect(page).toHaveURL(/\/$/)
})

test('Back on New game\'s second step returns to the scripts, not to Home', async ({ page }) => {
  await open(page, '/')
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'New game', exact: true })).toBeVisible()
  await pressBack(page)
  await expect(page.getByRole('heading', { name: 'Choose your script', exact: true })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/new')
  await pressBack(page)
  await expect(page).toHaveURL(/\/$/)
})

test('Back from the draw returns to the board, and never opens it while a player may hold the phone', async ({ page }) => {
  await open(page, '/')
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await choosePlayers(page, 5)
  await page.getByRole('button', { name: 'Shuffle characters', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  const draw = page.getByRole('button', { name: 'Let players draw', exact: true })
  await draw.tap()
  await expect(page.getByRole('heading', { name: 'Ready to pass the device?', exact: true })).toBeVisible()
  await pressBack(page)
  await expect(page.getByRole('dialog', { name: 'Setup' })).toBeVisible()

  await draw.tap()
  await page.getByRole('button', { name: 'Start', exact: true }).tap()
  await expect(page.getByRole('button', { name: /^Take face-down token \d+$/ })).toHaveCount(5)
  const turn = page.url()
  await pressBack(page)
  const warning = page.getByRole('heading', { name: 'Return to the Storyteller', exact: true })
  await expect(warning).toBeVisible()
  await pressBack(page)
  await pressBack(page)
  await expect(warning).toBeVisible()
  expect(page.url()).toBe(turn)
})
