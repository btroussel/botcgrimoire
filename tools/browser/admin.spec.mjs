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
