import type { AccessConfig } from './access'
import { accessCheck, accessConfig } from './access'

const team = 'https://grimoire.cloudflareaccess.com'
const aud = 'a1b2c3d4e5f6'
const config: AccessConfig = { teamDomain: team, aud, emails: ['owner@example.com'] }
const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const

const base64url = (bytes: Uint8Array | string) =>
  btoa(String.fromCharCode(...(typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const makeKey = async (kid: string) => {
  const pair = await crypto.subtle.generateKey({ ...rsa, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  return { kid, privateKey: pair.privateKey, jwk: { kid, kty: 'RSA', alg: 'RS256', use: 'sig', n: jwk.n, e: jwk.e } }
}

type Key = Awaited<ReturnType<typeof makeKey>>
let first: Key
let second: Key
beforeAll(async () => {
  first = await makeKey('first')
  second = await makeKey('second')
})

const clock = Date.UTC(2026, 11, 7, 12)
const seconds = clock / 1000

const sign = async (key: Key, claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}) => {
  const head = base64url(JSON.stringify({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header }))
  const body = base64url(JSON.stringify({
    iss: team, aud: [aud], email: 'Owner@Example.com', iat: seconds - 10, nbf: seconds - 10, exp: seconds + 3600, type: 'app', ...claims,
  }))
  const signature = new Uint8Array(await crypto.subtle.sign(rsa, key.privateKey, new TextEncoder().encode(`${head}.${body}`)))
  return `${head}.${body}.${base64url(signature)}`
}

// A team whose published keys the test changes, and a count of how often they were asked for.
const makeTeam = (published: () => readonly Key[]) => {
  const asked: string[] = []
  let now = clock
  const check = accessCheck({
    fetch: async url => {
      asked.push(url)
      return Response.json({ keys: published().map(key => key.jwk), public_cert: { kid: 'x', cert: 'PEM' } })
    },
    now: () => now,
  })
  return { check, asked, tick: (ms: number) => { now += ms } }
}

describe('the Access check', () => {
  it('lets a current token for this application and address through', async () => {
    const { check, asked } = makeTeam(() => [first, second])
    expect(await check(await sign(first), config)).toBe(true)
    expect(await check(await sign(second, { aud }), config)).toBe(true)
    expect(asked).toEqual([`${team}/cdn-cgi/access/certs`])
  })

  it('turns away a token for another application or team', async () => {
    const { check } = makeTeam(() => [first])
    expect(await check(await sign(first, { aud: ['another'] }), config)).toBe(false)
    expect(await check(await sign(first, { aud: 'another' }), config)).toBe(false)
    expect(await check(await sign(first, { aud: undefined }), config)).toBe(false)
    expect(await check(await sign(first, { iss: 'https://other.cloudflareaccess.com' }), config)).toBe(false)
    expect(await check(await sign(first, { iss: 'grimoire.cloudflareaccess.com' }), config)).toBe(false)
  })

  it('turns away a token out of its time, beyond a minute either side', async () => {
    const { check } = makeTeam(() => [first])
    expect(await check(await sign(first, { exp: seconds - 61 }), config)).toBe(false)
    expect(await check(await sign(first, { exp: seconds - 30 }), config)).toBe(true)
    expect(await check(await sign(first, { exp: undefined }), config)).toBe(false)
    expect(await check(await sign(first, { exp: String(seconds + 3600) }), config)).toBe(false)
    expect(await check(await sign(first, { nbf: seconds + 120 }), config)).toBe(false)
    expect(await check(await sign(first, { nbf: 'soon' }), config)).toBe(false)
  })

  it('takes RS256 alone', async () => {
    const { check } = makeTeam(() => [first])
    const good = await sign(first)
    const [, body] = good.split('.')
    expect(await check(`${base64url(JSON.stringify({ alg: 'none', kid: 'first' }))}.${body}.`, config)).toBe(false)
    expect(await check(`${base64url(JSON.stringify({ alg: 'none', kid: 'first' }))}.${body}.${good.split('.')[2]}`, config)).toBe(false)
    expect(await check(await sign(first, {}, { alg: 'HS256' }), config)).toBe(false)
    // A shared secret made from the public key, the classic confusion, is refused before any key is used.
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(JSON.stringify(first.jwk)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const head = base64url(JSON.stringify({ alg: 'HS256', kid: 'first' }))
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${head}.${body}`)))
    expect(await check(`${head}.${body}.${base64url(mac)}`, config)).toBe(false)
  })

  it('refuses a key the team did not publish, asking again at most once', async () => {
    const stranger = await makeKey('stranger')
    const { check, asked, tick } = makeTeam(() => [first])
    expect(await check(await sign(first), config)).toBe(true)
    tick(20_000)
    expect(await check(await sign(stranger), config)).toBe(false)
    expect(asked).toHaveLength(2)
    expect(await check(await sign(stranger), config)).toBe(false)
    expect(asked).toHaveLength(2)
    // A key that only names a known id is still not the team's.
    expect(await check(await sign(stranger, {}, { kid: 'first' }), config)).toBe(false)
  })

  it('picks up a rotated key', async () => {
    let published = [first]
    const { check, asked, tick } = makeTeam(() => published)
    expect(await check(await sign(first), config)).toBe(true)
    published = [first, second]
    tick(20_000)
    expect(await check(await sign(second), config)).toBe(true)
    expect(asked).toHaveLength(2)
    tick(11 * 60_000)
    expect(await check(await sign(second), config)).toBe(true)
    expect(asked).toHaveLength(3)
  })

  it('refuses a tampered token', async () => {
    const { check } = makeTeam(() => [first])
    const [head, , signature] = (await sign(first)).split('.')
    const body = base64url(JSON.stringify({ iss: team, aud: [aud], email: 'owner@example.com', exp: seconds + 3600, admin: true }))
    expect(await check(`${head}.${body}.${signature}`, config)).toBe(false)
    const good = await sign(first)
    const flipped = good.slice(0, -2) + (good.at(-2) === 'A' ? 'B' : 'A') + good.at(-1)
    expect(await check(flipped, config)).toBe(false)
  })

  it('refuses an address not on the list', async () => {
    const { check } = makeTeam(() => [first])
    expect(await check(await sign(first, { email: 'someone@example.com' }), config)).toBe(false)
    expect(await check(await sign(first, { email: undefined, common_name: 'service' }), config)).toBe(false)
    expect(await check(await sign(first, { email: ['owner@example.com'] }), config)).toBe(false)
  })

  it('never throws on what is not a token', async () => {
    const { check, asked } = makeTeam(() => [first])
    for (const token of [null, undefined, '', 'a.b', 'a.b.c.d', '...', '!!.??.**', 'eyJ.eyJ.x', `${base64url('[]')}.${base64url('{}')}.AA`,
      `${base64url('{"alg":"RS256","kid":"first"}')}.${base64url('not json')}.AA`, 'x'.repeat(20_000)]) {
      expect(await check(token, config)).toBe(false)
    }
    expect(asked).toEqual([])
  })

  it('fails closed when the keys cannot be had', async () => {
    const check = accessCheck({ fetch: async () => new Response('down', { status: 503 }), now: () => clock })
    expect(await check(await sign(first), config)).toBe(false)
    const broken = accessCheck({ fetch: async () => { throw new Error('offline') }, now: () => clock })
    expect(await broken(await sign(first), config)).toBe(false)
  })
})

describe('the Access configuration', () => {
  it('reads the secrets', () => {
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: `${team}/`, ACCESS_AUD: ` ${aud} `, ADMIN_EMAILS: 'Owner@Example.com, ,other@example.com' }))
      .toEqual({ teamDomain: team, aud, emails: ['owner@example.com', 'other@example.com'] })
  })

  it('is missing when any value is', () => {
    expect(accessConfig({})).toBeUndefined()
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud })).toBeUndefined()
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: team, ADMIN_EMAILS: 'owner@example.com' })).toBeUndefined()
    expect(accessConfig({ ACCESS_AUD: aud, ADMIN_EMAILS: 'owner@example.com' })).toBeUndefined()
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: 'grimoire', ACCESS_AUD: aud, ADMIN_EMAILS: 'owner@example.com' })).toBeUndefined()
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: 'http://grimoire.cloudflareaccess.com', ACCESS_AUD: aud, ADMIN_EMAILS: 'owner@example.com' })).toBeUndefined()
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud, ADMIN_EMAILS: ' , ' })).toBeUndefined()
  })
})
