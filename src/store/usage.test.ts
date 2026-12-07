import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'

import { closeDb, putSettings, updateUsage } from './db'
import type { UsageEnv } from './usage'
import { createUsage, errorPlace, errorReport, sendEvery, usageArea } from './usage'
import type { UsageKept } from './usageDays'
import type { UsageBundle } from './usageProtocol'
import { localDay, readUsage } from './usageProtocol'

beforeEach(async () => {
  await closeDb()
  indexedDB = new IDBFactory()
})

const noon = new Date(2026, 11, 7, 12).getTime()
const today = localDay(new Date(noon))
const facts = { device: 'computer', mode: 'tab', browser: 'firefox', system: 'linux', width: '1440+', height: '900-1079' } as const

// A device whose clock, network and site answer as the test says.
const device = () => {
  const sent: UsageBundle[] = []
  const timers: (() => void)[] = []
  const world = {
    now: noon,
    online: true,
    answer: 204 as number | 'offline' | 'never' | 'held',
    sent,
    timers,
    // While the answer is held, this gives it.
    release: (_answer: number | 'offline') => {},
  }
  const env: UsageEnv = {
    now: () => world.now,
    update: updateUsage,
    send: (body) => {
      sent.push(JSON.parse(body) as UsageBundle)
      const answer = world.answer
      if (answer === 'never') return new Promise(() => {})
      if (answer === 'held') return new Promise<number>((resolve, reject) => {
        world.release = (given) => (given === 'offline' ? reject(new TypeError('Failed to fetch')) : resolve(given))
      })
      return answer === 'offline' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(answer)
    },
    online: () => world.online,
    facts: () => facts,
    later: (run) => {
      timers.push(run)
      return () => { timers.splice(timers.indexOf(run), 1) }
    },
  }
  return { world, usage: createUsage(env) }
}

const stored = () => updateUsage((value) => value) as Promise<UsageKept | undefined>
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('counting', () => {
  test('waits for the settings, and keeps nothing when the switch turns out off', async () => {
    const { usage } = device()
    usage.count('home.news')
    expect(usage.isOn()).toBe(false)
    usage.configure(false, 'en', 'burgundy')
    usage.count('home.news')
    await usage.flush()
    expect(await stored()).toBeUndefined()
    expect(await usage.pending()).toBeUndefined()
  })

  test('writes what it counted a moment later, in one go', async () => {
    const { usage, world } = device()
    world.online = false
    usage.count('home.news')
    usage.configure(true, 'fr', 'plum')
    await usage.sendIfDue()
    usage.count('game.play', 'g1')
    usage.count('game.play', 'g1')
    expect(world.timers).toHaveLength(1)
    world.timers[0]!()
    await usage.flush()
    const day = (await stored())?.days[0]
    expect(day).toMatchObject({ day: today, locale: 'fr', colour: 'plum', counts: { 'app.visit': 1, 'app.open': 1, 'home.news': 1, 'game.play': 2 }, games: { 'game.play': 1 } })
  })

  test('shows exactly what would be sent, and leaves it waiting', async () => {
    const { usage, world } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    usage.started('g1', { script: 'snv', seats: '11-13' }, ['vortox'])
    const pending = await usage.pending()
    expect(pending).toEqual(readUsage(pending, today))
    expect(pending?.days[0]?.starts).toEqual([{ script: 'snv', seats: '11-13', n: 1 }])
    expect(JSON.stringify(pending)).not.toContain('g1')
    expect((await stored())?.days).toHaveLength(1)
  })
})

describe('coming back to the app', () => {
  test('counts the app opened once on each day it is looked at', async () => {
    const { usage, world } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    usage.resumed()
    await usage.flush()
    world.now += 24 * 60 * 60 * 1000
    usage.resumed()
    usage.resumed()
    await usage.flush()
    const kept = await stored()
    expect(kept?.days.map((day) => day.counts['app.open'])).toEqual([1, 1])
    expect(kept?.days.map((day) => day.counts['app.visit'])).toEqual([1, undefined])
  })

  test('does nothing with the switch off', async () => {
    const { usage } = device()
    usage.configure(false, 'en', 'burgundy')
    usage.resumed()
    await usage.flush()
    await settle()
    expect(await stored()).toBeUndefined()
  })
})

describe('sending', () => {
  test('sends what waits when the app opens, then waits an hour', async () => {
    const { usage, world } = device()
    usage.configure(true, 'en', 'burgundy')
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toHaveLength(1)
    expect(world.sent[0]!.days[0]!.counts).toEqual({ 'app.visit': 1, 'app.open': 1 })
    expect((await stored())?.days).toEqual([])

    usage.count('home.news')
    await usage.sendIfDue()
    expect(world.sent).toHaveLength(1)
    expect((await stored())?.days[0]?.counts).toEqual({ 'home.news': 1 })

    world.now += sendEvery
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toHaveLength(2)
    expect(world.sent[1]!.days[0]!.counts).toEqual({ 'home.news': 1 })
  })

  test('sends nothing offline, or when nothing waits', async () => {
    const { usage, world } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    await usage.sendIfDue()
    expect(world.sent).toEqual([])
    world.online = true
    world.answer = 204
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toHaveLength(1)
    world.now += sendEvery
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toHaveLength(1)
  })

  test.each([500, 503, 429, 'offline' as const])('puts the bundle back after a %s, for the next turn', async (answer) => {
    const { usage, world } = device()
    world.answer = answer
    usage.configure(true, 'en', 'burgundy')
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toHaveLength(1)
    usage.count('home.news')
    await usage.flush()
    await settle()
    const kept = await stored()
    expect(kept?.days[0]?.counts).toEqual({ 'app.visit': 1, 'app.open': 1, 'home.news': 1 })
    // The next try waits its hour, as any other.
    world.answer = 204
    await usage.sendIfDue()
    expect(world.sent).toHaveLength(1)
    world.now += sendEvery
    await usage.sendIfDue()
    await settle()
    expect(world.sent[1]!.days[0]!.counts).toEqual({ 'app.visit': 1, 'app.open': 1, 'home.news': 1 })
  })

  test('drops a bundle the site refuses for what it is', async () => {
    const { usage, world } = device()
    world.answer = 400
    usage.configure(true, 'en', 'burgundy')
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toHaveLength(1)
    expect((await stored())?.days).toEqual([])
  })

  test('a page that dies on the way loses the bundle, never sends it twice', async () => {
    const { usage, world } = device()
    world.answer = 'never'
    usage.configure(true, 'en', 'burgundy')
    await usage.flush()
    await settle()
    expect(world.sent).toHaveLength(1)
    expect((await stored())?.days).toEqual([])
    // Another window, or the next load, finds nothing to send.
    const next = device()
    next.world.now += sendEvery
    next.usage.configure(true, 'en', 'burgundy')
    await next.usage.sendIfDue()
    await settle()
    // The app opened earlier today, so this load counts a visit alone.
    expect(next.world.sent[0]?.days[0]?.counts).toEqual({ 'app.visit': 1 })
  })
})

describe('turning it off', () => {
  test('deletes what waited and counts nothing more', async () => {
    const { usage, world } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    usage.count('home.news')
    await usage.flush()
    expect(await stored()).toBeDefined()
    usage.configure(false, 'en', 'burgundy')
    usage.count('home.news')
    usage.started('g1', { script: 'tb', seats: '5-7' }, [])
    await usage.flush()
    await settle()
    expect(await stored()).toBeUndefined()
    expect(await usage.pending()).toBeUndefined()
    world.online = true
    await usage.sendIfDue()
    expect(world.sent).toEqual([])
  })

  test('deletes counts kept from before, when the app loads with the switch off', async () => {
    const before = device()
    before.world.online = false
    before.usage.configure(true, 'en', 'burgundy')
    await before.usage.flush()
    expect(await stored()).toBeDefined()
    const { usage } = device()
    usage.configure(false, 'en', 'burgundy')
    await usage.flush()
    await settle()
    expect(await stored()).toBeUndefined()
  })

  test('another window turning it off stops this one keeping or sending', async () => {
    const { usage, world } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    usage.count('home.news')
    await usage.flush()
    expect(await stored()).toBeDefined()
    await putSettings({ locale: 'en', boardColour: 'burgundy', usage: false })
    world.online = true
    world.now += sendEvery
    usage.count('home.about')
    await usage.sendIfDue()
    await settle()
    expect(world.sent).toEqual([])
    expect(await usage.pending()).toBeUndefined()
    await putSettings({ locale: 'en', boardColour: 'burgundy' })
    expect(await stored()).toBeUndefined()
  })

  test('a bundle that failed while the switch went off is not put back', async () => {
    const { usage, world } = device()
    world.answer = 'held'
    usage.configure(true, 'en', 'burgundy')
    await usage.flush()
    await settle()
    expect(world.sent).toHaveLength(1)
    usage.configure(false, 'en', 'burgundy')
    world.release(503)
    await settle()
    await usage.flush()
    expect(await stored()).toBeUndefined()
  })
})

describe('never in the way', () => {
  test('a storage failure stays inside', async () => {
    const usage = createUsage({
      now: () => noon,
      update: () => Promise.reject(new Error('QuotaExceededError')),
      send: () => Promise.resolve(204),
      online: () => true,
      facts: () => facts,
      later: () => () => {},
    })
    usage.configure(true, 'en', 'burgundy')
    usage.count('home.news')
    await expect(usage.flush()).resolves.toBeUndefined()
    await expect(usage.sendIfDue()).resolves.toBeUndefined()
    await expect(usage.pending()).resolves.toBeUndefined()
  })
})

describe('errors', () => {
  test('name the kind of screen, never its address', () => {
    expect(['/', '/fr', '/es-419', '/zh-hans/', '/new', '/game/g123abc', '/game/g1?replay=1', '/history/g1', '/scripts', '/settings', '/town', '/_sitemap', '/xx']
      .map(usageArea)).toEqual(['home', 'home', 'home', 'home', 'new', 'game', 'game', 'history', 'scripts', 'settings', 'town', 'other', 'other'])
  })

  test('place an error by its file, line and column only', () => {
    expect(errorPlace('TypeError: x\n    at f (https://botcgrimoire.com/_expo/static/js/web/entry-3f9c.js:1:2345)')).toBe('entry-3f9c.js:1:2345')
    expect(errorPlace('f@https://botcgrimoire.com/_expo/static/js/web/entry-3f9c.js:1:99\ng@https://x/y.js:2:3')).toBe('entry-3f9c.js:1:99')
    expect(errorPlace('at http://localhost:8081/index.bundle?platform=web&dev=true:12:5')).toBeUndefined()
    expect(errorPlace('at http://localhost:8081/node_modules/expo-router/entry.js?platform=web:12:5')).toBe('entry.js:12:5')
    expect(errorPlace('no frame here')).toBeUndefined()
    expect(errorPlace('Error: see https://a.b/c.js:1:2\n    at f (https://botcgrimoire.com/entry-9.js:3:4)')).toBe('entry-9.js:3:4')
    expect(errorPlace(undefined)).toBeUndefined()
  })

  test('keep the class and a scrubbed message', () => {
    const error = new SyntaxError('Unexpected token \'A\', "Alice is the Imp" is not valid JSON')
    error.stack = 'SyntaxError: ...\n    at parse (https://botcgrimoire.com/_expo/static/js/web/entry-3f9c.js:1:2345)'
    expect(errorReport('rejection', error)).toEqual({ kind: 'rejection', name: 'SyntaxError', message: 'Unexpected token \'...\', "..." is not valid JSON', at: 'entry-3f9c.js:1:2345' })
  })

  test('keep only the type of a thrown value that is not an error', () => {
    expect(errorReport('rejection', 'Alice is the Imp')).toEqual({ kind: 'rejection', name: 'Error', message: 'a thrown string' })
    expect(errorReport('rejection', { seat: 'Alice' })).toEqual({ kind: 'rejection', name: 'Error', message: 'a thrown object' })
  })

  test('leave out what is not the app\'s', () => {
    expect(errorReport('error', null, 'ResizeObserver loop completed with undelivered notifications.')).toBeUndefined()
    expect(errorReport('error', null, 'Script error.')).toBeUndefined()
    expect(errorReport('error', new Error('ResizeObserver loop limit exceeded'))).toBeUndefined()
    expect(errorReport('error', null, 'Uncaught Error: boom', 'https://botcgrimoire.com/_expo/static/js/web/entry-1.js', 4, 7))
      .toEqual({ kind: 'error', name: 'Error', message: 'Error: boom', at: 'entry-1.js:4:7' })
  })

  test('the same error adds up', async () => {
    const { usage, world } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    usage.build('abc1234')
    const report = errorReport('error', new TypeError('x is not a function'))!
    usage.error(report, 'game')
    usage.error(report, 'game')
    usage.error(report, 'home')
    const errors = (await usage.pending())?.days[0]?.errors
    expect(errors?.map((e) => [e.area, e.n, e.build])).toEqual([['game', 2, 'abc1234'], ['home', 1, 'abc1234']])
  })
})
