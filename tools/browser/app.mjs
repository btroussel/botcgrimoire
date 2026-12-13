// Loading a page of the app. The export draws its controls before React has hydrated them, and
// they take no taps until the app marks the root as hydrated. Every load waits for that mark, so
// a first click lands on a live page however slow the runner, and no check reads the export.
import { expect } from '@playwright/test'

const hydrated = page => expect(page.locator('#root')).toHaveAttribute('data-hydrated')

export const open = async (page, url) => {
  const response = await page.goto(url)
  await hydrated(page)
  return response
}

export const reload = async page => {
  const response = await page.reload()
  await hydrated(page)
  return response
}

// The new game's player count, set one step at a time. Each step waits for the count to show it,
// so no click is chosen from a count that has not caught up.
export const choosePlayers = async (page, players, { count = /^\d+ players?$/, more = 'More players', fewer = 'Fewer players' } = {}) => {
  const shown = page.getByText(count).first()
  const read = async () => Number((await shown.textContent()).match(/\d+/)[0])
  for (let now; (now = await read()) !== players;) {
    await page.getByRole('button', { name: now < players ? more : fewer, exact: true }).click()
    await expect.poll(read).not.toBe(now)
  }
}

// Chromium draws only the window in front at full speed and slows the frames of the others, and a
// click waits for frames to see its target hold still. A spec with two windows brings the one it
// is about to use to the front, or each click there waits about two seconds.
export const front = page => page.bringToFront()

// The game as the database holds it.
export const storedGame = (page) => page.evaluate(async () => {
  const [{ name }] = await indexedDB.databases()
  const request = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
  const db = await request(indexedDB.open(name))
  try {
    const [game] = await request(db.transaction('games').objectStore('games').getAll())
    return game
  } finally {
    db.close()
  }
})

// Its last event. A change shows on screen before its write has landed, and a reload closes the
// page on a write still on its way, which loses the change. Nothing on a window's own screen says
// when its write has landed, so a spec that reloads right after an edit waits for it here.
export const lastStored = async (page) => (await storedGame(page))?.log.at(-1)

// The settings as the database holds them. A choice shows on screen before its write has landed,
// so a spec that loads another page right after one waits for it here.
export const storedSettings = (page) => page.evaluate(async () => {
  const [{ name }] = await indexedDB.databases()
  const request = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
  const db = await request(indexedDB.open(name))
  try {
    return await request(db.transaction('settings').objectStore('settings').get('settings'))
  } finally {
    db.close()
  }
})
