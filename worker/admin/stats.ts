// The admin's overview (docs/admin.md): a few SQL queries to Analytics Engine over the rows
// worker/usage.ts writes, shaped into one JSON the page draws. Each query is plain SELECT, SUM,
// GROUP BY, ORDER BY and LIMIT, which the host's SQL reference documents; nobody can run them
// against the real store before a deploy, so a query that fails answers with its error text in its
// own section instead of an empty card.
//
// Only the range and a language that passes the locale pattern reach the SQL; everything else in
// it is fixed here or computed from the server's clock.
import {
  dayNumber, usageActions, usageCounters, usageDeaths, usageDevices, usageHeights, usageMinutes, usageModes, usageNamed, usageNights,
  usageScripts, usageSeats, usageWidths, usageWinners,
} from '../../src/store/usageProtocol'
import { usageDataset, usageLayout } from '../usage'

export const statsRanges = [7, 28, 90] as const
export type StatsRange = (typeof statsRanges)[number]

export interface StatsQuery {
  readonly days: StatsRange
  readonly locale: string // '' for every language
}

const localePattern = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/

// The page's own parameters, or nothing for anything else.
export const readStatsQuery = (params: URLSearchParams): StatsQuery | undefined => {
  const days = Number(params.get('days') ?? '28')
  const locale = params.get('locale') ?? ''
  const range = statsRanges.find(each => each === days)
  if (range === undefined || (locale !== '' && !localePattern.test(locale))) return undefined
  return { days: range, locale }
}

const dayLength = 86_400_000
export const dayName = (number: number): string => new Date(number * dayLength).toISOString().slice(0, 10)
export const serverDay = (now: number): string => dayName(Math.floor(now / dayLength))

export interface Period {
  readonly from: string
  readonly to: string
  // The same length just before, for 7 and 28 days. The store keeps three months, so 90 days has none.
  readonly previous: { readonly from: string; readonly to: string } | null
  // How far back the write time may be: a device sends a day up to a month late.
  readonly since: number
}

export const periodOf = (days: StatsRange, today: string): Period => {
  const last = dayNumber(today)!
  const first = last - days + 1
  const previous = days === 90 ? null : { from: dayName(first - days), to: dayName(first - 1) }
  return { from: dayName(first), to: today, previous, since: (previous ? 2 * days : days) + 31 }
}

export const queryNames = ['daily', 'counters', 'countersBefore', 'languages', 'devices', 'windows', 'places', 'builds', 'starts', 'ends', 'characters', 'errors'] as const
export type QueryName = (typeof queryNames)[number]

// The sum of a column over the rows the store sampled: each stored row stands for
// `_sample_interval` rows written.
const sum = (column: string) => `SUM(_sample_interval * ${column})`

// The days a query reads: the range, the one before it, or both for the daily counts.
type Span = 'range' | 'before' | 'both'

// The queries, by name. The counters of the period before have none when there is no such period.
export const statsQueries = (query: StatsQuery, today: string): Partial<Record<QueryName, string>> => {
  const period = periodOf(query.days, today)
  const where = (kinds: string, { span = 'range' as Span, language = true } = {}) => [
    `timestamp > NOW() - INTERVAL '${period.since}' DAY`,
    `blob1 >= '${span !== 'range' && period.previous ? period.previous.from : period.from}'`,
    `blob1 <= '${span === 'before' && period.previous ? period.previous.to : period.to}'`,
    `blob20 = '${usageLayout}'`,
    kinds,
    ...(language && query.locale !== '' ? [`blob3 = '${query.locale}'`] : []),
  ].join(' AND ')
  const select = (columns: string, kinds: string, rest: string, options?: { span?: Span; language?: boolean }) =>
    `SELECT ${columns} FROM ${usageDataset} WHERE ${where(kinds, options)} ${rest} FORMAT JSON`
  const n = `${sum('double1')} AS n`
  // A device is counted by its app.open row, which the app counts once on each day the device opens
  // it. Not by day rows: a device sends a bundle up to every hour, and each brings a day row.
  const opened = "index1 = 'count' AND blob12 = 'app.open'"
  const counters = (span: Span) => select(`blob12, ${n}, ${sum('double2')} AS games`, "index1 = 'count'", 'GROUP BY blob12 LIMIT 1000', { span })
  return {
    // Four rows a day at most, whatever the counters or errors: their names are summed elsewhere.
    daily: select(`blob1, index1, ${n}`, `(index1 IN ('start', 'end', 'error') OR (${opened}))`, 'GROUP BY blob1, index1 ORDER BY blob1 LIMIT 2000', { span: 'both' }),
    counters: counters('range'),
    ...(period.previous ? { countersBefore: counters('before') } : {}),
    languages: select(`index1, blob3, ${n}`, `(index1 = 'start' OR (${opened}))`, 'GROUP BY index1, blob3 ORDER BY n DESC LIMIT 200', { language: false }),
    devices: select(`blob4, blob5, blob6, blob7, ${n}`, opened, 'GROUP BY blob4, blob5, blob6, blob7 LIMIT 2000'),
    windows: select(`blob8, blob9, ${n}`, opened, 'GROUP BY blob8, blob9 LIMIT 1000'),
    places: select(`blob10, blob11, ${n}`, opened, 'GROUP BY blob10, blob11 LIMIT 5000'),
    // One row per build and day: the SQL API takes MIN and MAX of numbers only, so each build's
    // first and last day are found from these in shapeStats.
    builds: select(`blob2, blob1, ${n}`, opened, 'GROUP BY blob2, blob1 LIMIT 5000'),
    starts: select(`blob13, blob14, ${n}`, "index1 = 'start'", 'GROUP BY blob13, blob14 LIMIT 1000'),
    // Every game described, ended or left, whole and by day: the page decides which of them were
    // real games, so it needs a game's facts together, and the day for its daily chart.
    ends: select(`index1, blob1, blob12, blob13, blob14, blob15, blob16, blob17, blob18, blob19, ${n}, ${sum('double2')} AS joined`, "index1 IN ('end', 'left')",
      'GROUP BY index1, blob1, blob12, blob13, blob14, blob15, blob16, blob17, blob18, blob19 ORDER BY blob1 DESC LIMIT 5000'),
    characters: select(`blob12, ${n}`, "index1 = 'character'", 'GROUP BY blob12 ORDER BY n DESC LIMIT 30'),
    // Split by the device too, so an error caused by one browser, an in-app one included, shows as
    // such. shapeStats folds the splits back into one row per error.
    errors: select(`blob12, blob13, blob14, blob15, blob16, blob17, blob4, blob5, blob6, blob7, blob10, ${n}`, "index1 = 'error'",
      'GROUP BY blob12, blob13, blob14, blob15, blob16, blob17, blob4, blob5, blob6, blob7, blob10 ORDER BY n DESC LIMIT 2000'),
  }
}

// What one query gave: its rows, or why there are none.
export type Row = Readonly<Record<string, unknown>>
export type Result = { readonly rows: readonly Row[] } | { readonly error: string }

export interface AnalyticsApi {
  readonly accountId: string
  readonly token: string
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>
}

export const analyticsApi = (env: { readonly ANALYTICS_ACCOUNT_ID?: string | undefined; readonly ANALYTICS_TOKEN?: string | undefined }, fetch: AnalyticsApi['fetch']): AnalyticsApi | undefined => {
  const accountId = env.ANALYTICS_ACCOUNT_ID?.trim() ?? ''
  const token = env.ANALYTICS_TOKEN?.trim() ?? ''
  return /^[0-9a-f]{32}$/.test(accountId) && token !== '' ? { accountId, token, fetch } : undefined
}

// The host's SQL API: the query as the body of a POST, the read-only token as a bearer.
export const runQuery = async (api: AnalyticsApi, sql: string): Promise<Result> => {
  try {
    const response = await api.fetch(`https://api.cloudflare.com/client/v4/accounts/${api.accountId}/analytics_engine/sql`, {
      method: 'POST', headers: { Authorization: `Bearer ${api.token}` }, body: sql,
    })
    const text = await response.text()
    if (!response.ok) return { error: `The SQL API answered ${response.status}: ${text.slice(0, 400)}` }
    const body: unknown = JSON.parse(text)
    const rows = typeof body === 'object' && body !== null ? (body as { data?: unknown }).data : undefined
    if (!Array.isArray(rows)) return { error: `The SQL API answered without rows: ${text.slice(0, 400)}` }
    return { rows: rows.filter((row): row is Row => typeof row === 'object' && row !== null) }
  } catch (error) {
    return { error: `The SQL API could not be read: ${error instanceof Error ? error.message : 'unknown error'}` }
  }
}

// The shapes the page draws.
export interface Bar { readonly key: string; readonly n: number }
export interface CounterTotal { readonly times: number; readonly games: number }
export interface Totals {
  readonly devices: number // app.open rows: a device counts once for each day it opened the app
  readonly started: number
  readonly finished: number
  readonly errors: number
}
export interface DayCount { readonly day: string; readonly devices: number; readonly started: number; readonly finished: number; readonly errors: number }
export interface ErrorRow {
  readonly name: string
  readonly message: string
  readonly at: string
  readonly area: string
  readonly kind: string
  readonly build: string
  readonly n: number
  readonly app: boolean // thrown from the app's own code, or from somewhere that cannot be told
  // The devices it happened on, most first.
  readonly seen: readonly ErrorSeen[]
}
export interface ErrorSeen {
  readonly device: string
  readonly mode: string
  readonly browser: string
  readonly system: string
  readonly country: string
  readonly n: number
}
// Games described alike on one day, ended or left without an ending. The page filters these
// itself: what makes a game a real one is its reader's call, changed on the page, and nothing is
// left out here. A fact is empty for a game described before the app sent it.
export interface EndedGames {
  readonly day: string
  readonly left: boolean
  readonly script: string
  readonly seats: string
  readonly nights: string
  readonly minutes: string
  readonly winner: string
  readonly named: string
  readonly actions: string
  readonly deaths: string
  readonly n: number
  readonly joined: number // how many of them shared a town another screen followed
}
export interface ShelfStats {
  readonly scripts: number
  readonly bytes: number // what the kept deposits weighed
  readonly weight: number // the shelf's whole database
  readonly deposits: readonly { readonly day: string; readonly count: number; readonly bytes: number }[]
}

export type Section<T> = T | { readonly error: string }

export interface Stats {
  readonly sample: boolean
  readonly days: StatsRange
  readonly locale: string
  readonly from: string
  readonly to: string
  readonly previous: Period['previous']
  readonly generated: string
  readonly counters: readonly string[]
  // The closed lists a game is described with, in order, for the page's bars and thresholds.
  readonly lists: {
    readonly scripts: readonly string[]
    readonly seats: readonly string[]
    readonly nights: readonly string[]
    readonly minutes: readonly string[]
    readonly winners: readonly string[]
    readonly named: readonly string[]
    readonly actions: readonly string[]
    readonly deaths: readonly string[]
  }
  readonly daily: Section<{ readonly days: readonly DayCount[]; readonly current: Totals; readonly before: Totals | null }>
  // Every counter the app knows, with its times and games over the range, and over the one before.
  readonly counts: Section<{ readonly current: Readonly<Record<string, CounterTotal>>; readonly before: Readonly<Record<string, CounterTotal>> | null }>
  readonly languages: Section<{ readonly rows: readonly { readonly key: string; readonly devices: number; readonly games: number }[] }>
  readonly devices: Section<{ readonly device: readonly Bar[]; readonly mode: readonly Bar[]; readonly browser: readonly Bar[]; readonly system: readonly Bar[] }>
  readonly windows: Section<{ readonly width: readonly Bar[]; readonly height: readonly Bar[] }>
  readonly places: Section<{ readonly country: readonly Bar[]; readonly colour: readonly Bar[] }>
  readonly builds: Section<{ readonly rows: readonly { readonly build: string; readonly devices: number; readonly first: string; readonly last: string }[] }>
  readonly starts: Section<{ readonly script: readonly Bar[]; readonly seats: readonly Bar[] }>
  readonly ends: Section<{ readonly games: readonly EndedGames[] }>
  readonly characters: Section<{ readonly rows: readonly Bar[] }>
  readonly errors: Section<{
    readonly rows: readonly ErrorRow[]
    readonly newest: string | null // the build that appeared last
    readonly fresh: number // different errors of the app's in the newest build that no older build had
    readonly app: number // how many times the app's own code threw
    readonly outside: number // how many times a browser or an extension threw in the page
  }>
  readonly shelf: Section<ShelfStats>
}

// The SQL API may write a number as a string.
const number = (value: unknown): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isFinite(n) ? n : 0
}
const text = (value: unknown): string => typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)

// Sums by key: in the order of a closed list, with its empty entries, or largest first.
const tally = (rows: readonly Row[], key: (row: Row) => string, n: (row: Row) => number = row => number(row.n)): Map<string, number> => {
  const totals = new Map<string, number>()
  for (const row of rows) totals.set(key(row), (totals.get(key(row)) ?? 0) + n(row))
  return totals
}
const ordered = (totals: ReadonlyMap<string, number>, list: readonly string[]): Bar[] => [
  ...list.map(key => ({ key, n: totals.get(key) ?? 0 })),
  ...[...totals].filter(([key]) => !list.includes(key)).map(([key, n]) => ({ key, n })),
]
const largest = (totals: ReadonlyMap<string, number>): Bar[] =>
  [...totals].map(([key, n]) => ({ key, n })).filter(bar => bar.n > 0).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key))

// The app's code is the bundle and its chunks, each named for its content: a name, a dash and 32
// hex digits. A browser's or an extension's script is named otherwise: an in-app browser's code is
// run at the page's own address ("scripts:1:2", Zalo's zaloJSV2), a wallet extension's at its own
// file (MetaMask's inpage.js). An error with no place cannot be told, so it stays the app's. The app
// sends every error as it was thrown; telling them apart is this page's call.
const appBundle = /^[A-Za-z][\w]*-[0-9a-f]{32}\.js:\d+:\d+$/
export const thrownByApp = (at: string): boolean => at === '' || appBundle.test(at)

const section = <T>(result: Result, shape: (rows: readonly Row[]) => T): Section<T> => 'error' in result ? { error: result.error } : shape(result.rows)

const kindOf = (rows: readonly Row[], kind: string) => rows.filter(row => text(row.index1) === kind).reduce((all, row) => all + number(row.n), 0)

const totalsOf = (rows: readonly Row[]): Totals =>
  ({ devices: kindOf(rows, 'count'), started: kindOf(rows, 'start'), finished: kindOf(rows, 'end'), errors: kindOf(rows, 'error') })

// Every counter on the shared list, those nobody used at zero, then any the store has that the
// list no longer names.
const countersOf = (rows: readonly Row[]): Record<string, CounterTotal> => {
  const counters: Record<string, CounterTotal> = Object.fromEntries(usageCounters.map(name => [name, { times: 0, games: 0 }]))
  for (const row of rows) {
    const name = text(row.blob12)
    const before = counters[name] ?? { times: 0, games: 0 }
    counters[name] = { times: before.times + number(row.n), games: before.games + number(row.games) }
  }
  return counters
}

const daysBetween = (from: string, to: string): string[] => {
  const days: string[] = []
  for (let at = dayNumber(from)!; at <= dayNumber(to)!; at++) days.push(dayName(at))
  return days
}

export type Results = Readonly<Record<Exclude<QueryName, 'countersBefore'>, Result>> & { readonly countersBefore?: Result }

export const shapeStats = (query: StatsQuery, today: string, results: Results, shelf: Section<ShelfStats>,
  generated: string, sample = false): Stats => {
  const period = periodOf(query.days, today)
  const inside = (day: string) => day >= period.from && day <= period.to
  const before = period.previous
  const insideBefore = (day: string) => before !== null && day >= before.from && day <= before.to

  const daily = section(results.daily, rows => {
    const days = daysBetween(period.from, period.to).map(day => {
      const of = rows.filter(row => text(row.blob1) === day)
      return { day, devices: kindOf(of, 'count'), started: kindOf(of, 'start'), finished: kindOf(of, 'end'), errors: kindOf(of, 'error') }
    })
    const current = totalsOf(rows.filter(row => inside(text(row.blob1))))
    return { days, current, before: before ? totalsOf(rows.filter(row => insideBefore(text(row.blob1)))) : null }
  })

  const earlier = results.countersBefore
  const counts: Stats['counts'] = 'error' in results.counters ? { error: results.counters.error }
    : earlier && 'error' in earlier ? { error: earlier.error }
    : { current: countersOf(results.counters.rows), before: before && earlier ? countersOf(earlier.rows) : null }

  const languages = section(results.languages, rows => {
    const devices = tally(rows.filter(row => text(row.index1) === 'count'), row => text(row.blob3))
    const games = tally(rows.filter(row => text(row.index1) === 'start'), row => text(row.blob3))
    return {
      rows: [...new Set([...devices.keys(), ...games.keys()])]
        .map(key => ({ key, devices: devices.get(key) ?? 0, games: games.get(key) ?? 0 }))
        .sort((a, b) => b.games - a.games || b.devices - a.devices || a.key.localeCompare(b.key)),
    }
  })

  const devices = section(results.devices, rows => ({
    device: ordered(tally(rows, row => text(row.blob4)), usageDevices),
    mode: ordered(tally(rows, row => text(row.blob5)), usageModes),
    browser: largest(tally(rows, row => text(row.blob6))),
    system: largest(tally(rows, row => text(row.blob7))),
  }))

  const windows = section(results.windows, rows => ({
    width: ordered(tally(rows, row => text(row.blob8)), usageWidths),
    height: ordered(tally(rows, row => text(row.blob9)), usageHeights),
  }))

  const places = section(results.places, rows => ({
    country: largest(tally(rows, row => text(row.blob10))),
    colour: largest(tally(rows, row => text(row.blob11))),
  }))

  const buildDays = new Map<string, { build: string; devices: number; first: string; last: string }>()
  for (const row of 'error' in results.builds ? [] : results.builds.rows) {
    const build = text(row.blob2)
    const day = text(row.blob1)
    const seen = buildDays.get(build)
    buildDays.set(build, seen
      ? { build, devices: seen.devices + number(row.n), first: day < seen.first ? day : seen.first, last: day > seen.last ? day : seen.last }
      : { build, devices: number(row.n), first: day, last: day })
  }
  const buildRows = [...buildDays.values()].sort((a, b) => b.first.localeCompare(a.first) || b.devices - a.devices).slice(0, 50)
  const builds = section(results.builds, () => ({ rows: buildRows }))

  const starts = section(results.starts, rows => ({
    script: ordered(tally(rows, row => text(row.blob13)), usageScripts),
    seats: ordered(tally(rows, row => text(row.blob14)), usageSeats),
  }))

  const ends = section(results.ends, rows => ({
    games: rows.map((row): EndedGames => ({
      day: text(row.blob1), left: text(row.index1) === 'left', script: text(row.blob13), seats: text(row.blob14), nights: text(row.blob15),
      minutes: text(row.blob16), winner: text(row.blob17), named: text(row.blob18), actions: text(row.blob19), deaths: text(row.blob12),
      n: number(row.n), joined: number(row.joined),
    })).filter(game => game.n > 0 && inside(game.day)),
  }))

  const characters = section(results.characters, rows => ({ rows: largest(tally(rows, row => text(row.blob12))).slice(0, 30) }))

  // The newest build is the one that showed up last, so its errors come first, and an error it
  // has that no older build had is new.
  const recency = new Map(buildRows.map((row, place) => [row.build, place]))
  const newest = buildRows.find(row => row.build !== 'none')?.build ?? null
  const errors = section(results.errors, rows => {
    const folded = new Map<string, Omit<ErrorRow, 'seen' | 'app'> & { seen: ErrorSeen[] }>()
    for (const row of rows) {
      const error = { name: text(row.blob12), message: text(row.blob13), at: text(row.blob14), area: text(row.blob15), kind: text(row.blob16), build: text(row.blob17) }
      const key = JSON.stringify(Object.values(error))
      const seen = { device: text(row.blob4), mode: text(row.blob5), browser: text(row.blob6), system: text(row.blob7), country: text(row.blob10), n: number(row.n) }
      const before = folded.get(key)
      if (before) folded.set(key, { ...before, n: before.n + seen.n, seen: [...before.seen, seen] })
      else folded.set(key, { ...error, n: seen.n, seen: [seen] })
    }
    const list: ErrorRow[] = [...folded.values()].map(row => ({ ...row, app: thrownByApp(row.at), seen: [...row.seen].sort((a, b) => b.n - a.n) }))
    list.sort((a, b) => (recency.get(a.build) ?? recency.size) - (recency.get(b.build) ?? recency.size) || b.n - a.n)
    const own = list.filter(row => row.app)
    const theirs = list.filter(row => !row.app)
    const signature = (row: ErrorRow) => `${row.name}\n${row.message}`
    const older = new Set(own.filter(row => row.build !== newest).map(signature))
    const fresh = newest === null ? 0 : new Set(own.filter(row => row.build === newest && !older.has(signature(row))).map(signature)).size
    const times = (rows: readonly ErrorRow[]) => rows.reduce((all, row) => all + row.n, 0)
    return { rows: [...own.slice(0, 100), ...theirs.slice(0, 50)], newest, fresh, app: times(own), outside: times(theirs) }
  })

  return {
    sample, days: query.days, locale: query.locale, from: period.from, to: period.to, previous: period.previous, generated,
    counters: usageCounters,
    lists: {
      scripts: usageScripts, seats: usageSeats, nights: usageNights, minutes: usageMinutes, winners: usageWinners,
      named: usageNamed, actions: usageActions, deaths: usageDeaths,
    },
    daily, counts, languages, devices, windows, places, builds, starts, ends, characters, errors, shelf,
  }
}

// Every query at once: twelve subrequests at most, well inside the fifty a request may make on the
// free plan. A query there is no period for answers no rows without asking.
export const runStats = async (api: AnalyticsApi, query: StatsQuery, today: string): Promise<Results> => {
  const sql = statsQueries(query, today)
  const names = queryNames.filter(name => sql[name] !== undefined)
  const answers = await Promise.all(names.map(name => runQuery(api, sql[name]!)))
  return Object.fromEntries(names.map((name, i) => [name, answers[i]!])) as Results
}
