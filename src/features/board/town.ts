// The town as the table may see it, as plain data: what the spectator window draws, and what the
// Storyteller's device sends when the town is shared with other screens (docs/model.md, The
// shared town). Every seat in it comes from `spectator.ts`, so building the view here is the one
// place a fact is let out, and a screen that only receives it has nothing hidden to read.
// Pure, no React.
import type { Alignment, BoardColour, CharacterId, Script, ScriptId } from '../../content'
import { asCharacterId, editions, emptySeat, isCustom, parseScript, scriptFile } from '../../content'
import type { Event, EventId, Grimoire, Payload, Place, SeatId } from '../../engine'
import { apply, asEventId, asSeatId } from '../../engine'
import { bluffsOf } from '../../store/bluffs'
import type { DayTimer } from '../../store/dayTimer'
import { remainingDayTime } from '../../store/dayTimer'
import type { TownGrimoire, TownSeen } from '../../store/town'
import type { SeatView } from './board'
import { evilLearnsTeam } from './nightReference'
import type { PublicVote } from './spectator'
import { openVote, spectatorSeats } from './spectator'

// A running clock as its reading at the moment the view was made: a screen elsewhere has its own
// clock, so it starts counting from what it was told rather than from a time on another device.
export interface Reading {
  readonly ms: number
  readonly running: boolean
}

export interface TownView {
  // The Storyteller's game, which Play again changes while the town and its code stay: a player's
  // screen then starts its own grimoire again.
  readonly game?: string
  readonly name: string // the script's
  readonly colour: BoardColour
  readonly seats: readonly SeatView[]
  readonly vote?: PublicVote
  // What the plaque reads: the phase, or after the ending the phase the game ended in.
  readonly status: 'setup' | 'night' | 'day' | 'over'
  readonly night: number
  readonly winner?: Alignment
  readonly played: Reading // how long the game has run
  readonly timer?: Reading // the day's discussion timer, once the Storyteller has started or set it
  // The Demon's bluffs, where the Storyteller's board keeps them: empty wells while the game is
  // on, which only say a game this size has some, and their characters once the Storyteller turns
  // them up after the ending. A game too small for bluffs shows none.
  readonly bluffs?: readonly CharacterId[]
}

export interface TownInput {
  readonly game?: string
  readonly board: Grimoire
  readonly log: readonly Event[]
  readonly seats: readonly SeatView[] // the Storyteller's board, as `boardView` draws it
  readonly revealed: readonly SeatId[]
  readonly bluffsRevealed: boolean
  readonly ballot: EventId | undefined
  readonly name: string
  readonly colour: BoardColour
  readonly played: Reading
  readonly timer: DayTimer | undefined
  readonly now: number
}

export const townView = ({ game, board, log, seats, revealed, bluffsRevealed, ballot, name, colour, played, timer, now }: TownInput): TownView => {
  const winner = board.clock.phase === 'over' ? board.result?.winner : undefined
  // As on the Storyteller's plaque: the result is on the board, so the plaque keeps the phase the game ended in.
  const ended = winner ? log.findLast(event => event.kind === 'phase' && event.to !== 'over') : undefined
  const status = winner ? ended?.kind === 'phase' && ended.to !== 'over' ? ended.to : 'setup' : board.clock.phase
  const vote = openVote(board, ballot)
  const day = board.clock.phase === 'day' && timer
  const bluffs = board.clock.phase === 'over' && bluffsRevealed ? bluffsOf(board, log) : []
  return {
    ...(game !== undefined ? { game } : {}),
    name,
    colour,
    seats: spectatorSeats(board, log, seats, revealed),
    ...(vote ? { vote } : {}),
    status,
    night: board.clock.night,
    ...(winner ? { winner } : {}),
    played,
    ...(day ? { timer: { ms: remainingDayTime(timer, now), running: timer.deadline !== undefined } } : {}),
    ...(evilLearnsTeam(board) || bluffs.length > 0 ? { bluffs } : {}),
  }
}

// A player's screen: their own token turned up where they sit.
export const withOwnToken = (seats: readonly SeatView[], own: SeatView | undefined): readonly SeatView[] =>
  own ? seats.map(seat => (seat.id === own.id ? own : seat)) : seats

// A player's own grimoire follows the town (docs/app.md, The shared town): what the town shows
// now, against what it showed before, becomes the Storyteller's edits on that grimoire. A seat
// joins, leaves or moves, is renamed, laid out, dies or comes back, spends its ghost vote, has
// its token turned up for the table, or holds the player's own token; the clock moves. What the
// town did not change is left as the player made it.
export const seenOf = (view: TownView, own: SeatView | undefined): TownSeen => ({
  seats: view.seats.map(seat => ({ id: seat.id, name: seat.name, dead: seat.dead, ghostVote: seat.ghostVote,
    ...(seat.place ? { place: { x: seat.place.x, y: seat.place.y } } : {}),
    ...(seat.character && !seat.faceDown ? { character: seat.character, alignment: seat.alignment } : {}) })),
  ...(own?.character ? { own: { id: own.id, character: own.character, alignment: own.alignment } } : {}),
  night: view.night,
  status: view.status,
})

export const followTown = (board: Grimoire, before: TownSeen | undefined, after: TownSeen): readonly Payload[] => {
  const payloads: Payload[] = []
  let g = board
  const push = (payload: Payload) => {
    payloads.push(payload)
    g = apply(g, { id: asEventId(-1), audience: 'storyteller', manual: true, ...payload } as Event)
  }
  const present = new Set(after.seats.map(seat => seat.id))
  for (const seat of board.seats) if (!present.has(seat.id)) push({ kind: 'removeSeat', seat: seat.id })
  after.seats.forEach((seat, at) => {
    if (!g.seats.some(each => each.id === seat.id)) push({ kind: 'addSeat', seat: asSeatId(seat.id), name: seat.name, at, character: emptySeat, alignment: 'good' })
  })
  after.seats.forEach((seat, at) => { if (g.seats[at]?.id !== seat.id) push({ kind: 'moveSeat', seat: asSeatId(seat.id), to: at }) })
  for (const seat of after.seats) {
    const id = asSeatId(seat.id)
    const was = before?.seats.find(each => each.id === seat.id)
    const mine = g.seats.find(each => each.id === seat.id)
    if (!mine) continue
    if (seat.name !== (was?.name ?? mine.name)) push({ kind: 'renameSeat', seat: id, name: seat.name })
    if (!samePlace(seat.place, was ? was.place : mine.place)) push({ kind: 'placeSeat', seat: id, ...(seat.place ? { at: seat.place } : {}) })
    if (seat.dead !== (was?.dead ?? false) && seat.dead === mine.alive) push(seat.dead ? { kind: 'kill', seat: id, cause: 'storyteller' } : { kind: 'revive', seat: id })
    if (seat.ghostVote !== (was?.ghostVote ?? true) && seat.ghostVote !== mine.ghostVote) push({ kind: 'setGhostVote', seat: id, available: seat.ghostVote })
    if (seat.character && (seat.character !== was?.character || seat.alignment !== was.alignment)) {
      push({ kind: 'setCharacter', seat: id, to: asCharacterId(seat.character), ...(seat.alignment ? { alignment: seat.alignment } : {}) })
    }
  }
  const own = after.own
  if (own && (own.id !== before?.own?.id || own.character !== before.own.character || own.alignment !== before.own.alignment)) {
    push({ kind: 'setCharacter', seat: asSeatId(own.id), to: asCharacterId(own.character), alignment: own.alignment })
  }
  if (after.status !== (before?.status ?? 'setup') || after.night !== (before?.night ?? 0)) {
    // A day keeps the night before it, so a screen that missed that night is given it first.
    if (after.status !== 'night' && after.night !== g.clock.night) push({ kind: 'phase', to: 'night', night: after.night })
    push({ kind: 'phase', to: after.status, night: after.night })
  }
  return payloads
}

const samePlace = (a: Place | undefined, b: Place | undefined) => a?.x === b?.x && a?.y === b?.y

// The player's grimoire as the next view finds it: a new game in the same town, after Play again,
// starts it clean, so last game's notes and guesses do not stay on the seats. A grimoire kept
// before views named their game takes the first game it sees.
export const forGame = (grimoire: TownGrimoire, game: string | undefined): TownGrimoire =>
  game === undefined || grimoire.game === game ? grimoire
    : grimoire.game === undefined ? { ...grimoire, game }
      : { log: [], game }

// Events as the Storyteller's device records them, numbered on from the log they join.
export const recorded = (log: readonly Event[], payloads: readonly Payload[], recordedAt?: number): readonly Event[] => {
  const batch = payloads.length > 1 ? { batch: asEventId(log.length) } : {}
  return [...log, ...payloads.map((payload, i) =>
    ({ id: asEventId(log.length + i), audience: 'storyteller', ...(recordedAt !== undefined ? { recordedAt } : {}), ...batch, ...payload, manual: true }) as Event)]
}

// The script goes out as the file a custom script shares as, and comes back through the same
// check a file opened from a link gets, so a screen never draws a script it could not read.
export const sharedScript = (script: Script): unknown => (isCustom(script) ? scriptFile(script) : script)
export const receivedScript = (value: unknown): Script | undefined => {
  if (typeof value === 'string') return editions.some(edition => edition.id === value) ? value as ScriptId : undefined
  const parsed = parseScript(value)
  return 'errors' in parsed ? undefined : parsed
}

// Only the Storyteller's device can push to a town, but a view is still read off the network, so
// a screen checks its shape before drawing it.
export const receivedView = (value: unknown): TownView | undefined => {
  if (typeof value !== 'object' || value === null) return undefined
  const view = value as Partial<TownView>
  const reading = (r: unknown) => typeof r === 'object' && r !== null && typeof (r as Reading).ms === 'number'
  return typeof view.name === 'string' && (view.game === undefined || typeof view.game === 'string') && Array.isArray(view.seats) && typeof view.night === 'number'
    && ['setup', 'night', 'day', 'over'].includes(view.status ?? '') && reading(view.played)
    && view.seats.every(seat => typeof seat === 'object' && seat !== null && typeof seat.id === 'string' && Array.isArray(seat.chips))
    && (view.bluffs === undefined || (Array.isArray(view.bluffs) && view.bluffs.every(id => typeof id === 'string')))
    ? view as TownView : undefined
}
