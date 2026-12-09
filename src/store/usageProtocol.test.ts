import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { editions } from '../content'
import type { UsageBundle } from './usageProtocol'
import {
  actionRange, dayNumber, dayPoints, deathRange, heightRange, localDay, minuteRange, namedShare, nightRange, noBuild, readUsage,
  scrubErrorMessage, seatRange, usageCounters, usageLimits, usageScripts, usageVersion, widthRange,
} from './usageProtocol'

const today = '2026-12-07'

const bundle = (days: readonly unknown[], over: Record<string, unknown> = {}): unknown => ({
  v: usageVersion, device: 'phone', mode: 'installed', browser: 'safari', system: 'ios', width: '360-399', height: '800-899', days, ...over,
})

const aDay = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  day: '2026-12-06', build: 'bef17b8', locale: 'fr', colour: 'burgundy',
  counts: { 'app.open': 1, 'game.play': 3 },
  games: { 'game.play': 2 },
  starts: [{ script: 'tb', seats: '8-10', n: 1 }],
  ends: [{ script: 'tb', seats: '8-10', nights: '3', minutes: '60-90', winner: 'good', named: 'most', actions: '50-99', deaths: '4-6', n: 2, joined: 1 }],
  lefts: [{ script: 'bmr', seats: '5-7', nights: '1', minutes: '0-15', winner: 'none', named: 'none', actions: '0-9', deaths: '0', n: 1 }],
  characters: { imp: 1, washerwoman: 1 },
  errors: [{ kind: 'error', name: 'TypeError', message: 'x is not a function', at: 'entry-3f9c.js:1:2345', area: 'game', build: 'bef17b8', n: 2 }],
  ...over,
})

const read = (value: unknown): UsageBundle | undefined => readUsage(value, today)
const firstDay = (value: unknown) => read(value)?.days[0]

describe('ranges', () => {
  it('names the range a number falls in', () => {
    expect([0, 359, 360, 390, 1440, 4000].map(widthRange)).toEqual(['0-359', '0-359', '360-399', '360-399', '1440+', '1440+'])
    expect([568, 844].map(heightRange)).toEqual(['560-639', '800-899'])
    expect([1, 4, 5, 7, 8, 15, 16, 20].map(seatRange)).toEqual(['1-4', '1-4', '5-7', '5-7', '8-10', '14-15', '16-20', '16-20'])
    expect([0, 1, 7, 12].map(nightRange)).toEqual(['0', '1', '7+', '7+'])
    expect([0, 14.9, 15, 75, 500].map(minuteRange)).toEqual(['0-15', '0-15', '15-30', '60-90', '180+'])
  })

  it('knows every edition, and custom for the rest', () => {
    expect(usageScripts).toEqual([...editions.map((edition) => edition.id), 'custom'])
  })
})

describe('days', () => {
  it('counts a real day and refuses the rest', () => {
    expect(dayNumber('1970-01-02')).toBe(1)
    expect(dayNumber('2026-02-30')).toBeUndefined()
    expect(dayNumber('2026-12-07T10:00')).toBeUndefined()
    expect(dayNumber('yesterday')).toBeUndefined()
  })

  it("writes the device's own day", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('scrubErrorMessage', () => {
  it('keeps a property the browser names', () => {
    expect(scrubErrorMessage("Cannot read properties of undefined (reading 'seat')")).toBe("Cannot read properties of undefined (reading 'seat')")
    expect(scrubErrorMessage("Failed to execute 'setItem' on 'Storage': Setting the value exceeded the quota."))
      .toBe("Failed to execute 'setItem' on 'Storage': Setting the value exceeded the quota.")
    expect(scrubErrorMessage("undefined is not an object (evaluating 't.seats[e].name')")).toBe("undefined is not an object (evaluating 't.seats[e].name')")
  })

  it('drops text that may have been typed', () => {
    expect(scrubErrorMessage('Unexpected token \'A\', "Alice is the Imp" is not valid JSON')).toBe('Unexpected token \'...\', "..." is not valid JSON')
    expect(scrubErrorMessage('No script named "Bob\'s homebrew"')).toBe('No script named "..."')
    expect(scrubErrorMessage("Failed to execute 'querySelector' on 'Document': '#Alice & Bob' is not a valid selector."))
      .toBe("Failed to execute 'querySelector' on 'Document': '...' is not a valid selector.")
    expect(scrubErrorMessage("Cannot read properties of undefined (reading 'Alice is evil')")).toBe("Cannot read properties of undefined (reading '...')")
  })

  it('drops addresses and long numbers, and leaves an apostrophe alone', () => {
    expect(scrubErrorMessage("Can't load https://botcgrimoire.com/game/abc123?x=1 for someone@example.com at 1733500000000"))
      .toBe("Can't load <url> for <mail> at #")
  })

  it('flattens and cuts the message', () => {
    expect(scrubErrorMessage('  a\n\tb  ')).toBe('a b')
    expect(scrubErrorMessage('x'.repeat(500))).toHaveLength(usageLimits.message)
  })

  it('changes nothing the second time', () => {
    const once = scrubErrorMessage('Unexpected token \'A\', "Alice" is not valid JSON at https://a.b/c 123456')
    expect(scrubErrorMessage(once)).toBe(once)
  })
})

describe('readUsage', () => {
  it('keeps a well-formed bundle as it is', () => {
    const sent = bundle([aDay()])
    expect(read(sent)).toEqual(sent)
  })

  it('refuses what is not a bundle', () => {
    for (const value of [undefined, null, 'text', 3, [], {}, bundle([], { v: 2 }), bundle([], { device: 'watch' }), bundle([], { width: 390 })]) {
      expect(read(value)).toBeUndefined()
    }
    expect(readUsage(bundle([]), 'not a day')).toBeUndefined()
  })

  it('leaves behind every field that is not listed', () => {
    const kept = read(bundle([aDay({ name: 'Alice', notes: ['secret'], id: 'device-1' })], { ip: '203.0.113.7', userAgent: 'Mozilla/5.0', id: 'abc' }))
    expect(Object.keys(kept!).sort()).toEqual(['browser', 'days', 'device', 'height', 'mode', 'system', 'v', 'width'])
    expect(Object.keys(kept!.days[0]!).sort()).toEqual(['build', 'characters', 'colour', 'counts', 'day', 'ends', 'errors', 'games', 'lefts', 'locale', 'starts'])
    expect(JSON.stringify(kept)).not.toMatch(/Alice|secret|device-1|203\.0|Mozilla/)
  })

  it('takes a game described the older way, and holds its new facts to their lists', () => {
    const older = { script: 'tb', seats: '8-10', nights: '3', minutes: '60-90', winner: 'good', n: 2 }
    const kept = firstDay(bundle([aDay({
      ends: [older, { ...older, named: 'Alice', actions: '12', deaths: '4-6', joined: 9 }, { ...older, joined: 0.5, name: 'Alice' }],
      lefts: undefined,
    })]))
    expect(kept?.ends).toEqual([older, { ...older, deaths: '4-6', joined: 2 }, older])
    expect(kept?.lefts).toEqual([])
  })

  it('says how many seats have a typed name, how much was done and how many died, as ranges', () => {
    expect([namedShare(0, 8), namedShare(1, 8), namedShare(3, 8), namedShare(4, 8), namedShare(7, 8), namedShare(8, 8), namedShare(0, 0)])
      .toEqual(['none', 'some', 'some', 'most', 'most', 'all', 'none'])
    expect([actionRange(0), actionRange(9), actionRange(10), actionRange(99), actionRange(5000)]).toEqual(['0-9', '0-9', '10-24', '50-99', '200+'])
    expect([deathRange(0), deathRange(1), deathRange(3), deathRange(4), deathRange(12)]).toEqual(['0', '1', '2-3', '4-6', '7+'])
  })

  it('drops a counter that is not on the list, and a count that is not one', () => {
    const kept = firstDay(bundle([aDay({
      counts: { 'app.open': 1, 'secret.counter': 4, 'app.visit': 0, 'game.play': 2.5, __proto__: 3 },
      games: { 'app.open': 1, 'app.visit': 2, 'made.up': 1 },
    })]))
    expect(kept?.counts).toEqual({ 'app.open': 1 })
    expect(kept?.games).toEqual({ 'app.open': 1 })
  })

  it('holds a count to its limit', () => {
    expect(firstDay(bundle([aDay({ counts: { 'app.visit': 1e12 } })]))?.counts).toEqual({ 'app.visit': usageLimits.count })
  })

  it('accepts only days near today, each once', () => {
    const days = ['2026-12-08', '2026-12-07', '2026-12-07', '2026-11-06', '2026-11-05', '2026-12-09', '2026-13-01'].map((day) => aDay({ day }))
    expect(read(bundle(days))?.days.map((each) => each.day)).toEqual(['2026-12-08', '2026-12-07', '2026-11-06'])
  })

  it('drops a day with no language or style, and names no build it cannot read', () => {
    expect(read(bundle([aDay({ locale: 'français, de préférence' })]))?.days).toEqual([])
    expect(read(bundle([aDay({ colour: 7 })]))?.days).toEqual([])
    expect(firstDay(bundle([aDay({ build: '<script>' })]))?.build).toBe(noBuild)
  })

  it('keeps game starts and endings whose every value is listed', () => {
    const kept = firstDay(bundle([aDay({
      starts: [{ script: 'tb', seats: '8-10', n: 2 }, { script: 'My homebrew', seats: '8-10', n: 1 }, { script: 'custom', seats: '9', n: 1 }, 'tb'],
      ends: [{ script: 'custom', seats: '5-7', nights: '7+', minutes: '180+', winner: 'none', n: 1 }, { script: 'tb', seats: '5-7', nights: '2', minutes: '45', winner: 'good', n: 1 }],
    })]))
    expect(kept?.starts).toEqual([{ script: 'tb', seats: '8-10', n: 2 }])
    expect(kept?.ends).toEqual([{ script: 'custom', seats: '5-7', nights: '7+', minutes: '180+', winner: 'none', n: 1 }])
  })

  it('keeps characters by id only', () => {
    expect(firstDay(bundle([aDay({ characters: { imp: 2, 'My Homebrew Demon': 1, lilmonsta: 1, a: 1, imp2: 1 } })]))?.characters).toEqual({ imp: 2, lilmonsta: 1 })
  })

  it('scrubs an error again and drops one it cannot place', () => {
    const kept = firstDay(bundle([aDay({
      errors: [
        { kind: 'rejection', name: 'SyntaxError', message: '"Alice" is not valid JSON', at: '../../etc/passwd', area: 'scripts', build: 'nope', n: 1, stack: 'at Alice' },
        { kind: 'error', name: 'Type Error!', message: 'x', area: 'game', n: 1 },
        { kind: 'error', name: 'TypeError', message: 'x', area: '/game/abc123', n: 1 },
      ],
    })]))
    expect(kept?.errors).toEqual([{ kind: 'rejection', name: 'SyntaxError', message: '"..." is not valid JSON', area: 'scripts', build: noBuild, n: 1 }])
  })

  it('holds each list to its length', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => i)
    const kept = firstDay(bundle([aDay({
      starts: many(100).map(() => ({ script: 'tb', seats: '8-10', n: 1 })),
      errors: many(50).map(() => ({ kind: 'error', name: 'Error', message: 'x', area: 'home', n: 1 })),
      characters: Object.fromEntries(many(200).map((i) => [`c${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, 1])),
    })]))
    expect(kept?.starts).toHaveLength(usageLimits.tuples)
    expect(kept?.errors).toHaveLength(usageLimits.errors)
    expect(Object.keys(kept!.characters)).toHaveLength(usageLimits.characters)
  })

  it('stops before a bundle passes the rows one request may write', () => {
    const heavy = (day: string) => aDay({ day, characters: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`ch${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, 1])) })
    const kept = read(bundle(['2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04'].map(heavy)))!
    expect(kept.days.length).toBeLessThan(4)
    expect(kept.days.reduce((sum, each) => sum + dayPoints(each), 0)).toBeLessThanOrEqual(usageLimits.points)
  })

  // CONTRIBUTING.md: anything newly counted is added to the privacy page in the same change.
  it('has every counter on the privacy page, and no other there', () => {
    const page = readFileSync(new URL('../../PRIVACY.md', import.meta.url), 'utf8')
    const listed = [...page.matchAll(/^\| `([a-zA-Z.]+)` \|/gm)].map((row) => row[1])
    expect([...listed].sort()).toEqual([...usageCounters].sort())
  })

  it('lists only counters named the same way', () => {
    for (const name of usageCounters) expect(name).toMatch(/^[a-z]+(\.[a-zA-Z]+)+$/)
    expect(new Set(usageCounters).size).toBe(usageCounters.length)
  })
})
