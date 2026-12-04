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
