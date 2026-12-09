import { usageLimits, usageVersion } from '../src/store/usageProtocol'
import type { UsagePoint } from './usage'
import { hostPoints, receiveUsage, usageKinds, usageLayout, usageRows } from './usage'

const today = '2026-12-07'
const site = 'https://botcgrimoire.com'
const address = '203.0.113.9'
const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'

const aDay = (over: Record<string, unknown> = {}) => ({
  day: '2026-12-06', build: 'bef17b8', locale: 'fr', colour: 'burgundy',
  counts: { 'app.open': 1, 'game.play': 3, 'made.up': 9 },
  games: { 'game.play': 2 },
  starts: [{ script: 'tb', seats: '8-10', n: 1 }],
  ends: [{ script: 'tb', seats: '8-10', nights: '3', minutes: '60-90', winner: 'good', named: 'most', actions: '50-99', deaths: '4-6', n: 2, joined: 1 }],
  lefts: [{ script: 'bmr', seats: '5-7', nights: '1', minutes: '0-15', winner: 'none', n: 1 }],
  characters: { imp: 1, washerwoman: 1 },
  errors: [{ kind: 'error', name: 'TypeError', message: 'x is not a function', at: 'entry-3f9c.js:1:2345', area: 'game', build: 'bef17b8', n: 2 }],
  note: 'Alice is the Imp',
  ...over,
})

const bundle = (days: readonly unknown[] = [aDay()], over: Record<string, unknown> = {}) => ({
  v: usageVersion, device: 'phone', mode: 'installed', browser: 'safari', system: 'ios', width: '360-399', height: '800-899',
  id: 'device-1234', days, ...over,
})

const post = (body: string, headers: Record<string, string> = {}, method = 'POST') => new Request(`${site}/api/usage`, {
  method,
  headers: {
    Origin: site, 'Content-Type': 'application/json', 'CF-Connecting-IP': address, 'User-Agent': agent,
    ...(method === 'POST' ? { 'Content-Length': String(new TextEncoder().encode(body).byteLength) } : {}),
    ...headers,
  },
  ...(method === 'POST' ? { body } : {}),
})

const makeUsage = (over: { allow?: boolean; country?: string; store?: boolean } = {}) => {
  const rows: UsagePoint[] = []
  const keys: string[] = []
  const usage = {
    store: over.store === false ? undefined : { writeDataPoint: (row: UsagePoint) => { rows.push(row) } },
    limit: { limit: async ({ key }: { key: string }) => { keys.push(key); return { success: over.allow ?? true } } },
    country: over.country ?? 'FR',
    today,
  }
  return { usage, rows, keys }
}

const send = async (request: Request, over: Parameters<typeof makeUsage>[0] = {}) => {
  const made = makeUsage(over)
  const response = await receiveUsage(request, new URL(request.url), made.usage)
  return { ...made, response }
}

describe('receiving usage counts', () => {
  it('writes a bundle as rows and answers with nothing', async () => {
    const { response, rows } = await send(post(JSON.stringify(bundle())))
    expect(response.status).toBe(204)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.text()).toBe('')
    expect(rows.map(row => row.indexes[0])).toEqual(['day', 'count', 'count', 'start', 'end', 'left', 'character', 'character', 'error'])
  })

  it('lays every row out the same way', async () => {
    const { rows } = await send(post(JSON.stringify(bundle())))
    const context = ['2026-12-06', 'bef17b8', 'fr', 'phone', 'installed', 'safari', 'ios', '360-399', '800-899', 'FR', 'burgundy']
    for (const row of rows) {
      expect(row.blobs).toHaveLength(20)
      expect(row.blobs.slice(0, 11)).toEqual(context)
      expect(row.blobs[19]).toBe(usageLayout)
      expect(row.doubles).toHaveLength(2)
      expect(usageKinds).toContain(row.indexes[0])
    }
    const byKind = (kind: string) => rows.filter(row => row.indexes[0] === kind)
    expect(byKind('day')[0]!.doubles).toEqual([1, 0])
    expect(byKind('count').map(row => [row.blobs[11], ...row.doubles])).toEqual([['app.open', 1, 0], ['game.play', 3, 2]])
    expect(byKind('start')[0]!.blobs.slice(11, 14)).toEqual(['', 'tb', '8-10'])
    // A game's deaths sit in the name column, its other facts after the winner, and the games of it
    // that shared a joined town in the second number.
    expect(byKind('end')[0]!.blobs.slice(11, 19)).toEqual(['4-6', 'tb', '8-10', '3', '60-90', 'good', 'most', '50-99'])
    expect(byKind('end')[0]!.doubles).toEqual([2, 1])
    // One an older build described has those facts empty.
    expect(byKind('left')[0]!.blobs.slice(11, 19)).toEqual(['', 'bmr', '5-7', '1', '0-15', 'none', '', ''])
    expect(byKind('left')[0]!.doubles).toEqual([1, 0])
    expect(byKind('character').map(row => [row.blobs[11], row.doubles[0]])).toEqual([['imp', 1], ['washerwoman', 1]])
    expect(byKind('error')[0]!.blobs.slice(11, 17)).toEqual(['TypeError', 'x is not a function', 'entry-3f9c.js:1:2345', 'game', 'error', 'bef17b8'])
    expect(byKind('error')[0]!.doubles).toEqual([2, 0])
  })

  it('keeps nothing but what the shared reader returns', async () => {
    const { rows, keys } = await send(post(JSON.stringify(bundle())))
    const stored = rows.flatMap(row => [...row.blobs, ...row.indexes]).join('\n')
    for (const left of [address, agent, 'device-1234', 'Alice', 'made.up', 'iPhone']) expect(stored).not.toContain(left)
    // The address only ever reaches the host's rate limit, as its key.
    expect(keys).toEqual([address])
  })

  it('stores the country, and XX for anything that is not one', async () => {
    expect((await send(post(JSON.stringify(bundle())), { country: 'DE' })).rows[0]!.blobs[9]).toBe('DE')
    expect((await send(post(JSON.stringify(bundle())), { country: 'T1' })).rows[0]!.blobs[9]).toBe('T1')
    expect((await send(post(JSON.stringify(bundle())), { country: 'not a country' })).rows[0]!.blobs[9]).toBe('XX')
    expect(usageRows({ v: 1, device: 'phone', mode: 'tab', browser: 'chrome', system: 'android', width: '0-359', height: '0-559', days: [] }, undefined)).toEqual([])
  })

  it('takes a beacon as plain text', async () => {
    const { response, rows } = await send(post(JSON.stringify(bundle()), { 'Content-Type': 'text/plain;charset=UTF-8' }))
    expect(response.status).toBe(204)
    expect(rows).toHaveLength(9)
  })

  it('answers a local server with no store as if it wrote', async () => {
    const { response, rows } = await send(post(JSON.stringify(bundle())), { store: false })
    expect(response.status).toBe(204)
    expect(rows).toEqual([])
  })

  it('takes only a POST', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const { response, rows } = await send(post('', {}, method))
      expect(response.status).toBe(405)
      expect(rows).toEqual([])
    }
  })

  it('takes only the site\'s own pages, which always name themselves', async () => {
    const body = JSON.stringify(bundle())
    expect((await send(post(body, { Origin: 'https://evil.example' }))).response.status).toBe(403)
    expect((await send(post(body, { Origin: 'null' }))).response.status).toBe(403)
    const none = post(body)
    none.headers.delete('Origin')
    expect((await send(none)).response.status).toBe(403)
  })

  it('turns away an address that sends too often', async () => {
    const { response, rows } = await send(post(JSON.stringify(bundle())), { allow: false })
    expect(response.status).toBe(429)
    expect(rows).toEqual([])
  })

  it('wants a length, within the limit, and keeps to it while reading', async () => {
    const body = JSON.stringify(bundle())
    const unsaid = post(body)
    unsaid.headers.delete('Content-Length')
    expect((await send(unsaid)).response.status).toBe(411)
    expect((await send(post(body, { 'Content-Length': String(usageLimits.bytes + 1) }))).response.status).toBe(413)
    // A sender that says less than it sends is cut off at the limit.
    const long = JSON.stringify(bundle([aDay({ pad: 'x'.repeat(usageLimits.bytes) })]))
    expect((await send(post(long, { 'Content-Length': '100' }))).response.status).toBe(413)
  })

  it('refuses another kind of body', async () => {
    expect((await send(post(JSON.stringify(bundle()), { 'Content-Type': 'application/x-www-form-urlencoded' }))).response.status).toBe(415)
  })

  it('refuses what is not a bundle', async () => {
    for (const body of ['', '{', 'null', '[]', JSON.stringify(bundle([], { v: 2 })), JSON.stringify(bundle([], { device: 'fridge' }))]) {
      const { response, rows } = await send(post(body))
      expect(response.status).toBe(400)
      expect(await response.text()).toBe('')
      expect(rows).toEqual([])
    }
    const invalid = new Request(`${site}/api/usage`, {
      method: 'POST', headers: { Origin: site, 'Content-Type': 'text/plain', 'Content-Length': '2' }, body: new Uint8Array([0xff, 0xfe]),
    })
    expect((await send(invalid)).response.status).toBe(400)
  })

  it('never writes more rows than the host takes from one request', async () => {
    const characters = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`char${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, 1]))
    const days = Array.from({ length: 10 }, (_, i) => aDay({ day: `2026-11-${20 + i}`, characters }))
    const { response, rows } = await send(post(JSON.stringify(bundle(days))))
    expect(response.status).toBe(204)
    expect(rows.length).toBeGreaterThan(80)
    expect(rows.length).toBeLessThanOrEqual(usageLimits.points)
    expect(usageLimits.points).toBeLessThanOrEqual(hostPoints)
  })
})
