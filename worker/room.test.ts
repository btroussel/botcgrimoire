import type { Attachment, Room, RoomSocket } from './room'
import { receive } from './room'

// A room with storage in a map, a clock the test moves, and sockets that record what they hear.
const makeRoom = () => {
  const store = new Map<string, unknown>()
  let alarm: number | undefined
  let clock = 1_000
  const sockets: TestSocket[] = []
  const room: Room = {
    storage: {
      get: async <T>(key: string) => store.get(key) as T | undefined,
      put: async (key, value) => { store.set(key, structuredClone(value)) },
      delete: async key => store.delete(key),
      deleteAll: async () => { store.clear() },
      setAlarm: async at => { alarm = at },
    },
    sockets: () => sockets,
    now: () => clock,
  }
  const connect = () => {
    const socket = new TestSocket()
    sockets.push(socket)
    return socket
  }
  return { room, store, connect, tick: (ms: number) => { clock += ms }, alarm: () => alarm }
}

class TestSocket implements RoomSocket {
  attachment: Attachment = { role: 'pending' }
  open = true
  heard: Record<string, unknown>[] = []
  closedWith?: number
  attach(attachment: Attachment) { this.attachment = attachment }
  send(text: string) { this.heard.push(JSON.parse(text) as Record<string, unknown>) }
  close(code: number) { this.open = false; this.closedWith = code }
  last(t: string) { return this.heard.findLast(message => message.t === t) }
}

const send = (room: Room, socket: RoomSocket, message: object) => receive(room, socket, JSON.stringify(message))

const hosted = async () => {
  const town = makeRoom()
  const host = town.connect()
  await send(town.room, host, { t: 'host', secret: 'secret-one' })
  return { ...town, host }
}

describe('shared town relay', () => {

  it('passes a new view on to every screen at once', async () => {
    const { room, connect, host } = await hosted()
    await send(room, host, { t: 'town', view: { n: 1 } })
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    await send(room, host, { t: 'town', view: { n: 2 } })
    expect(screen.last('town')).toEqual({ t: 'town', age: 0, view: { n: 2 } })
  })

  it('hands an own token only to the screen holding that seat', async () => {
    const { room, connect, host } = await hosted()
    await send(room, host, { t: 'own', seat: 's1', token: { character: 'chef' } })
    const ana = connect()
    const ben = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ben, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    expect(ana.last('seat')).toEqual({ t: 'seat', seat: 's1' })
    expect(ana.last('own')).toMatchObject({ seat: 's1', token: { character: 'chef' } })
    await send(room, host, { t: 'own', seat: 's1', token: { character: 'imp' } })
    expect(ana.last('own')).toMatchObject({ token: { character: 'imp' } })
    await send(room, ben, { t: 'claim', seat: 's1', key: 'ben-key' })
    expect(ben.last('taken')).toEqual({ t: 'taken', seat: 's1' })
    expect(ben.last('own')).toBeUndefined()
  })

  it('tells a screen that comes back that its seat has no token any more', async () => {
    const { room, connect, host } = await hosted()
    await send(room, host, { t: 'own', seat: 's1', token: { character: 'imp' } })
    await send(room, host, { t: 'own', seat: 's1', token: null })
    const ana = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    expect(ana.last('own')).toEqual({ t: 'own', seat: 's1', age: 0, token: null })
  })

  it('ignores a screen that tries to push', async () => {
    const { room, connect, host, store } = await hosted()
    await send(room, host, { t: 'town', view: { real: true } })
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    await send(room, screen, { t: 'town', view: { real: false } })
    await send(room, screen, { t: 'own', seat: 's1', token: {} })
    expect(store.get('town')).toMatchObject({ text: '{"real":true}' })
    expect(store.has('own:s1')).toBe(false)
  })
})
