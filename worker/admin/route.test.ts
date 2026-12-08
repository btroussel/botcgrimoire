import type { AdminEnv } from './route'
import { adminRoutes, isAdminPath } from './route'
import type { ShelfStats } from './stats'
import { queryNames } from './stats'

const team = 'https://grimoire.cloudflareaccess.com'
const aud = 'a1b2c3d4e5f6'
const account = '0123456789abcdef0123456789abcdef'
const access: AdminEnv = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud, ADMIN_EMAILS: 'owner@example.com' }
const analytics: AdminEnv = { ANALYTICS_ACCOUNT_ID: account, ANALYTICS_TOKEN: 'secret-token' }
const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const
const clock = Date.UTC(2026, 11, 7, 12)

const base64url = (bytes: Uint8Array | string) =>
  btoa(String.fromCharCode(...(typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

let key: CryptoKeyPair
let jwk: JsonWebKey
beforeAll(async () => {
  key = await crypto.subtle.generateKey({ ...rsa, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']) as CryptoKeyPair
  jwk = await crypto.subtle.exportKey('jwk', key.publicKey)
})

const token = async (email = 'owner@example.com') => {
  const head = base64url(JSON.stringify({ alg: 'RS256', kid: 'k1' }))
  const body = base64url(JSON.stringify({ iss: team, aud: [aud], email, nbf: clock / 1000 - 5, exp: clock / 1000 + 600 }))
  const signature = new Uint8Array(await crypto.subtle.sign(rsa, key.privateKey, new TextEncoder().encode(`${head}.${body}`)))
  return `${head}.${body}.${base64url(signature)}`
}

const shelf: ShelfStats = { scripts: 2, bytes: 100, weight: 4096, deposits: [] }

// The admin with a clock, the team's keys and a SQL API that answers every query with no rows.
const makeAdmin = () => {
  const sql: string[] = []
  let now = clock
  const serve = adminRoutes({
    fetch: async (url, init) => {
      if (url === `${team}/cdn-cgi/access/certs`) return Response.json({ keys: [{ ...jwk, kid: 'k1', alg: 'RS256', use: 'sig' }] })
      sql.push(String(init?.body))
      return Response.json({ meta: [], data: [], rows: 0 })
    },
    now: () => now,
  })
  const ask = async (address: string, env: AdminEnv, headers: Record<string, string> = {}, method = 'GET', shelved = async () => shelf) => {
    const request = new Request(address, { method, headers })
    return serve(request, new URL(request.url), env, shelved)
  }
  return { ask, sql, tick: (ms: number) => { now += ms } }
}

const site = 'https://botcgrimoire.com'

describe('the admin routes', () => {
  it('cover the page and its API, and nothing of the app', () => {
    for (const path of ['/admin', '/admin/', '/admin/x', '/api/admin', '/api/admin/stats']) expect(isAdminPath(path)).toBe(true)
    for (const path of ['/', '/administrator', '/api/usage', '/api/scripts', '/api/adminx', '/settings']) expect(isAdminPath(path)).toBe(false)
  })

  it('stay shut while Access is not set up', async () => {
    const { ask } = makeAdmin()
    for (const path of ['/admin', '/api/admin/stats', '/admin/x']) {
      for (const env of [{}, analytics, { ...access, ADMIN_EMAILS: '' }, { ...access, ACCESS_AUD: undefined }]) {
        const response = await ask(`${site}${path}`, env as AdminEnv, { 'Cf-Access-Jwt-Assertion': await token() })
        expect(response.status).toBe(503)
        expect(await response.text()).toBe('Admin is not set up')
        expect(response.headers.get('Cache-Control')).toBe('no-store')
      }
    }
  })

  it('turn away a request without Access\'s word for an allowed address, saying no more', async () => {
    const { ask } = makeAdmin()
    for (const headers of [{}, { 'Cf-Access-Jwt-Assertion': 'nonsense' }, { 'Cf-Access-Jwt-Assertion': await token('someone@example.com') }]) {
      for (const path of ['/admin', '/api/admin/stats']) {
        const response = await ask(`${site}${path}`, access, headers)
        expect(response.status).toBe(403)
        expect(await response.text()).toBe('Forbidden')
        expect(response.headers.get('X-Robots-Tag')).toContain('noindex')
      }
    }
  })

  it('serve the page under a strict policy', async () => {
    const { ask } = makeAdmin()
    const response = await ask(`${site}/admin`, access, { 'Cf-Access-Jwt-Assertion': await token() })
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8')
    const policy = response.headers.get('Content-Security-Policy')!
    expect(policy).toMatch(/^default-src 'none'; script-src 'nonce-[A-Za-z0-9+/=]{24}'; style-src 'nonce-/)
    const nonce = /'nonce-([^']+)'/.exec(policy)![1]!
    expect(await response.text()).toContain(`<script nonce="${nonce}">`)
    for (const [name, value] of [['Cache-Control', 'no-store'], ['X-Content-Type-Options', 'nosniff'], ['Referrer-Policy', 'no-referrer'], ['X-Frame-Options', 'DENY']]) {
      expect(response.headers.get(name!)).toBe(value)
    }
    expect(response.headers.get('X-Robots-Tag')).toContain('noindex')
    // A fresh nonce each time.
    const again = await ask(`${site}/admin/`, access, { 'Cf-Access-Jwt-Assertion': await token() })
    expect(again.headers.get('Content-Security-Policy')).not.toBe(policy)
  })

  it('answer the overview from the SQL API, remembered for a minute', async () => {
    const { ask, sql, tick } = makeAdmin()
    const headers = { 'Cf-Access-Jwt-Assertion': await token() }
    const response = await ask(`${site}/api/admin/stats?days=7&locale=fr`, { ...access, ...analytics }, headers)
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    const stats = await response.json() as Record<string, unknown>
    expect(stats).toMatchObject({ sample: false, days: 7, locale: 'fr', from: '2026-12-01', to: '2026-12-07', shelf })
    expect(sql).toHaveLength(queryNames.length)
    await ask(`${site}/api/admin/stats?days=7&locale=fr`, { ...access, ...analytics }, headers)
    expect(sql).toHaveLength(queryNames.length)
    tick(61_000)
    await ask(`${site}/api/admin/stats?days=7&locale=fr`, { ...access, ...analytics }, headers)
    expect(sql).toHaveLength(2 * queryNames.length)
  })

  it('say analytics is not set up in each card, and still show the shelf', async () => {
    const { ask, sql } = makeAdmin()
    const stats = await (await ask(`${site}/api/admin/stats`, access, { 'Cf-Access-Jwt-Assertion': await token() })).json() as Record<string, unknown>
    expect(stats.sample).toBe(false)
    expect(stats.daily).toEqual({ error: expect.stringMatching(/^Analytics is not set up/) })
    expect(stats.shelf).toEqual(shelf)
    expect(sql).toEqual([])
  })

  it('show an unreadable shelf as its card\'s error', async () => {
    const { ask } = makeAdmin()
    const response = await ask(`${site}/api/admin/stats`, access, { 'Cf-Access-Jwt-Assertion': await token() }, 'GET', async () => { throw new Error('gone') })
    expect((await response.json() as Record<string, unknown>).shelf).toEqual({ error: 'The shelf could not be read.' })
  })

  it('refuse other methods, addresses and parameters', async () => {
    const { ask } = makeAdmin()
    const headers = { 'Cf-Access-Jwt-Assertion': await token() }
    expect((await ask(`${site}/admin`, access, headers, 'POST')).status).toBe(405)
    expect((await ask(`${site}/api/admin/other`, access, headers)).status).toBe(404)
    expect((await ask(`${site}/admin/x`, access, headers)).status).toBe(404)
    expect((await ask(`${site}/api/admin/stats?days=30`, access, headers)).status).toBe(400)
    expect((await ask(`${site}/api/admin/stats?locale=fr'--`, access, headers)).status).toBe(400)
  })

  it('open on a developer\'s machine that asks for it, with sample data when there is no store', async () => {
    const { ask, sql } = makeAdmin()
    expect((await ask('http://localhost:8787/admin', { ADMIN_LOCAL: '1' })).status).toBe(200)
    const stats = await (await ask('http://127.0.0.1:8787/api/admin/stats?days=90', { ADMIN_LOCAL: '1' })).json() as Record<string, unknown>
    expect(stats.sample).toBe(true)
    expect(sql).toEqual([])
    // With the store's secrets, the real counts, even locally.
    const real = await (await ask('http://localhost:8787/api/admin/stats', { ADMIN_LOCAL: '1', ...analytics })).json() as Record<string, unknown>
    expect(real.sample).toBe(false)
    expect(sql).toHaveLength(queryNames.length)
  })

  it('never skip Access on the site, or locally without the developer\'s word', async () => {
    const { ask } = makeAdmin()
    expect((await ask(`${site}/admin`, { ADMIN_LOCAL: '1' })).status).toBe(503)
    expect((await ask(`${site}/admin`, { ...access, ADMIN_LOCAL: '1' })).status).toBe(403)
    expect((await ask(`${site}/api/admin/stats`, { ...access, ADMIN_LOCAL: '1' }, { Host: 'localhost' })).status).toBe(403)
    expect((await ask('http://localhost:8787/admin', {})).status).toBe(503)
    expect((await ask('http://localhost:8787/admin', { ADMIN_LOCAL: 'true' })).status).toBe(503)
    expect((await ask('http://localhost.evil.example/admin', { ...access, ADMIN_LOCAL: '1' })).status).toBe(403)
  })
})
