import { expect, test } from '@playwright/test'

import { open } from './app.mjs'
import { localDay, readUsage, usagePath } from '../../src/store/usageProtocol.ts'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' })

// The Worker's side is its own; here the site answers as it will, and every bundle is kept to read.
const capture = async page => {
  const bundles = []
  await page.route(`**${usagePath}`, async route => {
    const request = route.request()
    expect(request.method()).toBe('POST')
    expect(request.headers()['content-type']).toBe('application/json')
    bundles.push(request.postDataJSON())
    await route.fulfill({ status: 204 })
  })
  return bundles
}

// An hour later, as far as the device's record says, so the next turn may send.
const anHourLater = page => page.evaluate(async () => {
  const request = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
  const db = await request(indexedDB.open('botcgrimoire'))
  try {
    const store = db.transaction('settings', 'readwrite').objectStore('settings')
    const kept = await request(store.get('usage'))
    if (kept) await request(store.put({ ...kept, sentAt: Date.now() - 3_600_001 }, 'usage'))
  } finally {
    db.close()
  }
})
const stored = (page, key = 'usage') => page.evaluate(async key => {
  const request = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
  const db = await request(indexedDB.open('botcgrimoire'))
  try {
    return await request(db.transaction('settings').objectStore('settings').get(key))
  } finally {
    db.close()
  }
}, key)
// The page is put away, as when the Storyteller switches app.
const putAway = page => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))

// Every bundle is one the Worker keeps whole: nothing it would drop, so nothing unlisted.
const expectProtocol = bundle => {
  const today = localDay(new Date())
  expect(readUsage(bundle, today)).toEqual(bundle)
}

test('counts go out on their own, hold nothing typed, and stop when the switch is off', async ({ page }) => {
  const bundles = await capture(page)
  await open(page, '/')
  await expect.poll(() => bundles.length).toBe(1)
  expectProtocol(bundles[0])
  expect(bundles[0].days.at(-1).counts).toMatchObject({ 'app.visit': 1, 'app.open': 1 })

  // A game, with a name typed on the way.
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await page.getByRole('button', { name: 'Shuffle characters', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  await page.getByRole('button', { name: 'Deal at random', exact: true }).click()
  const game = new URL(page.url()).pathname.split('/').at(-1)
  const seats = page.locator('[data-seat-context-target]')
  await seats.first().getByRole('button').first().click()
  await page.getByRole('button', { name: 'Rename player', exact: true }).click()
  const name = page.getByRole('textbox', { name: 'Player name', exact: true })
  await name.fill('Zebulon Quartz')
  await name.press('Enter')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Setup', exact: true }).click()
  await page.getByRole('button', { name: 'Start the first night', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Night 1', exact: true })).toBeVisible()

  // Within the hour nothing more leaves; after it, putting the app away sends what waited.
  await putAway(page)
  await page.waitForTimeout(500)
  expect(bundles).toHaveLength(1)
  await anHourLater(page)
  await putAway(page)
  await expect.poll(() => bundles.length).toBe(2)
  const sent = bundles[1]
  expectProtocol(sent)
  const day = sent.days.at(-1)
  expect(day.counts).toMatchObject({ 'game.play': expect.any(Number), 'setup.create': 1, 'setup.bag': 1, 'setup.dealRandom': 1, 'board.rename': 1, 'game.night': 1 })
  expect(day.games).toMatchObject({ 'setup.create': 1, 'game.night': 1 })
  expect(day.starts).toEqual([{ script: 'tb', seats: '5-7', n: 1 }])
  expect(Object.keys(day.characters).length).toBeGreaterThanOrEqual(5)
  const body = JSON.stringify(bundles)
  expect(body).not.toContain('Zebulon')
  expect(body).not.toContain(game)
  expect(body).not.toContain('Mozilla')

  // Settings has the switch on, with one sentence under it and nothing else.
  await open(page, '/settings')
  const toggle = page.getByRole('switch', { name: 'Send usage counts', exact: true })
  await expect(toggle).toBeChecked()
  await expect(page.getByText('These anonymous usage counts help improve the app. No personal data is collected: no names, no notes.')).toBeVisible()
  expect(await stored(page)).toBeDefined()

  // Off: what waited goes, and nothing leaves any more.
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await expect.poll(() => stored(page)).toBeUndefined()
  await open(page, '/')
  await anHourLater(page)
  await putAway(page)
  await page.waitForTimeout(4_000)
  expect(await stored(page)).toBeUndefined()
  expect(bundles).toHaveLength(2)

  // And it stays off after a reload.
  await open(page, '/settings')
  await expect(page.getByRole('switch', { name: 'Send usage counts', exact: true })).not.toBeChecked()
  expect(bundles).toHaveLength(2)
})

test('changing the theme in an older tab leaves usage counts off', async ({ page, context }) => {
  const other = await context.newPage()
  const toggle = p => p.getByRole('switch', { name: 'Send usage counts', exact: true })
  const forest = p => p.getByRole('radio', { name: 'The woodland', exact: true })
  await open(page, '/settings')
  await open(other, '/settings')
  await expect(toggle(other)).toBeChecked()
  await expect.poll(() => stored(page)).toBeDefined()
  await toggle(page).click()
  await expect.poll(() => stored(page)).toBeUndefined()
  await forest(other).check()
  await expect.poll(async () => (await stored(other, 'settings'))?.boardColour).toBe('forest')
  await open(page, '/settings')
  await expect(forest(page)).toBeChecked()
  await expect(toggle(page)).not.toBeChecked()
  await expect(await stored(page)).toBeUndefined()
})
