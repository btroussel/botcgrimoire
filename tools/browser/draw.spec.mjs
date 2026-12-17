import { expect, test } from '@playwright/test'

import { open, storedGame } from './app.mjs'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const faceDown = page => page.getByRole('button', { name: /^Take face-down token \d+$/ })

const prepareDraw = async (page, players = 5) => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  const count = page.getByText(/^\d+ players?$/).first()
  for (let now; (now = Number((await count.textContent()).match(/\d+/)[0])) !== players;) {
    await button(page, now < players ? 'More players' : 'Fewer players').click()
  }
  await button(page, 'Shuffle characters').click()
  await button(page, 'Open grimoire').click()
  // The board opens empty, on the setup window that deals the bag.
  await expect(page.getByText(`0 of ${players} characters assigned`, { exact: true })).toBeVisible()
  await button(page, 'Let players draw').click()
}

const startDraw = async (page, players) => {
  await prepareDraw(page, players)
  await button(page, 'Start').click()
}

const shake = page => page.evaluate(() => {
  window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: 0, y: 0, z: 15 } }))
})
const shakeHint = page => page.getByText('Shake the phone to mix the tokens.')

test('Start opens the bag and the first shake mixes it without drawing a token', async ({ page }) => {
  await prepareDraw(page)
  const draw = (await storedGame(page)).draw
  await expect(page.getByRole('switch')).toHaveCount(0)
  await page.evaluate(() => {
    window.prompts = 0
    DeviceMotionEvent.requestPermission = async () => { window.prompts++; return 'granted' }
  })
  await button(page, 'Start').tap()
  await expect(faceDown(page)).toHaveCount(5)
  await expect(button(page, 'Mix tokens')).toHaveCount(0)
  expect(await page.evaluate(() => window.prompts)).toBe(1)
  await expect(shakeHint(page)).toBeHidden()

  const positions = () => faceDown(page).evaluateAll(tokens => tokens.map(el => el.style.transform))
  const before = await positions()
  await shake(page)
  await expect(shakeHint(page)).toBeVisible()
  await expect.poll(positions).not.toEqual(before)
  expect((await storedGame(page)).draw).toEqual(draw)
  await expect(page.getByRole('img')).toHaveCount(0)
  await faceDown(page).first().tap()
  await button(page, 'Hide and pass to Seat 2').tap()
  await expect(faceDown(page)).toHaveCount(4)
  await shake(page)
  await expect(shakeHint(page)).toBeVisible()
  expect(await page.evaluate(() => window.prompts)).toBe(1)
})

test('a browser reporting prompt can still deliver motion readings', async ({ page }) => {
  await prepareDraw(page)
  await page.evaluate(() => { DeviceMotionEvent.requestPermission = async () => 'prompt' })
  await button(page, 'Start').tap()
  await expect(faceDown(page)).toHaveCount(5)
  await expect(shakeHint(page)).toBeHidden()
  await shake(page)
  await expect(shakeHint(page)).toBeVisible()
})

test('the draw opens even before motion access is answered and works after a refusal', async ({ page }) => {
  await prepareDraw(page)
  await page.evaluate(() => {
    DeviceMotionEvent.requestPermission = () => new Promise(resolve => { window.deny = () => resolve('denied') })
  })
  await button(page, 'Start').tap()
  await expect(faceDown(page)).toHaveCount(5)
  await page.evaluate(() => window.deny())
  await shake(page)
  await expect(shakeHint(page)).toBeHidden()
  await faceDown(page).first().tap()
  await expect(button(page, 'Hide and pass to Seat 2')).toBeVisible()
})

test('reduced motion skips the motion request', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await prepareDraw(page)
  await page.evaluate(() => {
    window.prompts = 0
    DeviceMotionEvent.requestPermission = async () => { window.prompts++; return 'granted' }
  })
  await button(page, 'Start').tap()
  await expect(faceDown(page)).toHaveCount(5)
  expect(await page.evaluate(() => window.prompts)).toBe(0)
  await expect(shakeHint(page)).toBeHidden()
})

test('each player takes a token from the open bag, and the Storyteller deals what they drew', async ({ page }) => {
  await startDraw(page)
  for (let player = 1; player <= 5; player++) {
    await expect(page.getByText(`${player} of 5`, { exact: true })).toBeVisible()
    // A token taken by an earlier player is gone from the bag.
    await expect(faceDown(page)).toHaveCount(6 - player)
    // The turn says how to take a token, until one is taken.
    const hint = page.getByText('Tap a token or drag it out of the bag.', { exact: true })
    await expect(hint).toBeVisible()
    await faceDown(page).first().tap()
    await expect(faceDown(page)).toHaveCount(0)
    await expect(hint).toBeHidden()
    await button(page, player < 5 ? `Hide and pass to Seat ${player + 1}` : 'Hide and finish').click()
  }

  await expect(page.getByText('Everyone has drawn a token.', { exact: true })).toBeVisible()
  await button(page, 'Deal the tokens').click()
  await button(page, 'Setup').click()
  await expect(page.getByText('5 of 5 characters assigned', { exact: true })).toBeVisible()
})

test('a player can stir, put a token back or pull it out, and only the one released outside is theirs', async ({ page, context }) => {
  await startDraw(page)
  const session = await context.newCDPSession(page)
  const touch = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
  const ready = page.getByText('Release to reveal your character.', { exact: true })
  const cloth = page.locator('canvas').first()
  const token = button(page, 'Take face-down token 3')
  const pull = async () => {
    // Focus lifts this token above its neighbours before Chromium picks a touch target.
    await token.focus()
    await token.tap({ trial: true })
    const box = await token.boundingBox()
    await touch('touchStart', { x: box.x + box.width / 2, y: box.y + box.height / 2 })
    await touch('touchMove', { x: 195, y: 210 })
    await expect(token).toHaveAttribute('data-held', 'out')
    await expect(ready).toBeVisible()
    await expect(cloth).toBeVisible()
    await expect(page.getByRole('img')).toHaveCount(0)
  }

  await pull()
  await touch('touchMove', { x: 195, y: 420 })
  await expect(ready).toBeHidden()
  await touch('touchEnd')
  await expect(faceDown(page)).toHaveCount(5)
  await pull()
  await touch('touchCancel')
  await expect(ready).toBeHidden()
  await expect(cloth).toBeHidden()
  await expect(faceDown(page)).toHaveCount(5)

  await pull()
  await touch('touchEnd')
  const pass = button(page, 'Hide and pass to Seat 2')
  await expect(pass).toBeVisible()
  await expect.poll(async () => (await storedGame(page)).draw.tokens.map(t => !!t.seat)).toEqual([false, false, true, false, false])
  // Chromium can drop a simulated tap after the CDP drag sequence. The shake test
  // covers a touch handoff without mixing the two input methods.
  await pass.click()
  await expect(faceDown(page)).toHaveCount(4)
  await expect(token).toHaveCount(0)
  await expect(page.getByRole('img')).toHaveCount(0)
})

test('a full bag keeps every token reachable on a small phone, including with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await startDraw(page, 20)
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion })
    await expect(faceDown(page)).toHaveCount(20)
    await expect.poll(() => faceDown(page).evaluateAll(tokens => tokens.every(el => {
      const box = el.getBoundingClientRect()
      return el.offsetWidth >= 44 && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    }))).toBe(true)
  }
  await expect(page.getByText('Tap a token to take it.', { exact: true })).toBeVisible()
  await expect(button(page, 'Mix tokens')).toHaveCount(0)
  await faceDown(page).first().press('Enter')
  await expect(button(page, 'Hide and pass to Seat 2')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('img')).toHaveCount(0)
  await expect(faceDown(page)).toHaveCount(0)
})

test('the bag is filled from the token keys, a long press puts a character in twice, and a tap outside keeps what was saved', async ({ page }) => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  const count = page.getByText(/^\d+ players?$/).first()
  for (let now; (now = Number((await count.textContent()).match(/\d+/)[0])) !== 5;) {
    await button(page, now < 5 ? 'More players' : 'Fewer players').click()
  }
  // No characters chosen opens the grimoire with an empty bag, and the setup window fills it.
  await button(page, 'Open grimoire').click()
  await button(page, 'Setup').click()
  await button(page, 'Fill the bag').click()
  const drawer = page.getByRole('dialog', { name: 'Fill the bag' })
  await expect(drawer.getByText('0 of 5', { exact: true })).toBeVisible()
  await expect(button(drawer, 'Save')).toBeDisabled()

  // A key goes in on a tap and comes back out on another, and a long press puts in one more copy.
  for (const name of ['Imp', 'Chef', 'Monk']) await button(drawer, name).click()
  await expect(drawer.getByText('3 of 5', { exact: true })).toBeVisible()
  await button(drawer, 'Monk').click()
  await expect(button(drawer, 'Monk')).toHaveAttribute('aria-pressed', 'false')
  await button(drawer, 'Imp').click({ delay: 800 })
  await expect(drawer.getByText('3 of 5', { exact: true })).toBeVisible()
  await expect(button(drawer, 'Imp')).toHaveAttribute('aria-pressed', 'true')
  // A full bag takes no more keys, and a ticked one still comes out.
  for (const name of ['Monk', 'Baron']) await button(drawer, name).click()
  await expect(drawer.getByText('5 of 5', { exact: true })).toBeVisible()
  await expect(button(drawer, 'Poisoner')).toBeDisabled()
  await button(drawer, 'Baron').click()
  await button(drawer, 'Save').click()
  await expect(drawer).toBeHidden()

  // It opens again on the bag saved, and a tap outside it discards.
  await button(page, 'Fill the bag').click()
  await expect(drawer.getByText('4 of 5', { exact: true })).toBeVisible()
  await button(drawer, 'Poisoner').click()
  await page.mouse.click(195, 20)
  await expect(drawer).toBeHidden()
  await button(page, 'Fill the bag').click()
  await expect(drawer.getByText('4 of 5', { exact: true })).toBeVisible()
  await expect(button(drawer, 'Poisoner')).toHaveAttribute('aria-pressed', 'false')
})

test('Shuffle in the bag drawer draws a setup for its seats, as the new game sheet does', async ({ page }) => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  const count = page.getByText(/^\d+ players?$/).first()
  for (let now; (now = Number((await count.textContent()).match(/\d+/)[0])) !== 7;) {
    await button(page, now < 7 ? 'More players' : 'Fewer players').click()
  }
  await button(page, 'Open grimoire').click()
  await button(page, 'Setup').click()
  await button(page, 'Fill the bag').click()
  const drawer = page.getByRole('dialog', { name: 'Fill the bag' })
  await button(drawer, 'Shuffle characters').click()
  await expect(drawer.getByText('7 of 7', { exact: true })).toBeVisible()
  // Seven players take five Townsfolk, no Outsider unless a Baron is in, one Minion and the Imp.
  await expect(button(drawer, 'Imp')).toHaveAttribute('aria-pressed', 'true')
  await button(drawer, 'Save').click()
  await expect(drawer).toBeHidden()
  await button(page, 'Fill the bag').click()
  await expect(drawer.getByText('7 of 7', { exact: true })).toBeVisible()
})

test('the Storyteller chooses the Townsfolk the Drunk sees with the characters, and its player draws it', async ({ page }) => {
  // With full motion the bag's tokens can keep moving, and a click waits for its token to stop.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  const count = page.getByText(/^\d+ players?$/).first()
  for (let now; (now = Number((await count.textContent()).match(/\d+/)[0])) !== 3;) {
    await button(page, now < 3 ? 'More players' : 'Fewer players').click()
  }
  for (const name of ['Drunk', 'Imp', 'Chef']) await button(page, name).click()

  // While choosing the characters, the Storyteller may pick what the Drunk sees, never a
  // Townsfolk already in the bag. Left alone, the bag picks.
  await button(page, 'Choose what the Drunk sees').click()
  const picker = page.getByRole('dialog', { name: 'What the Drunk sees' })
  await expect(button(picker, 'Chef')).toHaveCount(0)
  await expect(button(picker, 'Clear choice')).toHaveCount(0)
  // One key chooses and closes; Clear choice, once there is one, hands it back to the bag.
  await button(picker, 'Monk').click()
  await expect(picker).toBeHidden()
  await button(page, 'Drunk sees: Monk').click()
  await expect(button(picker, 'Monk')).toHaveAttribute('aria-pressed', 'true')
  await button(picker, 'Clear choice').click()
  await expect(picker).toBeHidden()
  await button(page, 'Choose what the Drunk sees').click()
  await expect(button(picker, 'Monk')).not.toHaveAttribute('aria-pressed', 'true')
  await button(picker, 'Monk').click()
  await button(page, 'Drunk sees: Monk').click()
  await button(picker, 'Close').click()
  await button(page, 'Open grimoire').click()
  // The setup window only deals the bag.
  await expect(button(page, 'Drunk sees: Monk')).toHaveCount(0)

  await button(page, 'Let players draw').click()
  await button(page, 'Start').click()
  const seen = []
  for (let player = 1; player <= 3; player++) {
    await faceDown(page).first().click()
    await expect(button(page, player < 3 ? `Hide and pass to Seat ${player + 1}` : 'Hide and finish')).toBeEnabled()
    seen.push((await page.getByRole('img', { name: /^(Monk|Imp|Chef|Drunk)\./ }).getAttribute('aria-label')).split('.')[0])
    await button(page, player < 3 ? `Hide and pass to Seat ${player + 1}` : 'Hide and finish').click()
  }
  expect(seen.sort()).toEqual(['Chef', 'Imp', 'Monk'])

  // The Drunk sits as the Monk it saw.
  await button(page, 'Deal the tokens').click()
  await expect(page.getByRole('button', { name: /^Seat \d, Monk$/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /^Seat \d, Drunk$/ })).toHaveCount(0)
})

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 810, height: 1080 } })

  test('tapping the name holds the field still, and the keyboard shrinks the bag only as far as it must', async ({ page }) => {
    await open(page, '/new')
    await button(page, 'Trouble Brewing').click()
    await button(page, 'Shuffle characters').click()
    await button(page, 'Open grimoire').click()
    await button(page, 'Let players draw').click()
    await button(page, 'Start').click()
    const name = page.getByRole('textbox', { name: 'Player name', exact: true })
    // The turn slides in, so the field is measured once its CSS animation has come to rest.
    await name.evaluate((el) => Promise.all(
      document.getAnimations()
        .filter((a) => a.effect instanceof KeyframeEffect && a.effect.target?.contains(el))
        .map((a) => a.finished),
    ))
    const before = await name.boundingBox()
    await name.tap()
    await expect(name).toBeFocused()
    expect(await name.boundingBox()).toEqual(before)

    // Desktop automation has no software keyboard, so only the visual viewport shrinks, as on a tablet.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 700 })
      visualViewport.dispatchEvent(new Event('resize'))
    })
    await expect.poll(async () => (await name.boundingBox()).y + (await name.boundingBox()).height).toBeLessThanOrEqual(700)
    await expect(faceDown(page).first()).toBeVisible()
  })
})
