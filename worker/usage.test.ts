import { usageVersion } from '../src/store/usageProtocol'
import type { UsagePoint } from './usage'
import { receiveUsage, shelfRows } from './usage'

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

  it('keeps nothing but what the shared reader returns', async () => {
    const { rows, keys, response } = await send(post(JSON.stringify(bundle())))
    expect(response.status).toBe(204)
    // Each row's kind, name and number: an ending's name is its deaths.
    expect(rows.map(row => [row.indexes[0], row.blobs[11], row.doubles[0]])).toEqual([
      ['day', '', 1], ['count', 'app.open', 1], ['count', 'game.play', 3], ['start', '', 1], ['end', '4-6', 2], ['left', '', 1],
      ['character', 'imp', 1], ['character', 'washerwoman', 1], ['error', 'TypeError', 2],
    ])
    const stored = rows.flatMap(row => [...row.blobs, ...row.indexes]).join('\n')
    for (const left of [address, agent, 'device-1234', 'Alice', 'made.up', 'iPhone']) expect(stored).not.toContain(left)
    // The address only ever reaches the host's rate limit, as its key.
    expect(keys).toEqual([address])
  })
})

// The dashboard reads these by position, outside this repository, so a moved column would go unseen.
it('writes the shelf\'s totals where the dashboard reads them', () => {
  const rows = shelfRows({ scripts: 12, bytes: 3400, weight: 9000, deposits: [{ day: 20_793, count: 2, bytes: 700 }] }, today)
  expect(rows.map(row => [row.indexes[0], row.blobs[0], row.blobs[11], row.blobs[19], ...row.doubles])).toEqual([
    ['shelf', '2026-12-07', 'total', '1', 12, 3400, 9000],
    ['shelf', '2026-12-06', 'deposit', '1', 2, 700],
  ])
  expect(rows.every(row => row.blobs.length === 20)).toBe(true)
})
