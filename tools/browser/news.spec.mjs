import { expect, test } from '@playwright/test'

import { open } from './app.mjs'
import { stringsIn } from './locales.mjs'

test.use({ serviceWorkers: 'block' })

const { news } = stringsIn('en')
const [newest] = Object.keys(news)
const button = (page, name) => page.getByRole('button', { name, exact: true })

test('What\'s new opens from Home\'s corner on the newest change', async ({ page }) => {
  await open(page, '/')
  // A first visit has its own prompt at the top, so the corner waits until it is dismissed.
  await expect(button(page, 'What\'s new')).toHaveCount(0)
  await button(page, 'Close').click()
  await button(page, 'What\'s new').click()
  const sheet = page.getByRole('dialog', { name: 'What\'s new' })
  await expect(sheet.getByText(news[newest], { exact: true })).toBeVisible()
  await button(page, 'Close').click()
  await expect(sheet).toHaveCount(0)
})
