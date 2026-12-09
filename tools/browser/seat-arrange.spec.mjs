import { expect, test } from '@playwright/test'

import { open, reload } from './app.mjs'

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
  const seats = page.locator('[data-seat-context-target]')
  await expect(seats).toHaveCount(players)
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Arrange the seats', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Rotate clockwise', exact: true })).toBeVisible()
  // Seats render in ring order, seat 0 at the top, and each token's label starts with its player.
  const names = () => seats.evaluateAll(all => all.map(seat => seat.querySelector('[role="button"]').getAttribute('aria-label').split(',')[0]))
  return { seats, names, token: i => seats.nth(i).getByRole('button').first() }
}

const centre = box => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
// A moved seat glides to its place, so a press waits for it to arrive.
const settled = page => page.waitForFunction(() => document.getAnimations().every(run => run.playState !== 'running'))
const order = (list, ...indices) => indices.map(i => list[i])
// The ring's middle, where the seats' discs average out: the arrangement keeps it clear.
const ringMiddle = async page => {
  const boxes = await page.locator('[data-seat-disc]').evaluateAll(discs => discs.map(disc => disc.getBoundingClientRect()))
  return { x: boxes.reduce((sum, b) => sum + b.x + b.width / 2, 0) / boxes.length, y: boxes.reduce((sum, b) => sum + b.y + b.height / 2, 0) / boxes.length }
}

test('a mouse drags a seat onto another to swap them and into a gap to move it, and one undo puts it back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const { names, token } = await openBoard(page, 7)
  const start = await names()

  const from = centre(await token(0).boundingBox())
  const onto = centre(await token(2).boundingBox())
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(onto.x, onto.y, { steps: 10 })
  await page.mouse.up()
  const swapped = order(start, 2, 1, 0, 3, 4, 5, 6)
  await expect.poll(names).toEqual(swapped)

  // Lifted, the seat shows the gaps it can go into; the one before seat 4 puts it there.
  await settled(page)
  const lifted = centre(await token(0).boundingBox())
  await page.mouse.move(lifted.x, lifted.y)
  await page.mouse.down()
  await page.mouse.move(lifted.x + 20, lifted.y + 20, { steps: 4 })
  const gap = page.locator('#seat-insertion-4')
  await expect(gap).toBeVisible()
  // The gaps either side of the lifted seat would change nothing, so they are not offered.
  await expect(page.locator('#seat-insertion-1')).toHaveCount(0)
  await expect(page.locator('#seat-insertion-7')).toHaveCount(0)
  const into = centre(await gap.boundingBox())
  await page.mouse.move(into.x, into.y, { steps: 10 })
  await page.mouse.up()
  const moved = order(swapped, 1, 2, 3, 0, 4, 5, 6)
  await expect.poll(names).toEqual(moved)

  // Escape puts a lifted seat back and keeps the arrangement open.
  await settled(page)
  const middle = await ringMiddle(page)
  const back = centre(await token(1).boundingBox())
  await page.mouse.move(back.x, back.y)
  await page.mouse.down()
  await page.mouse.move(middle.x, middle.y - 40, { steps: 10 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(names).toEqual(moved)
  await expect(page.getByRole('button', { name: 'Rotate clockwise', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to the circle', exact: true })).toHaveCount(0)

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(names).toEqual(swapped)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(names).toEqual(start)
})

test('a seat let go over the velvet stays there with its neighbours, and Back to the circle puts it back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const { seats, names, token } = await openBoard(page, 7)
  const start = await names()
  await settled(page)
  const circle = centre(await token(0).boundingBox())
  const middle = await ringMiddle(page)
  // Between the ring's middle and the seats on the left, where the players' sofa might be.
  const spot = { x: middle.x - 220, y: middle.y + 60 }
  await page.mouse.move(circle.x, circle.y)
  await page.mouse.down()
  await page.mouse.move(circle.x + 20, circle.y + 20, { steps: 4 })
  await page.mouse.move(spot.x, spot.y, { steps: 12 })
  await page.mouse.up()
  await settled(page)
  const laid = centre(await token(0).boundingBox())
  expect(Math.hypot(laid.x - spot.x, laid.y - spot.y)).toBeLessThan(2)
  // The order, and with it who votes after whom, is the same.
  expect(await names()).toEqual(start)

  // The layout is saved with the game.
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await reload(page)
  await expect(seats).toHaveCount(7)
  await settled(page)
  const reloaded = centre(await token(0).boundingBox())
  expect(Math.hypot(reloaded.x - spot.x, reloaded.y - spot.y)).toBeLessThan(2)

  // Back to the circle is one action, so one undo lays the room out again.
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Arrange the seats', exact: true }).click()
  await settled(page)
  await page.getByRole('button', { name: 'Back to the circle', exact: true }).click()
  await settled(page)
  const again = centre(await token(0).boundingBox())
  expect(Math.hypot(again.x - circle.x, again.y - circle.y)).toBeLessThan(2)
  await expect(page.getByRole('button', { name: 'Back to the circle', exact: true })).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await settled(page)
  const undone = centre(await token(0).boundingBox())
  expect(Math.hypot(undone.x - spot.x, undone.y - spot.y)).toBeLessThan(2)
})

test('a seat let go over another token or a corner control moves clear of it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const { token } = await openBoard(page, 7)
  await settled(page)
  const box = await token(3).boundingBox()
  // Half a token off seat 0's centre: too far to swap with it, too near to sit on it.
  const target = centre(await token(0).boundingBox())
  const toolbar = await page.getByRole('button', { name: 'Done', exact: true }).boundingBox()
  for (const [i, at] of [[3, { x: target.x + box.width * 0.75, y: target.y }], [4, centre(toolbar)]]) {
    const start = centre(await token(i).boundingBox())
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 20, start.y + 20, { steps: 4 })
    await page.mouse.move(at.x, at.y, { steps: 12 })
    await page.mouse.up()
    await settled(page)
  }
  const discs = await Promise.all([0, 3, 4].map(async i => centre(await token(i).boundingBox())))
  expect(Math.hypot(discs[1].x - discs[0].x, discs[1].y - discs[0].y)).toBeGreaterThanOrEqual(box.width)
  const moved = await token(4).boundingBox()
  expect(moved.y >= toolbar.y + toolbar.height || moved.x + moved.width <= toolbar.x).toBe(true)
})

test('a tap opens the seat\'s menu, whose Move picks it up for the next tap to swap it, move it or put it down', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { seats, names, token } = await openBoard(page, 6)
  const start = await names()
  const move = page.getByRole('button', { name: 'Move the seat', exact: true })

  await expect(page.getByText('Drag a seat anywhere to move it, or tap it for its menu.', { exact: true })).toBeVisible()
  await token(1).click()
  await move.click()
  await expect(token(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(token(4)).toHaveAttribute('aria-label', new RegExp(`Swap with ${start[1]}$`))
  await expect(page.getByText(`Tap where ${start[1]} goes.`, { exact: true })).toBeVisible()
  await token(4).click()
  const swapped = order(start, 0, 4, 2, 3, 1, 5)
  await expect.poll(names).toEqual(swapped)
  await expect(token(4)).toHaveAttribute('aria-pressed', 'false')

  // A picked-up seat turns the add markers into the places it can go.
  await token(0).click()
  await move.click()
  await expect(page.getByRole('button', { name: /^Add a seat/ })).toHaveCount(0)
  await page.getByRole('button', { name: `Move ${swapped[0]} to position 4`, exact: true }).click()
  const moved = order(swapped, 1, 2, 3, 0, 4, 5)
  await expect.poll(names).toEqual(moved)

  // Escape closes a menu, then puts a seat down, and keeps the arrangement open; Escape then ends it.
  await token(2).click()
  await page.keyboard.press('Escape')
  await expect(move).toHaveCount(0)
  await token(2).click()
  await move.click()
  await page.keyboard.press('Escape')
  await expect(token(2)).toHaveAttribute('aria-pressed', 'false')
  await token(2).click()
  await move.click()
  await token(2).click()
  await expect(token(2)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Add a seat at position 3', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Rotate clockwise', exact: true })).toHaveCount(0)
  await reload(page)
  await expect(seats).toHaveCount(6)
  await expect.poll(names).toEqual(moved)
})

test('Swap characters trades two tokens and leaves the players seated, and one undo puts them back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { names, token } = await openBoard(page, 6)
  const start = await names()
  const character = async i => (await token(i).getAttribute('aria-label')).split(',')[1].trim()
  const [one, four] = [await character(1), await character(4)]

  await token(1).click()
  await page.getByRole('button', { name: 'Swap characters', exact: true }).click()
  await expect(page.getByText(`Tap the seat that swaps characters with ${start[1]}.`, { exact: true })).toBeVisible()
  await expect(token(4)).toHaveAttribute('aria-label', new RegExp(`Swap characters with ${start[1]}$`))
  // Only seats take the swap: no slot offers a move.
  await expect(page.locator('[id^="seat-insertion-"]')).toHaveCount(0)
  await token(4).click()
  await expect.poll(names).toEqual(start)
  await expect.poll(() => character(1)).toBe(four)
  expect(await character(4)).toBe(one)
  await expect(page.getByRole('button', { name: 'Rotate clockwise', exact: true })).toBeVisible()

  await page.keyboard.press('Control+z')
  await expect.poll(() => character(1)).toBe(one)
  expect(await character(4)).toBe(four)
})

test('Remove the seat is in the arrangement\'s menu and no longer in the seat menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { seats, names, token } = await openBoard(page, 6)
  const start = await names()
  await token(3).click()
  await page.getByRole('button', { name: 'Remove the seat', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Remove/ }).click()
  await expect(seats).toHaveCount(5)
  await expect.poll(names).toEqual(order(start, 0, 1, 2, 4, 5))

  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await token(0).click()
  await expect(page.getByRole('button', { name: 'Rename player', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove the seat', exact: true })).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' })

  test('a long press lifts a seat onto another, while a tap opens its menu', async ({ page, context }) => {
    const session = await context.newCDPSession(page)
    const touch = (type, at) => session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] })
    const swipe = async (from, to, steps = 8) => {
      for (let i = 1; i <= steps; i++) await touch('touchMove', { x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps })
    }
    const { names, token } = await openBoard(page, 7)
    const start = await names()
    const box = await token(0).boundingBox()
    const from = centre(box)
    const seat = centre(await token(3).boundingBox())
    // The lifted seat rides above the finger, so the finger ends a little below the seat it lands on.
    const to = { x: seat.x, y: seat.y + box.height * 0.6 }

    await touch('touchStart', from)
    await page.waitForTimeout(600)
    await swipe(from, to)
    await touch('touchEnd')
    await expect.poll(names).toEqual(order(start, 3, 1, 2, 0, 4, 5, 6))
    await expect(page.getByRole('button', { name: 'Rotate clockwise', exact: true })).toBeVisible()

    await token(5).tap()
    await expect(page.getByRole('button', { name: 'Move the seat', exact: true })).toBeVisible()
  })

  test('a long press let go in place puts the seat back, though it rides above the finger', async ({ page, context }) => {
    const session = await context.newCDPSession(page)
    const touch = (type, at) => session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] })
    const { names, token } = await openBoard(page, 7)
    const start = await names()
    const before = await token(3).boundingBox()
    const at = centre(before)
    await touch('touchStart', at)
    await page.waitForTimeout(600)
    await touch('touchMove', { x: at.x + 4, y: at.y + 4 })
    await touch('touchEnd')
    await expect.poll(names).toEqual(start)
    expect(await token(3).boundingBox()).toEqual(before)
    await expect(page.getByRole('button', { name: 'Back to the circle', exact: true })).toHaveCount(0)
  })
})

test('the token size key opens a slider that shrinks every seat, and the board keeps that size after Done and a reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { seats, token } = await openBoard(page, 6)
  const width = async () => (await token(0).boundingBox()).width
  await settled(page)
  const fitted = await width()
  expect(fitted).toBeGreaterThan(100)
  // Closed, the size is one key in the arrangement's corner and nothing else.
  const key = page.locator('#arrange-tools').getByRole('button', { name: 'Token size', exact: true })
  const slider = page.getByRole('slider', { name: 'Token size' })
  await expect(slider).toHaveCount(0)
  await key.click()
  await expect(key).toHaveAttribute('aria-expanded', 'true')
  expect(Math.abs(Number(await slider.getAttribute('max')) - fitted)).toBeLessThanOrEqual(1)
  await slider.fill('80')
  await slider.blur()
  await expect.poll(width).toBeCloseTo(80, 0)
  for (let i = 1; i < 6; i++) expect((await token(i).boundingBox()).width).toBeCloseTo(80, 0)

  // A click on the slider's capsule is the arrangement's own, so it stays open.
  await page.locator('#token-size').click({ position: { x: 4, y: 4 } })
  await expect(slider).toBeVisible()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(slider).toHaveCount(0)
  expect(await width()).toBeCloseTo(80, 0)
  await reload(page)
  await expect(seats).toHaveCount(6)
  await expect.poll(width).toBeCloseTo(80, 0)

  // The slider opens closed with the next arrangement. The far right forgets the choice: the board
  // picks its own size again.
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Arrange the seats', exact: true }).click()
  await expect(slider).toHaveCount(0)
  await key.click()
  const reset = page.getByRole('button', { name: 'Auto', exact: true })
  await expect(reset).toBeEnabled()
  await slider.fill(await slider.getAttribute('max'))
  await slider.blur()
  await expect.poll(width).toBeGreaterThan(100)
  await expect(reset).toBeDisabled()

  // Auto does the same in one tap.
  await slider.fill('80')
  await slider.blur()
  await expect.poll(width).toBeCloseTo(80, 0)
  await reset.click()
  await expect.poll(width).toBeGreaterThan(100)
  await expect(reset).toBeDisabled()

  // The key closes it again.
  await key.click()
  await expect(slider).toHaveCount(0)
})
