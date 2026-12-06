// The board's keys, as the help window lists them: a Storyteller at a laptop runs a night and a
// vote without the mouse.
import { expect, test } from '@playwright/test'

import { lastStored, open } from './app.mjs'

test.use({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const seatButton = (page, index) => page.locator('[data-seat-context-target]').nth(index).getByRole('button').first()
const focusedSeat = page => page.evaluate(() => {
  const seats = Array.from(document.querySelectorAll('[data-seat-context-target]'))
  return seats.findIndex(seat => seat.contains(document.activeElement))
})

const openTable = async page => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  await button(page, 'Shuffle characters').click()
  await button(page, 'Open grimoire').click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)
  await button(page, 'Deal at random').click()
}

test('the help lists the keys, and the board keys open what they name', async ({ page }) => {
  await openTable(page)
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await page.keyboard.press('?')
  await expect(help).toBeVisible()
  await expect(help.getByRole('heading', { name: 'Players', exact: true })).toBeVisible()
  await page.keyboard.press('?')
  await expect(help).toBeHidden()
  // More offers it too, where there is a mouse.
  await page.keyboard.press('m')
  await expect(button(page, 'Arrange the seats')).toBeFocused()
  await button(page, 'Keyboard shortcuts').click()
  await expect(help).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()

  // Digits open and close the reference's tabs, by their place on the key row.
  await page.keyboard.press('2')
  await expect(page.getByRole('region', { name: 'First night', exact: true })).toBeVisible()
  await page.keyboard.press('2')
  await expect(page.getByRole('region', { name: 'First night', exact: true })).toBeHidden()

  await page.keyboard.press('s')
  await expect(page.getByRole('dialog', { name: 'Show a card' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await expect(page.getByRole('dialog', { name: "Demon's Bluffs" })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('the arrows go round the ring and a letter acts on the seat in focus', async ({ page }) => {
  await openTable(page)
  await page.keyboard.press(']')
  expect(await focusedSeat(page)).toBe(0)
  await page.keyboard.press('ArrowRight')
  expect(await focusedSeat(page)).toBe(1)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  expect(await focusedSeat(page)).toBe(6)
  await page.keyboard.press('ArrowRight')
  expect(await focusedSeat(page)).toBe(0)

  await page.keyboard.press('d')
  await expect(seatButton(page, 0)).toHaveAccessibleName(/, dead,/)
  await page.keyboard.press('Control+z')
  await expect(seatButton(page, 0)).not.toHaveAccessibleName(/, dead,/)
  const before = (await lastStored(page)).kind
  await page.keyboard.press('a')
  await expect.poll(async () => (await lastStored(page)).kind).not.toBe(before)
  expect(await lastStored(page)).toMatchObject({ kind: 'setAlignment' })

  await page.keyboard.press('r')
  await expect(page.getByRole('dialog').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Typing in a field never acts on the board.
  await seatButton(page, 0).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /, Rename player$/ }).click()
  await page.getByRole('textbox', { name: 'Player name', exact: true }).fill('dab')
  await page.getByRole('textbox', { name: 'Player name', exact: true }).press('Enter')
  await expect(seatButton(page, 0)).toHaveAccessibleName(/^dab, /)
  await expect(seatButton(page, 0)).not.toHaveAccessibleName(/, dead,/)
})

test('P runs the phases, T the timer, and the arrows answer a vote', async ({ page }) => {
  await openTable(page)
  await page.keyboard.press('p')
  await button(page, 'Start the first night').click()
  // At night P opens the plaque's menu, so the day is still two steps away.
  await page.keyboard.press('p')
  await expect(button(page, 'Start the day')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Day 1', { exact: true }).first()).toBeVisible()
  // The day's window loads its timer with the first day.
  await page.keyboard.press('p')
  await expect(button(page, 'Start')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Start')).toBeHidden()

  // T runs the timer with the day's window closed; the window shows where it stands.
  await page.keyboard.press('t')
  await page.keyboard.press('p')
  await expect(button(page, 'Pause')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await page.keyboard.press('p')
  await expect(button(page, 'Resume')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.keyboard.press(']')
  await page.keyboard.press('n')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  const vote = page.getByRole('region', { name: 'Seat 1 nominates Seat 3' })
  await expect(vote).toBeVisible()
  const tally = vote.locator('[aria-live]')
  await page.keyboard.press('ArrowRight')
  await expect(tally).toHaveText(/^1\s*of \d+$/)
  await page.keyboard.press('ArrowLeft')
  await expect(tally).toHaveText(/^1\s*of \d+$/)
  await page.keyboard.press('ArrowRight')
  await expect(tally).toHaveText(/^2\s*of \d+$/)
  await page.keyboard.press('Escape')
  await expect(vote).toHaveCount(0)
})
