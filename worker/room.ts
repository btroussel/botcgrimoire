// One shared town: the relay between the Storyteller's device and the screens that follow it
// (docs/model.md, The shared town). It keeps the last script, view and own tokens it was sent,
// so a screen that joins late is caught up at once, and hands each own token only to the screen
// that claimed its seat. It never reads a view or a token: it passes on the text it was given.
//
// Pure apart from the storage and sockets it is handed, so the tests drive it without the
// platform. worker/index.ts binds it to a Durable Object.
import type { HostMessage, RelayMessage, ViewerMessage } from '../src/store/townProtocol'
import { townLimits } from '../src/store/townProtocol'

export type Attachment =
  | { readonly role: 'pending' }
  | { readonly role: 'host' }
  | { readonly role: 'viewer'; readonly seat?: string; readonly key?: string }

export interface RoomSocket {
  readonly attachment: Attachment
  readonly open: boolean
  attach(attachment: Attachment): void
  send(text: string): void
  close(code: number, reason: string): void
}

export interface RoomStorage {
  get<T>(key: string): Promise<T | undefined>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<unknown>
  deleteAll(): Promise<void>
  setAlarm(at: number): Promise<void>
}

export interface Room {
  readonly storage: RoomStorage
  sockets(): readonly RoomSocket[]
  now(): number
}

interface Kept { readonly text: string; readonly at: number }
type Claims = Readonly<Record<string, string>>

// A town nobody pushes to for this long is forgotten: a game runs an evening, not two.
export const idleLifetime = 12 * 60 * 60 * 1000

const say = (socket: RoomSocket, message: RelayMessage) => socket.send(JSON.stringify(message))
// A view and a token are passed on as the text they came in, never parsed twice.
const relayed = (kind: 'town' | 'script', text: string, age?: number) =>
  kind === 'script' ? `{"t":"script","script":${text}}` : `{"t":"town","age":${age ?? 0},"view":${text}}`
const ownText = (seat: string, text: string, age: number) => `{"t":"own","seat":${JSON.stringify(seat)},"age":${age},"token":${text}}`

const viewers = (room: Room) => room.sockets().filter(s => s.open && s.attachment.role === 'viewer')
const hosts = (room: Room) => room.sockets().filter(s => s.open && s.attachment.role === 'host')
const seatOf = (socket: RoomSocket) => socket.attachment.role === 'viewer' ? socket.attachment.seat : undefined

const isText = (value: unknown, most: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= most

const presence = async (room: Room) => {
  const claims = await room.storage.get<Claims>('claims') ?? {}
  const watching = viewers(room)
  const online = new Set(watching.map(seatOf).filter(seat => seat !== undefined))
  const message: RelayMessage = { t: 'presence', watching: watching.length,
    seats: Object.keys(claims).map(seat => ({ seat, online: online.has(seat) })) }
  for (const host of hosts(room)) say(host, message)
}

const catchUp = async (room: Room, socket: RoomSocket) => {
  const script = await room.storage.get<string>('script')
  if (script !== undefined) socket.send(relayed('script', script))
  const town = await room.storage.get<Kept>('town')
  if (town) socket.send(relayed('town', town.text, Math.max(0, room.now() - town.at)))
}

const sendOwn = async (room: Room, socket: RoomSocket, seat: string) => {
  const own = await room.storage.get<Kept>(`own:${seat}`)
  if (own) socket.send(ownText(seat, own.text, Math.max(0, room.now() - own.at)))
}

const fromHost = async (room: Room, socket: RoomSocket, message: HostMessage) => {
  // Every push keeps the town alive for another evening.
  await room.storage.setAlarm(room.now() + idleLifetime)
  switch (message.t) {
    case 'script': {
      const script = JSON.stringify(message.script ?? null)
      await room.storage.put('script', script)
      for (const viewer of viewers(room)) viewer.send(relayed('script', script))
      return
    }
    case 'town': {
      const view = JSON.stringify(message.view ?? null)
      await room.storage.put('town', { text: view, at: room.now() } satisfies Kept)
      for (const viewer of viewers(room)) viewer.send(relayed('town', view, 0))
      return
    }
    case 'own': {
      if (!isText(message.seat, townLimits.seat)) return
      const seat = message.seat
      if (message.token === null || message.token === undefined) await room.storage.delete(`own:${seat}`)
      else await room.storage.put(`own:${seat}`, { text: JSON.stringify(message.token), at: room.now() } satisfies Kept)
      const token = message.token === undefined ? 'null' : JSON.stringify(message.token)
      for (const viewer of viewers(room)) if (seatOf(viewer) === seat) viewer.send(ownText(seat, token, 0))
      return
    }
    case 'release': {
      if (!isText(message.seat, townLimits.seat)) return
      const { [message.seat]: _gone, ...rest } = await room.storage.get<Claims>('claims') ?? {}
      await room.storage.put('claims', rest)
      for (const viewer of viewers(room)) {
        if (seatOf(viewer) !== message.seat) continue
        viewer.attach({ role: 'viewer' })
        say(viewer, { t: 'seat', seat: null })
      }
      await presence(room)
      return
    }
    case 'close': {
      for (const viewer of room.sockets()) {
        if (viewer === socket) continue
        if (viewer.attachment.role === 'viewer') say(viewer, { t: 'closed' })
        viewer.close(1000, 'closed')
      }
      await room.storage.deleteAll()
      socket.close(1000, 'closed')
      return
    }
    case 'host':
      return
  }
}

const fromViewer = async (room: Room, socket: RoomSocket, message: ViewerMessage) => {
  const held = socket.attachment.role === 'viewer' ? socket.attachment : undefined
  switch (message.t) {
    case 'watch':
      return
    case 'claim': {
      if (!isText(message.seat, townLimits.seat) || !isText(message.key, townLimits.key)) return
      const claims = { ...await room.storage.get<Claims>('claims') ?? {} }
      const holder = claims[message.seat]
      if (holder !== undefined && holder !== message.key) { say(socket, { t: 'taken', seat: message.seat }); return }
      // One seat a device: taking another gives the last one back.
      for (const [seat, key] of Object.entries(claims)) if (key === message.key && seat !== message.seat) delete claims[seat]
      claims[message.seat] = message.key
      await room.storage.put('claims', claims)
      socket.attach({ role: 'viewer', seat: message.seat, key: message.key })
      say(socket, { t: 'seat', seat: message.seat })
      await sendOwn(room, socket, message.seat)
      await presence(room)
      return
    }
    case 'leave': {
      if (held?.seat === undefined) return
      const claims = { ...await room.storage.get<Claims>('claims') ?? {} }
      if (claims[held.seat] === held.key) delete claims[held.seat]
      await room.storage.put('claims', claims)
      socket.attach({ role: 'viewer' })
      say(socket, { t: 'seat', seat: null })
      await presence(room)
      return
    }
  }
}

const parse = (text: string): { readonly t: string } & Record<string, unknown> | undefined => {
  if (text.length > townLimits.message) return undefined
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && typeof (value as { t?: unknown }).t === 'string'
      ? value as { readonly t: string } & Record<string, unknown> : undefined
  } catch {
    return undefined
  }
}

// A message from one socket. The first one says who it is: the Storyteller's device with its
// secret, or a screen that watches.
export const receive = async (room: Room, socket: RoomSocket, text: string): Promise<void> => {
  const message = parse(text)
  if (!message) return
  const role = socket.attachment.role
  if (role === 'pending') {
    if (message.t === 'host') {
      if (!isText(message.secret, townLimits.key)) return
      const secret = await room.storage.get<string>('secret')
      if (secret !== undefined && secret !== message.secret) { say(socket, { t: 'refused' }); socket.close(4003, 'refused'); return }
      if (secret === undefined) await room.storage.put('secret', message.secret)
      await room.storage.setAlarm(room.now() + idleLifetime)
      socket.attach({ role: 'host' })
      await presence(room)
      return
    }
    if (message.t === 'watch') {
      if (await room.storage.get<string>('secret') === undefined) { say(socket, { t: 'unknown' }); socket.close(4004, 'unknown'); return }
      socket.attach({ role: 'viewer' })
      await catchUp(room, socket)
      await presence(room)
    }
    return
  }
  if (role === 'host') await fromHost(room, socket, message as unknown as HostMessage)
  else await fromViewer(room, socket, message as unknown as ViewerMessage)
}

// A socket went away. Its seat stays claimed, so the same device gets it back on reconnecting.
export const departed = async (room: Room): Promise<void> => {
  await presence(room)
}

// Nobody pushed for an evening: forget the town, unless its Storyteller is still connected.
export const expire = async (room: Room): Promise<void> => {
  if (hosts(room).length > 0) { await room.storage.setAlarm(room.now() + idleLifetime); return }
  for (const socket of room.sockets()) {
    if (socket.attachment.role === 'viewer') say(socket, { t: 'closed' })
    socket.close(1000, 'closed')
  }
  await room.storage.deleteAll()
}
