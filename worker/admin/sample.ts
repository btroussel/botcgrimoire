// Made-up rows for the admin page on a developer's machine, where there is no store to ask
// (worker/admin/route.ts says when). They take the shape the SQL API answers in and go through the
// same shaping as real rows, so the page drawn from them is the page the real counts give. The
// page says Sample data over them.
import { dayNumber, usageCounters } from '../../src/store/usageProtocol'
import type { QueryName, Result, Row, ShelfStats, StatsQuery } from './stats'
import { dayName, periodOf } from './stats'

// The same numbers on every load, so two screenshots agree.
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

const spread = <T extends string>(total: number, shares: readonly (readonly [T, number])[]): [T, number][] => {
  const sum = shares.reduce((all, [, share]) => all + share, 0)
  return shares.map(([key, share]) => [key, Math.round((total * share) / sum)])
}

const locales = [['fr', 30], ['en', 28], ['de', 9], ['es', 6], ['pl', 4], ['hu', 3], ['ja', 2], ['nb-NO', 1]] as const
// Games as the app describes them: kind, script, seats, last night, minutes, winner, names typed,
// actions and deaths. Some ended, some were left, and a few of each are try-outs: short, at a
// table too small to play, or with nothing typed and little done.
const endings = [
  ['end|tb|8-10|3|30-60|good|all|50-99|4-6', 9], ['end|tb|11-13|3|60-90|evil|most|100-199|4-6', 7], ['end|tb|8-10|4|60-90|good|all|100-199|4-6', 12],
  ['end|custom|11-13|4|90-120|evil|all|200+|7+', 9], ['end|bmr|11-13|5|90-120|good|most|200+|7+', 8], ['end|snv|8-10|5|90-120|evil|all|100-199|4-6', 6],
  ['end|tb|5-7|2|15-30|evil|some|25-49|2-3', 3], ['end|custom|14-15|6|120-180|good|all|200+|7+', 4], ['end|tb|16-20|7+|120-180|evil|none|200+|7+', 2],
  ['end|tb|8-10|1|0-15|none|none|0-9|0', 6], ['end|custom|1-4|2|0-15|good|none|10-24|1', 3], ['end|tb|8-10|3|0-15|evil|none|10-24|2-3', 4],
  ['left|tb|8-10|4|60-90|none|all|100-199|4-6', 10], ['left|tb|11-13|3|30-60|none|most|50-99|2-3', 6], ['left|custom|8-10|5|90-120|none|none|100-199|4-6', 3],
  ['left|tb|8-10|1|0-15|none|none|0-9|0', 14], ['left|tb|5-7|1|0-15|none|none|10-24|1', 5], ['left|snv|8-10|2|0-15|none|some|10-24|0', 3],
] as const
const endColumns = ['index1', 'blob13', 'blob14', 'blob15', 'blob16', 'blob17', 'blob18', 'blob19', 'blob12']
// A feature's share of games, between 5 and 95 in a hundred, the same for a name on every load.
const share = (name: string) => 0.05 + 0.9 * ([...name].reduce((all, c) => (all * 31 + c.charCodeAt(0)) % 997, 7) / 997)

export const sampleResults = (query: StatsQuery, today: string): Record<QueryName, Result> => {
  const next = random(query.days * 1000 + query.locale.length)
  const period = periodOf(query.days, today)
  const first = dayNumber(period.previous?.from ?? period.from)!
  const last = dayNumber(today)!
  const scale = query.locale === '' ? 1 : (locales.find(([tag]) => tag === query.locale)?.[1] ?? 2) / 83
  const daily: Row[] = []
  const ends: Row[] = []
  const counted = { range: new Map<string, [number, number]>(), before: new Map<string, [number, number]>() }
  let devicesInRange = 0
  let startsInRange = 0
  for (let at = first; at <= last; at++) {
    const day = dayName(at)
    // Weekends are busier, the newest days are still arriving, and the site grows a little.
    const weekday = new Date(at * 86_400_000).getUTCDay()
    const late = at === last ? 0.35 : at === last - 1 ? 0.75 : 1
    const devices = Math.round((70 + (at - first) * 0.4 + (weekday === 5 || weekday === 6 ? 45 : 0) + next() * 25) * late * scale)
    const started = Math.round(devices * (0.45 + next() * 0.15))
    // Most started games are described in the end, and a played one often shared its town.
    const ended = spread(Math.round(started * (0.8 + next() * 0.15)), endings)
      .filter(([, n]) => n > 0)
      .map(([key, n]) => Object.fromEntries([['blob1', day], ...key.split('|').map((value, i) => [endColumns[i], value]), ['n', n],
        ['joined', /\|(all|most)\|/.test(key) ? Math.round(n * 0.4) : 0]]) as Row)
    ends.push(...ended)
    const finished = ended.filter(row => row.index1 === 'end').reduce((all, row) => all + Number(row.n), 0)
    // String numbers, as the SQL API may write them.
    daily.push({ blob1: day, index1: 'count', n: String(devices) })
    daily.push({ blob1: day, index1: 'start', n: started })
    daily.push({ blob1: day, index1: 'end', n: finished })
    daily.push({ blob1: day, index1: 'error', n: Math.round(next() * 4 * scale) })
    const into = day >= period.from ? counted.range : counted.before
    for (const name of usageCounters) {
      const times = name === 'app.open' ? devices : name === 'app.visit' ? Math.round(devices * 2.4)
        : name === 'town.joined' ? Math.round(started * share('town.share') * 0.6) : Math.round(started * share(name) * 1.6)
      const games = name === 'game.play' ? started : /^(game|setup|board|day|end)\./.test(name) ? Math.round(started * share(name) * 0.9) : 0
      const [t, g] = into.get(name) ?? [0, 0]
      into.set(name, [t + times, g + games])
    }
    if (day >= period.from) {
      devicesInRange += devices
      startsInRange += started
    }
  }
  const counterRows = (totals: ReadonlyMap<string, [number, number]>): Row[] => [...totals].map(([blob12, [n, games]]) => ({ blob12, n, games }))
  const total = (rows: readonly (readonly [string, number])[], ...keys: readonly string[]) =>
    rows.map(([key, n]) => Object.fromEntries([...keys.map((column, i) => [column, key.split('|')[i]]), ['n', n]]) as Row)

  const languages = locales.flatMap(([tag, weight]) => [
    { index1: 'count', blob3: tag, n: Math.round((devicesInRange / scale) * weight / 83) },
    { index1: 'start', blob3: tag, n: Math.round((startsInRange / scale) * weight / 83) },
  ])
  const devices = total(spread(devicesInRange, [
    ['phone|installed|safari|ios', 24], ['phone|tab|safari|ios', 12], ['phone|installed|chrome|android', 14], ['phone|tab|chrome|android', 6],
    ['phone|tab|samsung|android', 3], ['tablet|installed|safari|ios', 16], ['tablet|tab|chrome|android', 5], ['computer|tab|chrome|windows', 8],
    ['computer|tab|firefox|linux', 2], ['computer|installed|edge|windows', 3], ['computer|tab|safari|macos', 6],
  ]), 'blob4', 'blob5', 'blob6', 'blob7')
  const windows = total(spread(devicesInRange, [
    ['360-399|800-899', 30], ['400-479|900-1079', 18], ['360-399|640-719', 6], ['768-1023|1080+', 14], ['1024-1439|720-799', 7],
    ['1024-1439|900-1079', 9], ['1440+|900-1079', 10], ['0-359|560-639', 2],
  ]), 'blob8', 'blob9')
  const places = total(spread(devicesInRange, [
    ['FR|burgundy', 22], ['FR|parchment', 6], ['US|burgundy', 12], ['GB|night', 6], ['DE|burgundy', 8], ['CA|parchment', 4], ['ES|burgundy', 4],
    ['PL|night', 3], ['HU|burgundy', 2], ['JP|parchment', 2], ['BE|burgundy', 3], ['AU|night', 2], ['XX|burgundy', 1],
  ]), 'blob10', 'blob11')
  // A build's devices spread evenly over the days it ran, as the SQL API gives them: one row per day.
  const builds: Row[] = ([
    ['bef17b8', dayName(last - 2), today, 0.18], ['136736a', dayName(last - 12), today, 0.52],
    ['e2769b1', period.from, dayName(last - 3), 0.26], ['none', period.from, today, 0.04],
  ] as const).flatMap(([blob2, from, to, part]) => {
    const days = dayNumber(to)! - dayNumber(from)! + 1
    return Array.from({ length: days }, (_, at) => ({ blob2, blob1: dayName(dayNumber(from)! + at), n: Math.round((devicesInRange * part) / days) }))
  })
  const starts = total(spread(startsInRange, [
    ['tb|5-7', 8], ['tb|8-10', 22], ['tb|11-13', 18], ['tb|14-15', 5], ['custom|8-10', 9], ['custom|11-13', 8], ['custom|16-20', 2],
    ['bmr|8-10', 5], ['bmr|11-13', 5], ['snv|8-10', 4], ['snv|11-13', 4], ['tb|1-4', 1],
  ]), 'blob13', 'blob14')
  const characters = ['imp', 'washerwoman', 'empath', 'fortuneteller', 'poisoner', 'chef', 'investigator', 'librarian', 'monk', 'slayer',
    'undertaker', 'ravenkeeper', 'virgin', 'soldier', 'mayor', 'butler', 'drunk', 'recluse', 'saint', 'spy', 'scarletwoman', 'baron',
    'fanggu', 'vigormortis', 'nodashii', 'vortox', 'zombuul', 'pukka', 'shabaloth', 'po']
    .map((id, place) => ({ blob12: id, n: Math.round(startsInRange * (0.9 - place * 0.025)) }))
  // Each error as the SQL API splits it, by the device it happened on: device, mode, browser,
  // system and country.
  const errors: Row[] = ([
    ['TypeError', "Cannot read properties of undefined (reading 'seat')", 'entry-3f9c0b1e5d7a2c4f6e8091a3b5c7d9e1.js:1:2345', 'game', 'error', 'bef17b8', 'phone|tab|chrome|android|FR', 12],
    ['TypeError', "Cannot read properties of undefined (reading 'seat')", 'entry-3f9c0b1e5d7a2c4f6e8091a3b5c7d9e1.js:1:2345', 'game', 'error', 'bef17b8', 'phone|installed|safari|ios|US', 7],
    ['QuotaExceededError', "Failed to execute 'setItem' on 'Storage': Setting the value exceeded the quota.", 'entry-3f9c0b1e5d7a2c4f6e8091a3b5c7d9e1.js:1:88123', 'game', 'rejection', 'bef17b8', 'tablet|installed|safari|ios|GB', 11],
    ['TypeError', 'Load failed', '', 'town', 'rejection', '136736a', 'phone|tab|safari|ios|FR', 5],
    ['TypeError', 'Load failed', '', 'town', 'rejection', '136736a', 'phone|tab|safari|ios|DE', 2],
    ['TypeError', 'Load failed', '', 'town', 'rejection', '136736a', 'phone|tab|chrome|ios|CA', 1],
    ['TypeError', 'Load failed', '', 'town', 'rejection', '136736a', 'computer|tab|safari|macos|FR', 1],
    ['TypeError', "Cannot read properties of undefined (reading 'seat')", 'entry-91aa4c2e6f8b0d1a3c5e7f9b2d4a6c8e.js:1:2290', 'game', 'error', '136736a', 'computer|tab|chrome|windows|DE', 6],
    ['RangeError', 'Maximum call stack size exceeded.', 'scripts:195:249', 'scripts', 'error', 'e2769b1', 'phone|tab|other|ios|US', 3],
    ['ReferenceError', 'zaloJSV2 is not defined', 'scripts:1:2', 'scripts', 'error', 'bef17b8', 'phone|tab|chrome|android|VN', 41],
    ['i', 'Failed to connect to MetaMask', 'inpage.js:9:5362', 'home', 'rejection', '136736a', 'computer|tab|chrome|windows|US', 2],
  ] as const).map(([blob12, blob13, blob14, blob15, blob16, blob17, device, n]) => {
    const [blob4, blob5, blob6, blob7, blob10] = device.split('|')
    return { blob12, blob13, blob14, blob15, blob16, blob17, blob4, blob5, blob6, blob7, blob10, n }
  })
  const all: Record<QueryName, readonly Row[]> = {
    daily, counters: counterRows(counted.range), countersBefore: counterRows(counted.before), languages, devices, windows, places, builds, starts, ends, characters, errors,
  }
  return Object.fromEntries(Object.entries(all).map(([name, rows]) => [name, { rows }])) as Record<QueryName, Result>
}

export const sampleShelf = (today: string): ShelfStats => {
  const last = dayNumber(today)!
  return {
    scripts: 1_284,
    bytes: 46_812_330,
    weight: 61_440_000,
    deposits: Array.from({ length: 14 }, (_, i) => ({ day: dayName(last - 13 + i), count: 3 + ((i * 7) % 11), bytes: 120_000 + i * 9_500 })),
  }
}
