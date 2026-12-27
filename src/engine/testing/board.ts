// The board builder every engine test uses. It produces events, not a board, and reduces them,
// so every scenario runs through the reducer. Seats are named, and every helper takes names so
// a test reads as the story of a night. Events are manual edits, as the app records them, unless
// the game is built as a legacy one to replay a log saved before manual edits.
import type { Alignment, Script, TokenRef } from '../../content'
import { asCharacterId, character, teamSide } from '../../content'
import type { Event, KillCause, Payload } from '../events'
import type { Grimoire } from '../grimoire'
import type { SeatId } from '../ids'
import { asEventId, asSeatId } from '../ids'
import { reduce } from '../reduce'

// What a step may read while it is resolved: the payloads before it, so it can point at an
// earlier event by its index, and a way to name a seat it adds itself.
export interface StepContext {
  readonly log: readonly Payload[]
  readonly newSeat: (name: string) => SeatId
}

// A step in a scenario, resolved against the seats by name when the board is built.
export type Step = (id: (name: string) => SeatId, ctx: StepContext) => Payload

export interface Board {
  readonly g: Grimoire
  readonly log: readonly Event[]
  readonly id: (name: string) => SeatId
}

const envelope = (payloads: readonly Payload[], legacy: boolean): Event[] =>
  payloads.map((p, i) => ({ id: asEventId(i), audience: 'storyteller', ...(legacy ? {} : { manual: true }), ...p }))

class Builder {
  private readonly payloads: Payload[] = []
  private readonly seats = new Map<string, SeatId>()

  constructor(private readonly script: Script, private readonly legacy: boolean) {}

  readonly id = (name: string): SeatId => {
    const id = this.seats.get(name)
    if (!id) throw new Error(`no seat named ${name}`)
    return id
  }

  private readonly newSeat = (name: string): SeatId => {
    const seat = asSeatId(`seat-${name.toLowerCase()}`)
    this.seats.set(name, seat)
    return seat
  }

  // A seat at the end of the ring. Alignment follows the character's team unless given.
  seat(name: string, id: string, opts: { alignment?: Alignment; shown?: string } = {}): this {
    const seat = this.newSeat(name)
    const c = character(asCharacterId(id))
    this.payloads.push({
      kind: 'addSeat',
      seat,
      name,
      at: this.seats.size - 1,
      character: c.id,
      alignment: opts.alignment ?? teamSide(c.team) ?? 'good',
    })
    if (opts.shown) this.payloads.push({ kind: 'setShown', seat, to: asCharacterId(opts.shown) })
    return this
  }

  add(...steps: readonly Step[]): this {
    for (const s of steps) this.payloads.push(s(this.id, { log: this.payloads, newSeat: this.newSeat }))
    return this
  }

  night(n: number, steps: readonly Step[] = []): this {
    this.payloads.push({ kind: 'phase', to: 'night', night: n })
    return this.add(...steps)
  }

  day(steps: readonly Step[] = []): this {
    this.payloads.push({ kind: 'phase', to: 'day' })
    return this.add(...steps)
  }

  build(): Board {
    const log = envelope(this.payloads, this.legacy)
    return { g: reduce(this.script, log), log, id: this.id }
  }
}

export const game = (script: Script = 'tb', { legacy = false }: { legacy?: boolean } = {}) => new Builder(script, legacy)

export const kill = (who: string, cause: KillCause = 'demon'): Step => (id) => ({ kind: 'kill', seat: id(who), cause })

// A reminder token: `token('Bob', 'poisoner/Poisoned', 'Cat')` is Bob's Poisoner poisoning Cat.
// 'storyteller' as the placer means no source, as for a global token dealt from the bag.
export const token = (by: string, def: string, on: string, note?: string): Step => (id) => ({
  kind: 'placeToken',
  seat: id(on),
  token: tokenRef(def),
  ...(by !== 'storyteller' ? { source: id(by) } : {}),
  ...(note !== undefined ? { note } : {}),
})

export const setCharacter = (who: string, to: string, alignment?: Alignment): Step => (id) => ({
  kind: 'setCharacter',
  seat: id(who),
  to: asCharacterId(to),
  ...(alignment !== undefined ? { alignment } : {}),
})

export const nominate = (by: string, of: string): Step => (id) => ({ kind: 'nominate', by: id(by), of: id(of) })

const tokenRef = (def: string): TokenRef => {
  const slash = def.indexOf('/')
  if (slash === -1) throw new Error(`a token is written character/Name, got ${def}`)
  return [asCharacterId(def.slice(0, slash)), def.slice(slash + 1)]
}
