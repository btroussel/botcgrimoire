import { usageCounters } from '../../src/store/usageProtocol'
import { sampleResults, sampleShelf } from './sample'
import type { AnalyticsApi, QueryName, Result, Row, StatsQuery } from './stats'
import { analyticsApi, periodOf, queryNames, readStatsQuery, runQuery, runStats, shapeStats, statsQueries, thrownByApp } from './stats'

const today = '2026-12-07'
const account = '0123456789abcdef0123456789abcdef'
const query = (over: Partial<StatsQuery> = {}): StatsQuery => ({ days: 28, locale: '', ...over })
const params = (text: string) => new URLSearchParams(text)

describe('the stats query', () => {
  it('takes the three ranges and a language tag', () => {
    expect(readStatsQuery(params(''))).toEqual({ days: 28, locale: '' })
    expect(readStatsQuery(params('days=7&locale=fr'))).toEqual({ days: 7, locale: 'fr' })
    expect(readStatsQuery(params('days=90&locale=nb-NO'))).toEqual({ days: 90, locale: 'nb-NO' })
    expect(readStatsQuery(params('days=28&locale=zh-Hans'))).toEqual({ days: 28, locale: 'zh-Hans' })
  })

  it('refuses anything else', () => {
    for (const text of ['days=30', 'days=7.0x', 'days=-7', 'days=', "locale=fr' OR '1'='1", 'locale=FR', 'locale=fr;', 'locale=fr--',
      'locale=es-419-x', `locale=${'a'.repeat(4)}`, 'locale=en%0A']) {
      expect(readStatsQuery(params(text))).toBeUndefined()
    }
  })
})

describe('the period', () => {
  it('ends today, with the same length before it for 7 and 28 days', () => {
    expect(periodOf(7, today)).toEqual({ from: '2026-12-01', to: today, previous: { from: '2026-11-24', to: '2026-11-30' }, since: 45 })
    expect(periodOf(28, today)).toEqual({ from: '2026-11-10', to: today, previous: { from: '2026-10-13', to: '2026-11-09' }, since: 87 })
    expect(periodOf(90, today)).toEqual({ from: '2026-09-09', to: today, previous: null, since: 121 })
  })
})

describe('the SQL', () => {
  it('names only fixed values, the server\'s days and a checked language', () => {
    for (const days of [7, 28, 90] as const) {
      for (const locale of ['', 'pt-BR']) {
        const sql = statsQueries({ days, locale }, today)
        const period = periodOf(days, today)
        const allowed = new Set(['app.open', 'count', 'start', 'end', 'left', 'character', 'error', '1', locale, String(period.since),
          period.from, period.to, ...(period.previous ? [period.previous.from, period.previous.to] : [])])
        expect(Object.keys(sql)).toHaveLength(period.previous ? 12 : 11)
        for (const name of queryNames) {
          const text = sql[name]
          if (text === undefined) continue
          expect(text).toMatch(/^SELECT .+ FROM botc_grimoire_usage WHERE timestamp > NOW\(\) - INTERVAL '\d+' DAY AND blob1 >= '\d{4}-\d{2}-\d{2}' AND blob1 <= '\d{4}-\d{2}-\d{2}' AND blob20 = '1' AND /)
          expect(text).toMatch(/ FORMAT JSON$/)
          expect(text).not.toMatch(/;|--|\/\*/)
          // A device is counted by its app.open row, never by day rows, which come with every bundle.
          expect(text).not.toContain("'day'")
          for (const [, literal] of text.matchAll(/'([^']*)'/g)) expect(allowed).toContain(literal)
          expect(text.includes("blob3 = 'pt-BR'")).toBe(locale !== '' && name !== 'languages')
          // Every sum weighs a stored row by the rows it stands for.
          for (const [found] of text.matchAll(/SUM\([^)]*\)/g)) expect(found).toMatch(/^SUM\(_sample_interval \* double[12]\)$/)
        }
      }
    }
  })

  it('reaches back over the period before for the daily counts and the counters', () => {
    const sql = statsQueries(query({ days: 7 }), today)
    expect(sql.daily).toContain("blob1 >= '2026-11-24' AND blob1 <= '2026-12-07'")
    expect(sql.counters).toContain("blob1 >= '2026-12-01' AND blob1 <= '2026-12-07'")
    expect(sql.countersBefore).toContain("blob1 >= '2026-11-24' AND blob1 <= '2026-11-30'")
    expect(sql.starts).toContain("blob1 >= '2026-12-01'")
    expect(statsQueries(query({ days: 90 }), today).countersBefore).toBeUndefined()
    expect(sql.characters).toMatch(/ORDER BY n DESC LIMIT 30 FORMAT JSON$/)
  })
})

// A fake SQL API that answers each query by what it groups, and records what it was sent.
const fakeApi = (answer: (sql: string) => Response | Promise<Response>) => {
  const sent: { url: string; init: RequestInit }[] = []
  const api: AnalyticsApi = { accountId: account, token: 'secret-token', fetch: async (url, init) => { sent.push({ url, init }); return answer(String(init.body)) } }
  return { api, sent }
}

describe('the SQL API', () => {
  it('posts the query with the token and reads the rows, numbers written as strings included', async () => {
    const { api, sent } = fakeApi(() => Response.json({ meta: [{ name: 'n', type: 'Float64' }], data: [{ n: '12' }], rows: 1 }))
    expect(await runQuery(api, 'SELECT 1')).toEqual({ rows: [{ n: '12' }] })
    expect(sent[0]!.url).toBe(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`)
    expect(sent[0]!.init.method).toBe('POST')
    expect(sent[0]!.init.headers).toEqual({ Authorization: 'Bearer secret-token' })
    expect(sent[0]!.init.body).toBe('SELECT 1')
  })

  it('gives the reason when a query fails, never the token', async () => {
    const failed = await runQuery(fakeApi(() => new Response('unknown function uniq', { status: 422 })).api, 'SELECT uniq(blob1)')
    expect(failed).toEqual({ error: 'The SQL API answered 422: unknown function uniq' })
    expect(await runQuery(fakeApi(() => new Response('<html>')).api, 'SELECT 1')).toHaveProperty('error')
    expect(await runQuery(fakeApi(() => Response.json({ errors: ['x'] })).api, 'SELECT 1')).toHaveProperty('error')
    const thrown = await runQuery(fakeApi(() => { throw new Error('offline') }).api, 'SELECT 1')
    expect(thrown).toEqual({ error: 'The SQL API could not be read: offline' })
    expect(JSON.stringify([failed, thrown])).not.toContain('secret-token')
  })

  it('needs both secrets, and an account id that is one', () => {
    const fetch = async () => new Response()
    expect(analyticsApi({ ANALYTICS_ACCOUNT_ID: account, ANALYTICS_TOKEN: 't' }, fetch)).toMatchObject({ accountId: account, token: 't' })
    expect(analyticsApi({ ANALYTICS_ACCOUNT_ID: account }, fetch)).toBeUndefined()
    expect(analyticsApi({ ANALYTICS_TOKEN: 't' }, fetch)).toBeUndefined()
    expect(analyticsApi({ ANALYTICS_ACCOUNT_ID: '../zones', ANALYTICS_TOKEN: 't' }, fetch)).toBeUndefined()
  })

  it('runs every query at once, within the subrequests a request may make', async () => {
    const { api, sent } = fakeApi(() => Response.json({ data: [] }))
    const results = await runStats(api, query(), today)
    expect(Object.keys(results).sort()).toEqual([...queryNames].sort())
    expect(sent.length).toBe(12)
    const longest = fakeApi(() => Response.json({ data: [] }))
    expect(Object.keys(await runStats(longest.api, query({ days: 90 }), today))).not.toContain('countersBefore')
    expect(longest.sent.length).toBe(11)
  })
})

const none = (): Record<QueryName, Result> => {
  const all = {} as Record<QueryName, Result>
  for (const name of queryNames) all[name] = { rows: [] }
  return all
}
const shelf = { scripts: 3, bytes: 3000, weight: 9000, deposits: [{ day: '2026-12-06', count: 2, bytes: 2000 }] }

describe('the overview', () => {
  it('sums the days of the range, and of the range before', () => {
    const daily: Row[] = [
      { blob1: '2026-12-07', index1: 'count', n: '5' },
      { blob1: '2026-12-06', index1: 'count', n: 10 },
      { blob1: '2026-12-06', index1: 'start', n: 4 },
      { blob1: '2026-12-06', index1: 'end', n: 3 },
      { blob1: '2026-12-06', index1: 'error', n: '2' },
      { blob1: '2026-11-25', index1: 'count', n: 8 },
      { blob1: '2026-11-25', index1: 'start', n: 2 },
    ]
    const counters: Row[] = [{ blob12: 'app.open', n: 10, games: 0 }, { blob12: 'game.play', n: '6', games: '4' }, { blob12: 'gone.counter', n: 1, games: 0 }]
    const stats = shapeStats(query({ days: 7 }), today,
      { ...none(), daily: { rows: daily }, counters: { rows: counters }, countersBefore: { rows: [{ blob12: 'game.play', n: 2, games: 1 }] } }, shelf, 'now')
    if ('error' in stats.daily || 'error' in stats.counts) throw new Error('a section failed')
    expect(stats.daily.days.map(day => day.day)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'])
    expect(stats.daily.days.at(-2)).toEqual({ day: '2026-12-06', devices: 10, started: 4, finished: 3, errors: 2 })
    expect(stats.daily.current).toEqual({ devices: 15, started: 4, finished: 3, errors: 2 })
    expect(stats.daily.before).toEqual({ devices: 8, started: 2, finished: 0, errors: 0 })
    expect(stats.counts.current['game.play']).toEqual({ times: 6, games: 4 })
    expect(stats.counts.current['app.visit']).toEqual({ times: 0, games: 0 })
    expect(Object.keys(stats.counts.current)).toEqual([...usageCounters, 'gone.counter'])
    expect(stats.counts.before!['game.play']).toEqual({ times: 2, games: 1 })
    expect(stats.counters).toEqual(usageCounters)
    expect(stats.shelf).toEqual(shelf)
    const longest = shapeStats(query({ days: 90 }), today, none(), shelf, 'now')
    expect(longest.previous).toBeNull()
    expect(longest.counts).toMatchObject({ before: null })
  })

  it('orders closed lists as the protocol does and the rest largest first', () => {
    const stats = shapeStats(query(), today, {
      ...none(),
      starts: { rows: [{ blob13: 'custom', blob14: '8-10', n: 3 }, { blob13: 'tb', blob14: '5-7', n: 5 }, { blob13: 'tb', blob14: '8-10', n: 1 }] },
      places: { rows: [{ blob10: 'FR', blob11: 'burgundy', n: 2 }, { blob10: 'US', blob11: 'night', n: 7 }, { blob10: 'FR', blob11: 'night', n: 1 }] },
      languages: { rows: [{ index1: 'count', blob3: 'en', n: 9 }, { index1: 'start', blob3: 'fr', n: 4 }, { index1: 'count', blob3: 'fr', n: 5 }] },
    }, shelf, 'now')
    if ('error' in stats.starts || 'error' in stats.places || 'error' in stats.languages) throw new Error('a section failed')
    expect(stats.starts.script).toEqual([{ key: 'tb', n: 6 }, { key: 'bmr', n: 0 }, { key: 'snv', n: 0 }, { key: 'custom', n: 3 }])
    expect(stats.starts.seats.slice(0, 3)).toEqual([{ key: '1-4', n: 0 }, { key: '5-7', n: 5 }, { key: '8-10', n: 4 }])
    expect(stats.places.country).toEqual([{ key: 'US', n: 7 }, { key: 'FR', n: 3 }])
    expect(stats.languages.rows).toEqual([{ key: 'fr', devices: 5, games: 4 }, { key: 'en', devices: 9, games: 0 }])
  })

  it('hands the page every game of the range whole, ended or left', () => {
    const end = (blob1: string, blob14: string, blob15: string, blob16: string, n: number | string) => ({ index1: 'end', blob1, blob13: 'tb', blob14, blob15, blob16, blob17: 'good', n })
    const rows = [
      { ...end(today, '8-10', '4', '60-90', '3'), blob12: '4-6', blob18: 'most', blob19: '50-99', joined: '2' },
      { ...end('2026-12-01', '1-4', '1', '0-15', 2), index1: 'left', blob17: 'none', blob12: '0', blob18: 'none', blob19: '0-9', joined: 0 },
      end('2026-12-02', '8-10', '3', '30-60', 1), end('2026-11-30', '8-10', '3', '30-60', 1), end(today, '5-7', '2', '15-30', 0),
    ]
    const stats = shapeStats(query({ days: 7 }), today, { ...none(), ends: { rows } }, shelf, 'now')
    if ('error' in stats.ends) throw new Error('a section failed')
    const game = { script: 'tb', winner: 'good', left: false, joined: 0 }
    expect(stats.ends.games).toEqual([
      { ...game, day: today, seats: '8-10', nights: '4', minutes: '60-90', named: 'most', actions: '50-99', deaths: '4-6', n: 3, joined: 2 },
      { ...game, day: '2026-12-01', left: true, winner: 'none', seats: '1-4', nights: '1', minutes: '0-15', named: 'none', actions: '0-9', deaths: '0', n: 2 },
      // Described before the app sent the newer facts.
      { ...game, day: '2026-12-02', seats: '8-10', nights: '3', minutes: '30-60', named: '', actions: '', deaths: '', n: 1 },
    ])
    expect(stats.lists.seats[1]).toBe('5-7')
    expect(stats.lists.named).toEqual(['none', 'some', 'most', 'all'])
    const sql = statsQueries(query({ days: 7 }), today)
    expect(sql.ends).toContain("blob1 >= '2026-12-01' AND blob1 <= '2026-12-07'")
    expect(sql.ends).toContain("index1 IN ('end', 'left')")
    expect(sql.ends).toContain('GROUP BY index1, blob1, blob12, blob13, blob14, blob15, blob16, blob17, blob18, blob19')
  })

  it('puts the newest build\'s errors first and counts the ones no older build had', () => {
    const error = (blob12: string, blob13: string, blob17: string, n: number) => ({ blob12, blob13, blob14: '', blob15: 'game', blob16: 'error', blob17, n })
    const stats = shapeStats(query({ days: 7 }), today, {
      ...none(),
      builds: { rows: [
        { blob2: 'aaaaaaa', blob1: today, n: 1 }, { blob2: 'bbbbbbb', blob1: '2026-12-05', n: 4 },
        { blob2: 'aaaaaaa', blob1: '2026-12-01', n: 2 }, { blob2: 'bbbbbbb', blob1: today, n: 5 },
      ] },
      errors: { rows: [error('TypeError', 'old', 'aaaaaaa', 30), error('TypeError', 'old', 'bbbbbbb', 2), error('RangeError', 'new', 'bbbbbbb', 1)] },
    }, shelf, 'now')
    if ('error' in stats.errors || 'error' in stats.builds) throw new Error('a section failed')
    expect(stats.builds.rows).toEqual([
      { build: 'bbbbbbb', devices: 9, first: '2026-12-05', last: today },
      { build: 'aaaaaaa', devices: 3, first: '2026-12-01', last: today },
    ])
    expect(stats.errors.rows.map(row => [row.build, row.message])).toEqual([['bbbbbbb', 'old'], ['bbbbbbb', 'new'], ['aaaaaaa', 'old']])
    expect(stats.errors).toMatchObject({ newest: 'bbbbbbb', fresh: 1 })
  })

  it('tells the app\'s errors from what a browser or an extension threw in the page', () => {
    const error = (blob13: string, blob14: string, blob17: string, n: number) => ({ blob12: 'Error', blob13, blob14, blob15: 'home', blob16: 'error', blob17, n })
    expect(thrownByApp('entry-1f347026d67431ba3d3b6483d134d8ef.js:1172:487')).toBe(true)
    expect(thrownByApp('NewGameScreen-79ca2a17e2b8fd5296a472e8f0579c96.js:1:20')).toBe(true)
    expect(thrownByApp('')).toBe(true)
    expect(thrownByApp('scripts:1:2')).toBe(false)
    expect(thrownByApp('inpage.js:9:5362')).toBe(false)
    const stats = shapeStats(query({ days: 7 }), today, {
      ...none(),
      builds: { rows: [{ blob2: 'aaaaaaa', blob1: '2026-12-01', n: 2 }, { blob2: 'bbbbbbb', blob1: today, n: 5 }] },
      errors: { rows: [
        error('zaloJSV2 is not defined', 'scripts:1:2', 'bbbbbbb', 253),
        error('Failed to connect to MetaMask', 'inpage.js:9:5362', 'bbbbbbb', 2),
        error('Minified React error #418', 'entry-dab93ca852cd7ddd569b67f988d6d410.js:1257:40198', 'aaaaaaa', 22),
        error('Load failed', '', 'bbbbbbb', 1),
      ] },
    }, shelf, 'now')
    if ('error' in stats.errors) throw new Error(stats.errors.error)
    expect(stats.errors.rows.map(row => [row.message, row.app])).toEqual([
      ['Load failed', true], ['Minified React error #418', true], ['zaloJSV2 is not defined', false], ['Failed to connect to MetaMask', false],
    ])
    // A browser's error in the newest build is not new to the app.
    expect(stats.errors).toMatchObject({ newest: 'bbbbbbb', fresh: 1, app: 23, outside: 255 })
  })

  it('folds an error\'s devices into one row, the most first', () => {
    const on = (blob6: string, blob7: string, blob10: string, n: number) =>
      ({ blob12: 'RangeError', blob13: 'deep', blob14: 'scripts:1:2', blob15: 'scripts', blob16: 'error', blob17: 'aaaaaaa', blob4: 'phone', blob5: 'tab', blob6, blob7, blob10, n })
    const stats = shapeStats(query({ days: 7 }), today, {
      ...none(),
      errors: { rows: [on('safari', 'ios', 'FR', 2), on('other', 'ios', 'US', 6)] },
    }, shelf, 'now')
    if ('error' in stats.errors) throw new Error(stats.errors.error)
    expect(stats.errors.rows).toHaveLength(1)
    expect(stats.errors.rows[0]).toMatchObject({ name: 'RangeError', message: 'deep', n: 8 })
    expect(stats.errors.rows[0]!.seen).toEqual([
      { device: 'phone', mode: 'tab', browser: 'other', system: 'ios', country: 'US', n: 6 },
      { device: 'phone', mode: 'tab', browser: 'safari', system: 'ios', country: 'FR', n: 2 },
    ])
  })

  it('shows a failed query as its section\'s error and draws the rest', () => {
    const stats = shapeStats(query(), today, { ...none(), starts: { error: 'The SQL API answered 422: no such column' } }, { error: 'The shelf could not be read.' }, 'now')
    expect(stats.starts).toEqual({ error: 'The SQL API answered 422: no such column' })
    expect(stats.shelf).toEqual({ error: 'The shelf could not be read.' })
    expect(stats.ends).not.toHaveProperty('error')
    expect(stats.daily).not.toHaveProperty('error')
    expect(shapeStats(query(), today, { ...none(), countersBefore: { error: 'timeout' } }, shelf, 'now').counts).toEqual({ error: 'timeout' })
  })

  it('draws the sample through the same shaping, flagged as a sample', () => {
    for (const days of [7, 28, 90] as const) {
      const stats = shapeStats(query({ days }), today, sampleResults(query({ days }), today), sampleShelf(today), 'now', true)
      expect(stats.sample).toBe(true)
      for (const section of Object.values(stats)) if (section && typeof section === 'object') expect(section).not.toHaveProperty('error')
      if ('error' in stats.daily) throw new Error(stats.daily.error)
      expect(stats.daily.current.started).toBeGreaterThan(0)
      expect(stats.daily.days).toHaveLength(days)
    }
  })
})
