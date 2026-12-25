import type { AdminEnv } from './route'
import { adminRoutes } from './route'
import type { ShelfStats } from './stats'

const team = 'https://grimoire.cloudflareaccess.com'
const aud = 'a1b2c3d4e5f6'
const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const
const clock = Date.UTC(2026, 11, 7, 12)
const access: AdminEnv = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud, ADMIN_EMAILS: 'owner@example.com' }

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
