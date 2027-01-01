// The anonymous usage counts' way in (docs/usage.md): a device posts a bundle to /api/usage, the
// shared reader keeps only what its closed lists allow, and each day of it becomes rows in the
// host's Analytics Engine. Nothing about the request is kept but the country the host names: no
// address, no user agent, no id, and never the body as it came.
//
// Pure but for the store and rate limit it is handed, so a test runs it with arrays and
// worker/index.ts with the bindings.
import type { UsageBundle, UsageDay, UsageGameEnd } from '../src/store/usageProtocol'
import { readUsage, usageLimits } from '../src/store/usageProtocol'
import { sameSite } from './origin'

// One data point as the Analytics Engine binding takes it.
export interface UsagePoint {
  readonly indexes: readonly [string]
  readonly blobs: readonly string[]
  readonly doubles: readonly number[]
}

export interface UsageStore {
  writeDataPoint(point: UsagePoint): void
}

export interface Usage {
  // Absent on a local server: a bundle is still read and answered, and nothing is written.
  readonly store?: UsageStore | undefined
  readonly limit?: RateLimit | undefined
  readonly country: string | undefined // the host's two letters for where the request came from
  readonly today: string // the server's day, YYYY-MM-DD
}

// Every row of the dataset has this one layout, which the maintainer's dashboard reads by position. A
// change that moves a column bumps `usageLayout`, so rows written before can be told apart.
//
//   index1  the row's kind: day, count, start, end, left, character, error or shelf
//   blob1   day, the device's own YYYY-MM-DD      blob7   system
//   blob2   build the day ran                     blob8   window width range
//   blob3   locale                                blob9   window height range
//   blob4   device                                blob10  country
//   blob5   mode, installed or tab                blob11  grimoire colour
//   blob6   browser                               blob12  name: counter, character id or error class;
//                                                         the deaths range of an end or a left
//   blob13 to blob19, by kind:
//     start        script, seats
//     end, left    script, seats, nights, minutes, winner, named, actions
//     error        message, at, area, error kind, the error's own build
//   blob20  usageLayout
//   double1 n: times for a count, games for a start, end, left or character, 1 for a day, times for an error
//   double2 games, for a count; for an end or a left, how many of its games shared a town another
//           screen followed; 0 otherwise
//
// A shelf row carries the short links' totals and only its day and name. The one named total holds
// the scripts kept, what they weigh and the whole database's weight in double1 to double3. Each one
// named deposit holds how many scripts its day took in and their bytes in double1 and double2.
//
// An end written before the app described a game further has empty named, actions and deaths.
//
// A day row comes with each day of each bundle, and a device sends a bundle up to every hour, so
// day rows count bundles. Devices are counted by the app.open count row, which the app counts once
// on each day a device opens it, and which carries the same context as every row.
export const usageLayout = '1'
export const usageKinds = ['day', 'count', 'start', 'end', 'left', 'character', 'error', 'shelf'] as const
export type UsageKind = (typeof usageKinds)[number]
// What the host's store takes from one request.
export const hostPoints = 250

// The host says XX when it cannot tell, and T1 for Tor; anything else that is not two letters or
// a letter and a digit is stored as XX.
const countryOf = (country: string | undefined): string => country !== undefined && /^[A-Z][A-Z0-9]$/.test(country) ? country : 'XX'

const point = (kind: UsageKind, context: readonly string[], name: string, rest: readonly string[], n: number, games = 0): UsagePoint => {
  const blobs = [...context, name, ...rest]
  while (blobs.length < 19) blobs.push('')
  blobs.push(usageLayout)
  return { indexes: [kind], blobs, doubles: [n, games] }
}

// The rows a bundle becomes: for each day, one for the day itself and one for each thing counted.
export const usageRows = (bundle: UsageBundle, country: string | undefined): UsagePoint[] => {
  const where = countryOf(country)
  return bundle.days.flatMap((day: UsageDay) => {
    const context = [day.day, day.build, day.locale, bundle.device, bundle.mode, bundle.browser, bundle.system, bundle.width, bundle.height, where, day.colour]
    const game = (kind: 'end' | 'left', one: UsageGameEnd) => point(kind, context, one.deaths ?? '',
      [one.script, one.seats, one.nights, one.minutes, one.winner, one.named ?? '', one.actions ?? ''], one.n, one.joined ?? 0)
    return [
      point('day', context, '', [], 1),
      ...Object.entries(day.counts).map(([name, times]) => point('count', context, name, [], times, day.games[name] ?? 0)),
      ...day.starts.map(start => point('start', context, '', [start.script, start.seats], start.n)),
      ...day.ends.map(end => game('end', end)),
      ...(day.lefts ?? []).map(left => game('left', left)),
      ...Object.entries(day.characters).map(([id, games]) => point('character', context, id, [], games)),
      ...day.errors.map(error => point('error', context, error.name, [error.message, error.at ?? '', error.area, error.kind, error.build], error.n)),
    ]
  })
}

export const serverDay = (now: number): string => new Date(now).toISOString().slice(0, 10)

// What the shelf of short links holds, as rows. A day's deposits are written again each day the
// shelf remembers them, so a reader takes the highest rather than the sum.
export interface ShelfTotals {
  readonly scripts: number
  readonly bytes: number
  readonly weight: number
  readonly deposits: readonly { readonly day: number; readonly count: number; readonly bytes: number }[]
}

export const shelfRows = ({ scripts, bytes, weight, deposits }: ShelfTotals, today: string): UsagePoint[] => {
  const row = (day: string, name: string, doubles: readonly number[]): UsagePoint =>
    ({ ...point('shelf', [day, ...Array<string>(10).fill('')], name, [], 0), doubles })
  return [
    row(today, 'total', [scripts, bytes, weight]),
    ...deposits.map(each => row(serverDay(each.day * 86_400_000), 'deposit', [each.count, each.bytes])),
  ]
}

const answer = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

// The body, read no further than the limit: a sender that says less than it sends is cut off
// rather than read whole.
const readCapped = async (request: Request, most: number): Promise<Uint8Array | undefined> => {
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > most) {
      await reader.cancel().catch(() => undefined)
      return undefined
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.byteLength
  }
  return bytes
}

// A bundle from the app: fetch sends it as JSON, a beacon as plain text.
const types = ['application/json', 'text/plain']

export const receiveUsage = async (request: Request, url: URL, usage: Usage): Promise<Response> => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { 'Cache-Control': 'no-store', Allow: 'POST' } })
  // A browser always names its origin on a POST, so a bundle without one came from no page.
  if (!request.headers.get('Origin') || !sameSite(request, url)) return answer(403)
  // The address is the host's key for counting and is never kept here.
  const from = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (usage.limit && !(await usage.limit.limit({ key: from })).success) return answer(429)
  const length = Number(request.headers.get('Content-Length') ?? Number.NaN)
  if (!Number.isFinite(length)) return answer(411)
  if (length > usageLimits.bytes) return answer(413)
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (!types.includes(type)) return answer(415)
  const bytes = await readCapped(request, usageLimits.bytes)
  if (!bytes) return answer(413)
  let bundle: UsageBundle | undefined
  try {
    bundle = readUsage(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), usage.today)
  } catch {
    return answer(400)
  }
  if (!bundle) return answer(400)
  const rows = usageRows(bundle, usage.country)
  // The reader already holds a bundle to fewer rows than this; a bundle past it is refused whole
  // rather than half written.
  if (rows.length > hostPoints) return answer(400)
  if (usage.store) for (const row of rows) usage.store.writeDataPoint(row)
  return answer(204)
}
