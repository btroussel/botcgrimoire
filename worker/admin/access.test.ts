import type { AccessConfig } from './access'
import { accessCheck } from './access'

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

  it('fails closed when the keys cannot be had', async () => {
    const check = accessCheck({ fetch: async () => new Response('down', { status: 503 }), now: () => clock })
    expect(await check(await sign(first), config)).toBe(false)
    const broken = accessCheck({ fetch: async () => { throw new Error('offline') }, now: () => clock })
    expect(await broken(await sign(first), config)).toBe(false)
  })
})
