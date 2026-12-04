import { expect, test } from '@playwright/test'

import { lastStored, open, reload } from './app.mjs'

const openBoard = async (page, players) => {
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  const count = page.getByText(/^\d+ players?$/).first()
  await expect(async () => {
    const current = Number((await count.textContent()).match(/\d+/)[0])
    if (current !== players) {
      await page.getByRole('button', { name: current < players ? 'More players' : 'Fewer players', exact: true }).click()
    }
    expect(Number((await count.textContent()).match(/\d+/)[0])).toBe(players)
  }).toPass()
  await page.getByRole('button', { name: 'Shuffle characters', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  await page.getByRole('button', { name: 'Deal at random', exact: true }).click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(players)
}

const overlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

test.describe('seat menu on touch screens', () => {
  test.use({ isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' })

  for (const [viewport, players] of [[{ width: 320, height: 568 }, 8], [{ width: 390, height: 844 }, 20]]) {
    test(`never covers its seat and keeps touch-sized rows, ${players} seats at ${viewport.width} points`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openBoard(page, players)
      const seats = page.locator('[data-seat-context-target]')
      for (let index = 0; index < players; index++) {
        const token = seats.nth(index).getByRole('button').first()
        await token.tap()
        const menu = page.getByRole('group', { name: `Seat ${index + 1}`, exact: true })
        await expect(menu).toBeVisible()
        expect(overlap(await menu.boundingBox(), await token.boundingBox()), `seat ${index + 1}`).toBe(false)
        // A row takes a tap across the whole menu, not only on its words.
        const inner = await menu.evaluate(element => element.clientWidth - 2 * parseFloat(getComputedStyle(element).paddingLeft))
        for (const { height, width } of await menu.getByRole('button').evaluateAll(rows => rows.map(row => row.getBoundingClientRect().toJSON()))) {
          // A row placed at a fractional offset can measure 43.99998, which is still 44 on screen.
          expect(Math.round(height)).toBeGreaterThanOrEqual(44)
          expect(width).toBeCloseTo(inner, 0)
        }
        await page.keyboard.press('Escape')
        await expect(menu).toHaveCount(0)
      }
    })
  }
})

// The paper a drawer holds, from its title to its lowest control.
const drawerBox = async drawer => {
  const boxes = [await drawer.getByRole('heading').first().boundingBox(), ...await drawer.getByRole('button').evaluateAll(buttons => buttons.map(b => b.getBoundingClientRect().toJSON()))]
  const top = Math.min(...boxes.map(b => b.y))
  const bottom = Math.max(...boxes.map(b => b.y + b.height))
  return { x: 0, width: 10000, y: top, height: bottom - top }
}

test('a seat\'s character and reminders come up in a drawer from the foot, which leaves a high seat in view and ringed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openBoard(page, 7)
  const seats = page.locator('[data-seat-context-target]')
  // The top seat stays in view above the drawer. Two near the foot are covered, since the keys
  // always come up from the foot, and the title says whose they are.
  for (const index of [0, 3, 4]) {
    const token = seats.nth(index).getByRole('button').first()
    await token.click()
    await page.getByRole('group', { name: `Seat ${index + 1}`, exact: true }).getByRole('button', { name: 'Change character', exact: true }).click()
    const characters = page.getByRole('dialog', { name: `Character for Seat ${index + 1}` })
    await expect(characters.getByRole('button', { name: 'Chef', exact: true })).toBeVisible()
    await expect(token).toHaveAttribute('aria-pressed', 'true')
    if (index === 0) expect(overlap(await drawerBox(characters), await token.boundingBox()), `seat ${index + 1}`).toBe(false)
    expect((await drawerBox(characters)).y, `seat ${index + 1}`).toBeGreaterThan(844 * 0.15)
    await characters.getByRole('button', { name: 'Chef', exact: true }).click()
    await expect(characters).toBeHidden()
    await expect(token).toHaveAccessibleName(/, Chef$/)

    // The deal may already have put a reminder here, such as the Drunk's.
    const chips = seats.nth(index).locator('[data-chip] [role="button"]')
    const before = await chips.count()
    await token.click()
    await page.getByRole('group', { name: `Seat ${index + 1}`, exact: true }).getByRole('button', { name: 'Add a reminder', exact: true }).click()
    const reminders = page.getByRole('dialog', { name: `Reminder for Seat ${index + 1}` })
    await expect(reminders.getByRole('button', { name: 'Write a note', exact: true })).toBeVisible()
    await expect(token).toHaveAttribute('aria-pressed', 'true')
    if (index === 0) expect(overlap(await drawerBox(reminders), await token.boundingBox()), `seat ${index + 1}`).toBe(false)
    expect((await drawerBox(reminders)).y, `seat ${index + 1}`).toBeGreaterThan(844 * 0.15)
    await reminders.getByRole('button', { name: /, / }).first().click()
    await expect(reminders).toBeHidden()
    await expect(chips).toHaveCount(before + 1)
  }
})

test('arranging the seats adds a seat and turns the ring in one pass, and survives a reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openBoard(page, 5)
  const seats = page.locator('[data-seat-context-target]')
  // Seats render in ring order, seat 0 at the top, and each token's label starts with its player.
  const names = () => seats.evaluateAll(all => all.map(seat => seat.querySelector('[role="button"]').getAttribute('aria-label').split(',')[0]))
  const before = await names()

  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Arrange the seats', exact: true }).click()
  await page.getByRole('button', { name: 'Rotate clockwise', exact: true }).click()
  await expect.poll(names).toEqual([...before.slice(-1), ...before.slice(0, -1)])
  await page.getByRole('button', { name: 'Rotate counterclockwise', exact: true }).click()
  await page.getByRole('button', { name: 'Rotate counterclockwise', exact: true }).click()
  await expect.poll(names).toEqual([...before.slice(1), before[0]])

  // A new seat leaves the mode open, so the ring still turns afterwards.
  await page.getByRole('button', { name: 'Add a seat at position 6', exact: true }).click()
  await expect(seats).toHaveCount(6)
  await expect.poll(() => lastStored(page)).toMatchObject({ kind: 'addSeat' })
  await page.getByRole('button', { name: 'Rotate clockwise', exact: true }).click()
  const added = ['Seat 6', ...before.slice(1), before[0]]
  await expect.poll(names).toEqual(added)
  // The reload below must not close the page on the turn's write.
  await expect.poll(() => lastStored(page)).toMatchObject({ kind: 'moveSeat' })

  // Escape ends the mode, and the order is saved with the game.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Rotate clockwise', exact: true })).toHaveCount(0)
  await expect(page.locator('[id^="seat-insertion-"]')).toHaveCount(0)
  await reload(page)
  await expect(seats).toHaveCount(6)
  await expect.poll(names).toEqual(added)
})

test.describe('the Fabled and Loric on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' })

  test('come up as token keys that toggle, Save puts them on the board, and a tap outside discards', async ({ page }) => {
    await openBoard(page, 5)
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('button', { name: 'Fabled and Loric', exact: true }).click()
    const drawer = page.getByRole('dialog', { name: 'Fabled and Loric' })
    const key = name => drawer.getByRole('button', { name, exact: true })
    for (const name of ['Djinn', 'Spirit of Ivory', 'Spirit of Ivory']) await key(name).click()
    await expect(key('Djinn')).toHaveAttribute('aria-pressed', 'true')
    await expect(key('Spirit of Ivory')).not.toHaveAttribute('aria-pressed', 'true')
    await drawer.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(drawer).toBeHidden()
    const inPlay = name => page.getByRole('button', { name: `${name}, in play`, exact: true })
    await expect(inPlay('Djinn')).toBeVisible()
    await expect(inPlay('Spirit of Ivory')).toHaveCount(0)

    // A loose token on the board opens the drawer on what is saved; a tap above it keeps that.
    await inPlay('Djinn').click()
    await expect(key('Djinn')).toHaveAttribute('aria-pressed', 'true')
    await key('Djinn').click()
    await key('Spirit of Ivory').click()
    await page.mouse.click(195, 20)
    await expect(drawer).toBeHidden()
    await expect(inPlay('Djinn')).toBeVisible()
    await expect(inPlay('Spirit of Ivory')).toHaveCount(0)
  })
})
