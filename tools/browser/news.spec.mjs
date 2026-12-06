import { expect, test } from '@playwright/test'

import { open } from './app.mjs'
import { stringsIn } from './locales.mjs'

test.use({ serviceWorkers: 'block' })

const { news } = stringsIn('en')
const [newest] = Object.keys(news)
const button = (page, name) => page.getByRole('button', { name, exact: true })

test('What\'s new starts read on a first visit, and marks a newer day for a device that has played', async ({ page }) => {
  await open(page, '/')
  // A first visit has its own prompt at the top, so the corner waits until it is dismissed.
  await button(page, 'Close').click()
  await expect(button(page, 'What\'s new')).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('botcgrimoire-news-seen'))).toBe(newest.slice(0, 10))

  // A device that played before this page existed has read nothing on it.
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  await button(page, 'Open grimoire').click()
  await expect(page.locator('[data-seat-context-target]').first()).toBeVisible()
  await page.evaluate(() => localStorage.removeItem('botcgrimoire-news-seen'))
  await open(page, '/')
  await button(page, 'What\'s new, unread').click()
  const sheet = page.getByRole('dialog', { name: 'What\'s new' })
  await expect(sheet.getByText(news[newest], { exact: true })).toBeVisible()
  await button(page, 'Close').click()
  await expect(button(page, 'What\'s new')).toBeVisible()
  await open(page, '/')
  await expect(button(page, 'What\'s new')).toBeVisible()
})
