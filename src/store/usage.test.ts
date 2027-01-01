import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'

import { closeDb, updateUsage } from './db'
import type { UsageEnv } from './usage'
import { createUsage } from './usage'
import type { UsageKept } from './usageDays'
import type { UsageBundle } from './usageProtocol'

beforeEach(async () => {
  await closeDb()
  indexedDB = new IDBFactory()
})

const noon = new Date(2026, 11, 7, 12).getTime()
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

describe('coming back to the app', () => {

  test('counts with the switch on, then forgets and stops with it off', async () => {
    const { world, usage } = device()
    world.online = false
    usage.configure(true, 'en', 'burgundy')
    usage.resumed()
    await settle()
    expect((await stored())?.days.map((day) => day.counts)).toEqual([{ 'app.visit': 1, 'app.open': 1 }])
    usage.configure(false, 'en', 'burgundy')
    usage.resumed()
    await usage.flush()
    await settle()
    expect(await stored()).toBeUndefined()
    expect(world.sent).toEqual([])
  })
})
