import { sharedScriptLifetime } from '../src/store/scriptShareProtocol'
import type { Art, Library, ShelvedScript } from './library'
import { deposit, libraryLimits, read, remove } from './library'

// A shelf in maps and a clock the test moves.
const makeLibrary = () => {
  const scripts = new Map<string, ShelvedScript>()
  const art = new Map<string, Art>()
  const days = new Map<number, { count: number; bytes: number }>()
  let clock = Date.UTC(2026, 11, 6)
  let weight = 0
  const library: Library = {
    shelf: {
      script: code => scripts.get(code),
      addScript: (code, script) => { scripts.set(code, script) },
      addArt: each => { if (!art.has(each.hash)) art.set(each.hash, each) },
      art: hash => art.get(hash),
      extend: (code, expires) => { scripts.set(code, { ...scripts.get(code)!, expires }) },
      remove: code => {
        scripts.delete(code)
        const used = new Set([...scripts.values()].flatMap(script => script.art))
        for (const hash of [...art.keys()]) if (!used.has(hash)) art.delete(hash)
      },
      expired: now => [...scripts].filter(([, script]) => script.expires <= now).map(([code]) => code),
      deposited: day => days.get(day) ?? { count: 0, bytes: 0 },
      countDeposit: (day, bytes) => {
        const before = days.get(day) ?? { count: 0, bytes: 0 }
        days.set(day, { count: before.count + 1, bytes: before.bytes + bytes })
      },
      weight: () => weight,
    },
    now: () => clock,
  }
  return { library, scripts, art, tick: (ms: number) => { clock += ms }, weigh: (bytes: number) => { weight = bytes } }
}

const day = 24 * 60 * 60 * 1000
const data = (kind: string, bytes: readonly number[]) => `data:image/${kind};base64,${btoa(bytes.map(byte => String.fromCharCode(byte)).join(''))}`
const png = (...rest: number[]) => data('png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...rest])

const file = (extra: readonly unknown[] = [], meta: object = {}) => JSON.stringify([
  { id: '_meta', name: 'Night of the Moth', author: 'Ada', ...meta },
  'washerwoman',
  { id: 'moth', name: 'Moth', team: 'townsfolk', ability: 'Each night, choose a player.', image: [png(1), png(2)] },
  ...extra,
])

const shelved = async (text = file()) => {
  const made = makeLibrary()
  const answer = await deposit(made.library, text)
  if (answer.status !== 201) throw new Error(`deposit answered ${answer.status}`)
  return { ...made, ...answer.receipt }
}

describe('short script links', () => {
  it('gives a deposited file back as it came, under a code', async () => {
    const { library, code, key, expires } = await shelved()
    expect(code).toMatch(/^[A-Z2-9]{8}$/)
    expect(key).toHaveLength(32)
    expect(expires).toBe(library.now() + sharedScriptLifetime)
    const answer = read(library, code)
    expect(answer.status).toBe(200)
    expect(JSON.parse((answer as { body: string }).body)).toEqual(JSON.parse(file()))
  })

  it('deletes for the key the deposit gave, and no other', async () => {
    const { library, scripts, code, key } = await shelved()
    expect((await remove(library, code, 'x'.repeat(32))).status).toBe(403)
    expect((await remove(library, 'ABCDEFGH', key)).status).toBe(404)
    expect((await remove(library, 'not a code', key)).status).toBe(404)
    expect(scripts.size).toBe(1)
    expect((await remove(library, code, key)).status).toBe(204)
    expect(scripts.size).toBe(0)
    expect(read(library, code).status).toBe(404)
  })

  it('stops taking deposits past a day\'s share or a full shelf, and takes them again the next day', async () => {
    const { library, tick, weigh } = makeLibrary()
    library.shelf.countDeposit(Math.floor(library.now() / day), libraryLimits.dailyBytes)
    expect((await deposit(library, file())).status).toBe(503)
    tick(day)
    expect((await deposit(library, file())).status).toBe(201)
    for (let i = 1; i < libraryLimits.dailyDeposits; i++) library.shelf.countDeposit(Math.floor(library.now() / day), 1)
    expect((await deposit(library, file())).status).toBe(503)
    tick(day)
    weigh(libraryLimits.weight + 1)
    expect((await deposit(library, file())).status).toBe(503)
  })
})
