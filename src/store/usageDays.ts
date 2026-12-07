// What the device keeps for the usage counts, and the bundle made of it (docs/store.md, Usage
// counts). Pure, so the counting and the limits are tested without a browser; usage.ts holds the
// buffer, the timers and the sending.
//
// Counts are kept as `UsageDay`s, already in the shape a bundle sends. Beside them the device keeps
// what it needs to count a thing once: the games already counted as started or ended, and which
// games each counter has already seen today. Those hold game ids, so they never go into a bundle.
import type { UsageBundle, UsageDay, UsageError, UsageGameEnd, UsageGameStart } from './usageProtocol'
import { dayNumber, dayPoints, noBuild, usageLimits, usageVersion } from './usageProtocol'

export interface UsageKept {
  readonly days: readonly UsageDay[] // waiting to be sent, oldest first
  readonly today?: { readonly day: string; readonly seen: readonly string[] } // `counter game` pairs already in that day's `games`
  readonly opened?: string // the last day `app.open` was counted
  readonly started: Readonly<Record<string, number>> // games counted as started, by id, with the day number they were
  readonly ended: Readonly<Record<string, number>>
  readonly sentAt?: number // when the last bundle was taken out to be sent
  readonly build?: string // the last build seen running, so a new one counts as an update
}

export const emptyKept: UsageKept = { days: [], started: {}, ended: {} }

// What a new day is labelled with: the build, language and style in use when its first count is
// made.
export interface UsageMeta {
  readonly build: string
  readonly locale: string
  readonly colour: string
}

// One count as the app made it, buffered until the next write.
export type UsageOp =
  | { readonly kind: 'use'; readonly day: string; readonly name: string; readonly game?: string }
  | { readonly kind: 'daily'; readonly day: string; readonly name: string } // once a day at most
  | { readonly kind: 'start'; readonly day: string; readonly game: string; readonly start: Omit<UsageGameStart, 'n'>; readonly characters: readonly string[] }
  | { readonly kind: 'end'; readonly day: string; readonly game: string; readonly end: Omit<UsageGameEnd, 'n'> }
  | { readonly kind: 'error'; readonly day: string; readonly error: Omit<UsageError, 'n'> }
  | { readonly kind: 'build'; readonly day: string; readonly build: string; readonly counter: string } // counts `counter` when the build changed

// A game id is kept for this long after it was counted, which outlasts any game left open.
export const keepGamesDays = 60

type Mutable<T> = { -readonly [K in keyof T]: T[K] }
type Day = Mutable<Omit<UsageDay, 'counts' | 'games' | 'characters' | 'starts' | 'ends' | 'errors'>> & {
  counts: Record<string, number>
  games: Record<string, number>
  characters: Record<string, number>
  starts: Mutable<UsageGameStart>[]
  ends: Mutable<UsageGameEnd>[]
  errors: Mutable<UsageError>[]
}

const copy = (day: UsageDay): Day => ({
  ...day,
  counts: { ...day.counts },
  games: { ...day.games },
  characters: { ...day.characters },
  starts: day.starts.map((one) => ({ ...one })),
  ends: day.ends.map((one) => ({ ...one })),
  errors: day.errors.map((one) => ({ ...one })),
})

const blank = (day: string, meta: UsageMeta): Day =>
  ({ day, build: meta.build, locale: meta.locale, colour: meta.colour, counts: {}, games: {}, characters: {}, starts: [], ends: [], errors: [] })

const more = (n: number | undefined, by = 1): number => Math.min((n ?? 0) + by, usageLimits.count)
const sameStart = (a: Omit<UsageGameStart, 'n'>, b: Omit<UsageGameStart, 'n'>) => a.script === b.script && a.seats === b.seats
const sameEnd = (a: Omit<UsageGameEnd, 'n'>, b: Omit<UsageGameEnd, 'n'>) =>
  sameStart(a, b) && a.nights === b.nights && a.minutes === b.minutes && a.winner === b.winner
const sameError = (a: Omit<UsageError, 'n'>, b: Omit<UsageError, 'n'>) =>
  a.kind === b.kind && a.name === b.name && a.message === b.message && a.at === b.at && a.area === b.area && a.build === b.build

// Adds `n` to the matching entry, or a new entry while the list has room.
const tally = <T extends { n: number }>(list: T[], entry: Omit<T, 'n'>, same: (a: Omit<T, 'n'>, b: Omit<T, 'n'>) => boolean, most: number, n = 1) => {
  const found = list.find((one) => same(one, entry))
  if (found) found.n = more(found.n, n)
  else if (list.length < most) list.push({ ...entry, n: Math.min(n, usageLimits.count) } as T)
}

const addCharacter = (characters: Record<string, number>, id: string, n = 1) => {
  if (characters[id] !== undefined || Object.keys(characters).length < usageLimits.characters) characters[id] = more(characters[id], n)
}

// The buffered counts written into what the device keeps. A game already counted as started or
// ended is not counted again, and a counter counts a game in a day's `games` once.
export const applyOps = (kept: UsageKept, ops: readonly UsageOp[], meta: UsageMeta): UsageKept => {
  if (ops.length === 0) return kept
  const days = kept.days.map(copy)
  const started = { ...kept.started }
  const ended = { ...kept.ended }
  let today = kept.today
  let seen = new Set(today?.seen)
  let opened = kept.opened
  let build = kept.build
  const dayFor = (name: string): Day => {
    let found = days.find((one) => one.day === name)
    if (!found) {
      found = blank(name, meta)
      days.push(found)
    } else if (found.build === noBuild && meta.build !== noBuild) found.build = meta.build
    return found
  }
  const tick = (day: string, name: string, game?: string) => {
    const into = dayFor(day)
    into.counts[name] = more(into.counts[name])
    if (game === undefined) return
    if (today?.day !== day) {
      today = { day, seen: [] }
      seen = new Set()
    }
    const key = `${name} ${game}`
    if (seen.has(key)) return
    seen.add(key)
    into.games[name] = more(into.games[name])
  }
  for (const op of ops) {
    switch (op.kind) {
      case 'use':
        tick(op.day, op.name, op.game)
        break
      case 'daily':
        if (opened === op.day) break
        opened = op.day
        tick(op.day, op.name)
        break
      case 'start': {
        if (started[op.game] !== undefined) break
        started[op.game] = dayNumber(op.day) ?? 0
        const into = dayFor(op.day)
        tally(into.starts, op.start, sameStart, usageLimits.tuples)
        for (const id of op.characters) addCharacter(into.characters, id)
        break
      }
      case 'end':
        if (ended[op.game] !== undefined) break
        ended[op.game] = dayNumber(op.day) ?? 0
        tally(dayFor(op.day).ends, op.end, sameEnd, usageLimits.tuples)
        break
      case 'error':
        tally(dayFor(op.day).errors, op.error, sameError, usageLimits.errors)
        break
      case 'build':
        if (op.build === noBuild || op.build === build) break
        if (build !== undefined) tick(op.day, op.counter)
        build = op.build
        break
    }
  }
  days.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
  return {
    ...kept,
    days,
    started,
    ended,
    ...(today ? { today: { day: today.day, seen: [...seen] } } : {}),
    ...(opened !== undefined ? { opened } : {}),
    ...(build !== undefined ? { build } : {}),
  }
}

// Days too old for the site to take, and game ids kept past their use, go.
export const prune = (kept: UsageKept, today: string): UsageKept => {
  const now = dayNumber(today)
  if (now === undefined) return kept
  const recent = (day: string) => {
    const at = dayNumber(day)
    return at !== undefined && at >= now - usageLimits.days && at <= now + 1
  }
  const fresh = (games: Readonly<Record<string, number>>) =>
    Object.fromEntries(Object.entries(games).filter(([, at]) => at >= now - keepGamesDays))
  const days = kept.days.filter((day) => recent(day.day))
  const started = fresh(kept.started)
  const ended = fresh(kept.ended)
  const same = days.length === kept.days.length && Object.keys(started).length === Object.keys(kept.started).length
    && Object.keys(ended).length === Object.keys(kept.ended).length
  return same ? kept : { ...kept, days, started, ended }
}

const sum = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): Record<string, number> => {
  const out: Record<string, number> = { ...a }
  for (const [key, n] of Object.entries(b)) out[key] = more(out[key], n)
  return out
}

// Days that could not be sent go back in front of whatever was counted meanwhile. A day in both
// adds up: its games were counted once across the two, since the device keeps which it has seen.
export const mergeDays = (back: readonly UsageDay[], into: readonly UsageDay[]): readonly UsageDay[] => {
  const days = back.map(copy)
  for (const later of into) {
    const day = days.find((one) => one.day === later.day)
    if (!day) {
      days.push(copy(later))
      continue
    }
    day.counts = sum(day.counts, later.counts)
    day.games = sum(day.games, later.games)
    for (const [id, n] of Object.entries(later.characters)) addCharacter(day.characters, id, n)
    for (const one of later.starts) tally(day.starts, one, sameStart, usageLimits.tuples, one.n)
    for (const one of later.ends) tally(day.ends, one, sameEnd, usageLimits.tuples, one.n)
    for (const one of later.errors) tally(day.errors, one, sameError, usageLimits.errors, one.n)
  }
  return days.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
}

// The device as a bundle describes it.
export type UsageFacts = Omit<UsageBundle, 'v' | 'days'>

const bytes = (bundle: UsageBundle): number => new TextEncoder().encode(JSON.stringify(bundle)).length

// The bundle that would be sent now, or nothing when no day waits. It keeps to what the site takes
// in one request: the newest days the protocol allows, then, while it is still too big, the oldest
// days lose their characters, then the oldest days go.
export const usageBundle = (days: readonly UsageDay[], device: UsageFacts, today: string): UsageBundle | undefined => {
  const now = dayNumber(today)
  if (now === undefined) return undefined
  let kept = days.filter((day) => {
    const at = dayNumber(day.day)
    return at !== undefined && at >= now - usageLimits.days && at <= now + 1
  }).slice(-usageLimits.days)
  const bundle = (list: readonly UsageDay[]): UsageBundle => ({ v: usageVersion, ...device, days: list })
  const fits = (list: readonly UsageDay[]) =>
    list.reduce((total, day) => total + dayPoints(day), 0) <= usageLimits.points && bytes(bundle(list)) <= usageLimits.bytes
  for (let i = 0; i < kept.length && !fits(kept); i++) {
    const day = kept[i]!
    if (Object.keys(day.characters).length > 0) kept = kept.map((one) => (one === day ? { ...day, characters: {} } : one))
  }
  while (kept.length > 0 && !fits(kept)) kept = kept.slice(1)
  return kept.length > 0 ? bundle(kept) : undefined
}
