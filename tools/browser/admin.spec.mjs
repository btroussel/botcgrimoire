import { createRequire } from 'node:module'

import { expect, test } from '@playwright/test'

import { open } from './app.mjs'

test.use({ serviceWorkers: 'block' })

// The test server runs the Worker as production does, with none of the admin's secrets, so the
// admin stays shut. A developer's .dev.vars that sets ADMIN_LOCAL would open it here: keep that
// to the command line (docs/admin.md).
test('the admin stays shut with no Access set up, and the app around it works', async ({ page, request }) => {
  for (const path of ['/admin', '/admin/', '/api/admin/stats?days=7', '/admin/anything']) {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status(), path).toBe(503)
    expect(await response.text()).toBe('Admin is not set up')
    expect(response.headers()['cache-control']).toBe('no-store')
  }
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Disallow: /admin')

  await open(page, '/')
  await expect(page.getByRole('heading', { name: 'BotC Grimoire', exact: true })).toBeVisible()
})

// A separate local Worker lets a browser exercise the actual document and its policy while
// the shared test server above stays closed. Never read a developer's analytics account.
test('the private page renders its own assets and filters the sample on a phone', async ({ page }) => {
  const { createTestHarness } = createRequire(import.meta.url)('wrangler')
  const host = createTestHarness({ workers: [{
    configPath: './wrangler.jsonc', vars: { ADMIN_LOCAL: '1' }, secrets: { ANALYTICS_TOKEN: '' },
  }] })
  try {
    const { url } = await host.listen()
    const requests = []
    page.on('request', request => requests.push(new URL(request.url()).pathname))
    await page.setViewportSize({ width: 360, height: 760 })
    await page.goto(new URL('/admin?days=90', url).href)
    await expect(page.getByText('Sample data')).toBeVisible()
    await expect(page.getByRole('status')).toContainText('Updated')
    expect(await page.evaluate(async () => [...await document.fonts.ready].filter(face => face.status === 'loaded').length)).toBe(3)
    const chart = page.getByRole('slider', { name: 'Daily activity' })
    await chart.press('Home')
    await expect(chart).toHaveValue('0')
    await expect(chart).toHaveAttribute('aria-valuetext', /Devices .+Games started .+Real games/)
    await page.getByRole('link', { name: 'Games' }).click()
    await page.getByRole('button', { name: 'Real game filters' }).click()
    await page.getByRole('combobox', { name: 'Play time' }).selectOption('60')
    await expect(page).toHaveURL(/days=90&minutes=60#games$/)
    await page.getByRole('button', { name: 'Reset filters' }).click()
    await expect(page).toHaveURL(/days=90#games$/)
    await page.getByRole('link', { name: 'Features' }).click()
    await page.locator('#card-counters summary').click()
    await page.getByRole('searchbox').fill('town.share')
    await expect(page.locator('#card-counters tbody tr')).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    expect(requests).toEqual(['/admin', '/api/admin/stats'])

    await page.getByRole('link', { name: 'Overview' }).click()
    await page.route('**/api/admin/stats*', route => route.fulfill({ status: 503 }), { times: 1 })
    await page.getByRole('button', { name: '7 days' }).click()
    await expect(page.getByRole('alert')).toContainText('503')
    await expect(page.getByRole('button', { name: '90 days' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(/days=90#overview$/)
    await page.getByRole('button', { name: 'Refresh statistics' }).click()
    await expect(page.getByRole('alert')).toBeHidden()
    await expect(page.getByRole('status')).toContainText('Updated')
  } finally {
    await host.close()
  }
})

test('usage counts are taken from the site\'s own pages alone', async ({ request, baseURL }) => {
  const day = new Date().toISOString().slice(0, 10)
  const bundle = JSON.stringify({
    v: 1, device: 'phone', mode: 'tab', browser: 'chrome', system: 'android', width: '360-399', height: '800-899',
    days: [{ day, build: 'none', locale: 'en', colour: 'burgundy', counts: { 'app.open': 1 }, games: {}, starts: [], ends: [], characters: {}, errors: [] }],
  })
  const send = (headers) => request.post('/api/usage', { data: bundle, headers: { 'Content-Type': 'application/json', ...headers } })
  const taken = await send({ Origin: baseURL })
  expect(taken.status()).toBe(204)
  expect(await taken.text()).toBe('')
  expect((await send({ Origin: 'https://elsewhere.example' })).status()).toBe(403)
  expect((await send({})).status()).toBe(403)
  expect((await request.get('/api/usage')).status()).toBe(405)
})
