import type { UsageKept, UsageMeta, UsageOp } from './usageDays'
import { applyOps, emptyKept, keepGamesDays, mergeDays, prune, usageBundle } from './usageDays'
import type { UsageDay } from './usageProtocol'
import { dayNumber, dayPoints, noBuild, readUsage, usageLimits } from './usageProtocol'

const meta: UsageMeta = { build: 'bef17b8', locale: 'fr', colour: 'plum' }
const facts = { device: 'phone', mode: 'tab', browser: 'safari', system: 'ios', width: '360-399', height: '800-899' } as const
const day = '2026-12-07'
const use = (name: string, game?: string, on = day): UsageOp => (game === undefined ? { kind: 'use', day: on, name } : { kind: 'use', day: on, name, game })
const start = (game: string, characters: readonly string[] = ['imp', 'washerwoman'], on = day): UsageOp =>
  ({ kind: 'start', day: on, game, start: { script: 'tb', seats: '8-10' }, characters })
const shape = { script: 'tb', seats: '8-10', nights: '3', minutes: '60-90', winner: 'good', named: 'most', actions: '50-99', deaths: '4-6' } as const
const end = (game: string, on = day): UsageOp => ({ kind: 'end', day: on, game, end: shape })
const left = (game: string, on = day, seen = day): UsageOp => ({ kind: 'left', day: on, seen, game, end: { ...shape, winner: 'none' } })
const joined = (game: string, on = day): UsageOp => ({ kind: 'joined', day: on, game })
const kept = (...ops: UsageOp[]): UsageKept => applyOps(emptyKept, ops, meta)
const only = (k: UsageKept): UsageDay => {
  expect(k.days).toHaveLength(1)
  return k.days[0]!
}

describe('counting', () => {
  test('counts times, and each game once a day', () => {
    const d = only(kept(use('game.play', 'g1'), use('game.play', 'g1'), use('game.play', 'g2'), use('home.news')))
    expect(d.counts).toEqual({ 'game.play': 3, 'home.news': 1 })
    expect(d.games).toEqual({ 'game.play': 2 })
    expect(d).toMatchObject({ day, build: 'bef17b8', locale: 'fr', colour: 'plum' })
  })

  test('remembers the games it has seen across writes, and starts again the next day', () => {
    const first = kept(use('board.kill', 'g1'))
    const again = applyOps(first, [use('board.kill', 'g1')], meta)
    expect(only(again).games).toEqual({ 'board.kill': 1 })
    const tomorrow = applyOps(again, [use('board.kill', 'g1', '2026-12-08')], meta)
    expect(tomorrow.days.map((d) => d.games)).toEqual([{ 'board.kill': 1 }, { 'board.kill': 1 }])
  })

  test('the games already seen today outlast the day being sent', () => {
    const first = kept(use('board.kill', 'g1'))
    const sent = { ...first, days: [] }
    expect(only(applyOps(sent, [use('board.kill', 'g1')], meta))).toMatchObject({ counts: { 'board.kill': 1 }, games: {} })
  })

  test('counts a daily counter once a day', () => {
    const daily = (on: string): UsageOp => ({ kind: 'daily', day: on, name: 'app.open' })
    const k = kept(daily(day), daily(day))
    expect(only(k).counts).toEqual({ 'app.open': 1 })
    expect(applyOps({ ...k, days: [] }, [daily(day)], meta).days).toEqual([])
    expect(applyOps(k, [daily('2026-12-08')], meta).days.map((d) => d.counts)).toEqual([{ 'app.open': 1 }, { 'app.open': 1 }])
  })

  test('starts and ends a game once, however often it is recorded', () => {
    const k = kept(start('g1'), start('g1'), start('g2', ['imp']), end('g1'), end('g1'))
    const d = only(k)
    expect(d.starts).toEqual([{ script: 'tb', seats: '8-10', n: 2 }])
    expect(d.ends).toEqual([{ ...shape, n: 1 }])
    expect(d.characters).toEqual({ imp: 2, washerwoman: 1 })
    expect(applyOps({ ...k, days: [] }, [start('g1'), end('g1')], meta).days).toEqual([])
  })

  test('describes a game left without an ending once, on the last day it was played, and never one it did not see start', () => {
    const k = kept(start('g1', [], '2026-12-01'), left('g1', '2026-12-03'), left('g1', '2026-12-03'), left('g9', '2026-12-03'), end('g1'))
    expect(k.days.map((d) => [d.day, d.lefts, d.ends])).toEqual([
      ['2026-12-01', [], []],
      ['2026-12-03', [{ ...shape, winner: 'none', n: 1 }], []],
    ])
    // Remembered by the day it was described, not the day it was last played.
    expect(k.ended).toEqual({ g1: dayNumber(day) })
  })

  test('counts a town another screen followed once for its game, and says so when the game is described', () => {
    const k = kept(start('g1'), start('g2'), start('g3'), joined('g1'), joined('g1'), joined('g3'), end('g1'), end('g2'), left('g3'))
    const d = only(k)
    expect(d.counts['town.joined']).toBe(2)
    expect(d.games['town.joined']).toBe(2)
    expect(d.ends).toEqual([{ ...shape, n: 2, joined: 1 }])
    expect(d.lefts).toEqual([{ ...shape, winner: 'none', n: 1, joined: 1 }])
    expect(applyOps({ ...k, days: [] }, [joined('g1')], meta).days).toEqual([])
    expect(prune(k, '2027-03-01').joined).toEqual({})
  })

  test('reads a day an older build kept, with no games left on it', () => {
    const { lefts: _, ...older } = only(kept(start('g1')))
    const k = applyOps({ ...emptyKept, days: [older], started: { g1: dayNumber(day)! } }, [left('g1')], meta)
    expect(only(k).lefts).toEqual([{ ...shape, winner: 'none', n: 1 }])
    expect(dayPoints(older)).toBe(1 + 2 + 1)
    expect(mergeDays([older], [only(k)])[0]!.lefts).toHaveLength(1)
  })

  test('adds up the same error, and keeps another apart', () => {
    const error = (message: string): UsageOp => ({ kind: 'error', day, error: { kind: 'error', name: 'TypeError', message, at: 'entry.js:1:2', area: 'game', build: 'bef17b8' } })
    expect(only(kept(error('x'), error('x'), error('y'))).errors.map((e) => [e.message, e.n])).toEqual([['x', 2], ['y', 1]])
  })

  test('counts an update only when a known build gives way to another', () => {
    const build = (b: string): UsageOp => ({ kind: 'build', day, build: b, counter: 'app.update' })
    const first = kept(build('aaaaaaa'))
    expect(first.days).toEqual([])
    expect(first.build).toBe('aaaaaaa')
    expect(applyOps(first, [build('aaaaaaa'), build(noBuild)], meta).days).toEqual([])
    expect(only(applyOps(first, [build('bbbbbbb')], meta)).counts).toEqual({ 'app.update': 1 })
  })

  test('labels a day once, naming its build when it comes to be known', () => {
    const early = applyOps(emptyKept, [use('app.visit')], { ...meta, build: noBuild })
    expect(only(early).build).toBe(noBuild)
    const later = applyOps(early, [use('home.news')], { build: 'ccccccc', locale: 'de', colour: 'teal' })
    expect(only(later)).toMatchObject({ build: 'ccccccc', locale: 'fr', colour: 'plum' })
  })

  test('holds each list to what one day may send', () => {
    const many = Array.from({ length: 100 }, (_, i) => i)
    const letters = (i: number) => `c${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`
    const ops: UsageOp[] = many.map((i) => ({ kind: 'start', day, game: `g${i}`, start: { script: 'tb', seats: '8-10' }, characters: [letters(i)] }))
    const errors: UsageOp[] = many.map((i) => ({ kind: 'error', day, error: { kind: 'error', name: 'Error', message: `m${i}`, area: 'home', build: noBuild } }))
    const d = only(kept(...ops, ...errors))
    expect(d.starts).toEqual([{ script: 'tb', seats: '8-10', n: 100 }])
    expect(Object.keys(d.characters)).toHaveLength(usageLimits.characters)
    expect(d.errors).toHaveLength(usageLimits.errors)
    const seats = (n: number): UsageOp => ({ kind: 'start', day, game: `s${n}`, start: { script: 'custom', seats: String(n) }, characters: [] })
    expect(only(kept(...many.map(seats))).starts).toHaveLength(usageLimits.tuples)
  })
})

describe('keeping', () => {
  test('drops days the site would refuse, and game ids past their use', () => {
    const k: UsageKept = {
      ...kept(use('app.visit', undefined, '2026-10-01'), use('app.visit', undefined, '2026-11-20')),
      started: { old: dayNumber(day)! - keepGamesDays - 1, recent: dayNumber(day)! - keepGamesDays },
      ended: { old: 0 },
    }
    const now = prune(k, day)
    expect(now.days.map((d) => d.day)).toEqual(['2026-11-20'])
    expect(Object.keys(now.started)).toEqual(['recent'])
    expect(now.ended).toEqual({})
    expect(keepGamesDays).toBeGreaterThan(usageLimits.days)
    expect(prune(now, day)).toBe(now)
  })

  test('puts back a bundle that could not be sent, adding up a day counted meanwhile', () => {
    const sent = kept(use('game.play', 'g1'), start('g1'), use('app.visit', undefined, '2026-12-06')).days
    const meanwhile = applyOps(emptyKept, [use('game.play', 'g2'), start('g2', ['imp', 'monk'])], meta).days
    const merged = mergeDays(sent, meanwhile)
    expect(merged.map((d) => d.day)).toEqual(['2026-12-06', day])
    expect(merged[1]).toMatchObject({
      counts: { 'game.play': 2 }, games: { 'game.play': 2 }, starts: [{ script: 'tb', seats: '8-10', n: 2 }], characters: { imp: 2, washerwoman: 1, monk: 1 },
    })
  })
})

describe('the bundle', () => {
  test('is nothing when no day waits', () => {
    expect(usageBundle([], facts, day)).toBeUndefined()
  })

  test('holds only what the protocol reads, and no game id', () => {
    const k = kept(use('game.play', 'g-secret-1'), start('g-secret-1'), end('g-secret-1'), { kind: 'daily', day, name: 'app.open' })
    const bundle = usageBundle(k.days, facts, day)!
    expect(readUsage(JSON.parse(JSON.stringify(bundle)), day)).toEqual(bundle)
    expect(JSON.stringify(bundle)).not.toContain('g-secret-1')
  })

  test('leaves out days too old to send', () => {
    const days = kept(use('app.visit', undefined, '2026-10-01'), use('app.visit')).days
    expect(usageBundle(days, facts, day)?.days.map((d) => d.day)).toEqual([day])
  })

  test('drops the oldest characters first, then the oldest days, to fit one request', () => {
    const letters = (i: number) => `c${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`
    const days = ['2026-12-04', '2026-12-05', '2026-12-06', day].map((on, n) =>
      kept(...Array.from({ length: 30 }, (_, i) => start(`g${n}-${i}`, Array.from({ length: 3 }, (_, j) => letters(i * 3 + j)), on))).days[0]!)
    expect(days.reduce((total, d) => total + dayPoints(d), 0)).toBeGreaterThan(usageLimits.points)
    const bundle = usageBundle(days, facts, day)!
    expect(bundle.days.reduce((total, d) => total + dayPoints(d), 0)).toBeLessThanOrEqual(usageLimits.points)
    expect(bundle.days.map((d) => Object.keys(d.characters).length)).toEqual([0, 0, 80, 80])
    expect(readUsage(bundle, day)).toEqual(bundle)

    const heavier = [...days, ...days.map((d) => ({ ...d, day: d.day.replace('2026-12', '2026-11') }))].sort((a, b) => (a.day < b.day ? -1 : 1))
    const cut = usageBundle(heavier, facts, day)!
    expect(cut.days.at(-1)?.day).toBe(day)
    expect(cut.days.reduce((total, d) => total + dayPoints(d), 0)).toBeLessThanOrEqual(usageLimits.points)
    expect(new TextEncoder().encode(JSON.stringify(cut)).length).toBeLessThanOrEqual(usageLimits.bytes)
  })
})
