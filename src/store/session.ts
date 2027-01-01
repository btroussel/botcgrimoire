// The cursor over the log (docs/store.md): append, undo, redo, look back, and the derived
// board. Every operation returns a new Session; writing it is the React binding's job.
import type { Locale, Script } from '../content'
import { seatName } from '../content'
import type { Event, Grimoire, Payload, SeatId } from '../engine'
import { apply, asEventId, emptyGrimoire, isBoardEdit } from '../engine'
import { changeDayTimer, dayTimerAfterEvents, defaultDayTimer } from './dayTimer'
import type { DayTimer, DayTimerAction } from './dayTimer'
import type { Draw } from './draw'
import type { SavedGame } from './saved'
import { bluffsOf, sameBluffs } from './bluffs'

export interface Session {
  readonly game: SavedGame
  readonly redo: readonly Event[] // reversed removed events, next to restore last; emptied by append
  readonly lookingAt?: number // when set, the board shows reduce(log.slice(0, lookingAt))
  // For each deal or change of characters, the bag before it, the one after it, and the log length
  // it was made at. Like redo, it is not saved.
  readonly dealt?: readonly { readonly at: number; readonly draw?: Draw; readonly left?: Draw }[]
}

export const openSession = (game: SavedGame): Session => ({ game, redo: [] })

const isLookingBack = (s: Session): boolean => s.lookingAt !== undefined

const withLog = (s: Session, log: readonly Event[], now: number): SavedGame => {
  const { dayTimer, revealed, bluffsRevealed, ...game } = s.game
  const changed = log.length < s.game.log.length ? s.game.log.slice(log.length) : log.slice(s.game.log.length)
  const timer = log.length < s.game.log.length && !changed.some(e => e.kind === 'phase' || e.kind === 'endGame')
    ? dayTimer : dayTimerAfterEvents(dayTimer, changed, now)
  // The reveal belongs to one ending: undoing it, or ending again, starts with every token face down.
  const ended = changed.some(e => e.kind === 'endGame')
  return { ...game, log, updatedAt: now, ...(timer ? { dayTimer: timer } : {}),
    ...(revealed && !ended ? { revealed } : {}), ...(bluffsRevealed && !ended ? { bluffsRevealed } : {}) }
}

// After the ending the Storyteller turns tokens face up for the spectators, one by one or the
// rest at once, and the Demon's bluffs with them. It is display, like an open reference, so it
// records no event and undo leaves it alone. `all` turns up every seat and the bluffs.
export const reveal = (s: Session, seats: readonly SeatId[] | 'all' | 'bluffs'): Session => {
  if (isLookingBack(s)) return s
  const board = boardOf(s)
  if (board.clock.phase !== 'over') return s
  const bluffs = (seats === 'all' || seats === 'bluffs') && !s.game.bluffsRevealed && bluffsOf(board, s.game.log).length > 0
  const shown = s.game.revealed ?? []
  const turned = seats === 'bluffs' ? [] : (seats === 'all' ? board.seats.map(seat => seat.id) : [...new Set(seats)])
    .filter(seat => !shown.includes(seat) && board.seats.some(each => each.id === seat))
  if (turned.length === 0 && !bluffs) return s
  return { ...s, game: { ...s.game, ...(turned.length > 0 ? { revealed: [...shown, ...turned] } : {}), ...(bluffs ? { bluffsRevealed: true } : {}) } }
}

// The day's timer as the screen shows it: the saved one, or the untouched default.
export const dayTimerOf = (s: Session): DayTimer =>
  s.game.dayTimer ?? defaultDayTimer(boardOf(s).seats.filter(seat => seat.alive).length)

// Pausing or resetting a timer nobody has touched changes nothing, so it stays unsaved.
export const updateDayTimer = (s: Session, action: DayTimerAction, now: number): Session => {
  if (isLookingBack(s) || boardOf(s).clock.phase !== 'day') return s
  if (!s.game.dayTimer && (action === 'pause' || action === 'reset')) return s
  return { ...s, game: { ...s.game, dayTimer: changeDayTimer(dayTimerOf(s), action, now) } }
}

// The bag is set aside until the deal, so filling it or taking a token records no event.
export const setDraw = (s: Session, draw: Draw | undefined): Session => {
  if (isLookingBack(s)) return s
  const { draw: _old, ...game } = s.game
  return { ...s, game: { ...game, ...(draw ? { draw } : {}) } }
}

// One gesture is one undo step, including a deal or a vote with its ghost-vote marker.
export const appendAll = (s: Session, payloads: readonly Payload[], now: number): Session => {
  if (isLookingBack(s)) throw new Error('return to the present before appending')
  if (!payloads.every(isBoardEdit)) return s
  const from = s.game.log.length
  const recordedAt = Math.max(now, s.game.log.at(-1)?.recordedAt ?? 0)
  const events: Event[] = []
  const record = (p: Payload) => events.push({ id: asEventId(from + events.length), audience: 'storyteller', recordedAt, ...p, manual: true } as Event)
  for (const payload of payloads) {
    if (payload.kind === 'setBluffs') {
      const log = [...s.game.log, ...events]
      if (sameBluffs(payload.characters, bluffsOf(events.reduce(apply, boardOf(s)), log))) continue
    }
    record(payload)
  }
  if (events.length === 0) return s
  // A table opened with one seat is a batch too, which tells it from a seat added right after.
  if (events.length > 1 || (from === 0 && events[0]!.kind === 'addSeat')) {
    for (let i = 0; i < events.length; i++) events[i] = { ...events[i]!, batch: asEventId(from) }
  }
  // An action recorded where the deal was undone replaces it, so its bag is no longer owed.
  return { game: withLog(s, [...s.game.log, ...events], now), redo: [], dealt: s.dealt?.filter(each => each.at < from) ?? [] }
}

export const append = (s: Session, payload: Payload, now: number): Session =>
  appendAll(s, [payload], now)

// The deal's edits and the bag they empty are one action, so undoing the deal puts the bag back.
// Picking the characters again is the same, with a new bag `left` in place of an empty one.
export const deal = (s: Session, payloads: readonly Payload[], now: number, left?: Draw): Session => {
  const next = appendAll(s, payloads, now)
  const { draw, ...game } = next.game
  if (!draw && !left) return next
  const step = { at: s.game.log.length, ...(draw ? { draw } : {}), ...(left ? { left } : {}) }
  return { ...next, game: { ...game, ...(left ? { draw: left } : {}) },
    ...(next === s ? {} : { dealt: [...(next.dealt ?? []), step] }) }
}

// The redo stack stores a removed batch backwards. Contiguous equal ids identify its
// boundary in either direction, without grouping older events that have no batch id.
const lastGroupStart = (events: readonly Event[]): number => {
  let at = events.length - 1
  const batch = events[at]?.batch
  if (batch !== undefined) while (at > 0 && events[at - 1]?.batch === batch) at--
  return Math.max(0, at)
}

// Creating the table is a baseline, not a gameplay action. Older unbatched saves
// retain their opening run of seats; newer saves retain the whole initial deal batch.
export const canUndo = (s: Session): boolean => {
  const log = s.game.log
  if (isLookingBack(s) || log.length === 0) return false
  let floor = 0
  if (log[0]?.kind === 'addSeat') {
    const batch = log[0].batch
    while (floor < log.length && (batch === undefined ? log[floor]?.kind === 'addSeat' && log[floor]?.batch === undefined : log[floor]?.batch === batch)) floor++
  }
  return lastGroupStart(log) >= floor
}

// Refused while looking back or at the initial table.
export const undo = (s: Session, now: number): Session => {
  if (!canUndo(s)) return s
  const from = lastGroupStart(s.game.log)
  const removed = s.game.log.slice(from)
  const { draw, ...game } = withLog(s, s.game.log.slice(0, from), now)
  const step = s.dealt?.find(each => each.at === from)
  const bag = step ? step.draw : draw
  return { ...s, game: { ...game, ...(bag ? { draw: bag } : {}) }, redo: [...s.redo, ...removed.reverse()] }
}

export const redo = (s: Session, now: number): Session => {
  if (isLookingBack(s) || s.redo.length === 0) return s
  const from = lastGroupStart(s.redo)
  const restored = s.redo.slice(from).reverse()
  const { draw, ...game } = withLog(s, [...s.game.log, ...restored], now)
  // Redoing the deal leaves the bag as it did.
  const step = s.dealt?.find(each => each.at === s.game.log.length)
  const bag = step ? step.left : draw
  return { ...s, game: { ...game, ...(bag ? { draw: bag } : {}) }, redo: s.redo.slice(0, from) }
}

export const lookAt = (s: Session, n: number): Session => ({
  ...s,
  lookingAt: Math.max(0, Math.min(n, s.game.log.length)),
})

export const returnToPresent = (s: Session): Session => {
  const { lookingAt: _now, ...rest } = s
  return rest
}

// The board, derived from the log and the cursor, so no two screens can disagree. Reducing is a
// left fold, so a board already reduced over the same leading events is continued rather than
// recomputed: an append applies one event, and stepping a replay forward applies the step. A
// whole log keeps its board while the log lives; replay also keeps periodic checkpoints for the
// one log being inspected so scrubbing backwards stays bounded instead of replaying from event 0.
interface Reduced {
  readonly script: Script
  readonly log: readonly Event[]
  readonly upTo: number
  readonly board: Grimoire
}
const checkpointStep = 16
const whole = new WeakMap<readonly Event[], Reduced>()
let latest: Reduced | undefined // the last whole log reduced: the next append extends it
let looked: Reduced | undefined // the last cursor reduced
let replayCheckpoints: { readonly script: Script; readonly log: readonly Event[]; readonly points: Map<number, Grimoire> } | undefined

// Events are immutable, so a log holding the same objects in the same places has the same prefix.
const continues = (from: Reduced | undefined, script: Script, log: readonly Event[], upTo: number): from is Reduced => {
  if (!from || from.script !== script || from.upTo > upTo) return false
  if (from.log === log) return true
  for (let i = 0; i < from.upTo; i++) if (from.log[i] !== log[i]) return false
  return true
}

export const boardOf = (s: Session): Grimoire => {
  const { script, log } = s.game
  const upTo = s.lookingAt ?? log.length
  const atEnd = upTo === log.length
  const known = atEnd ? whole.get(log) : looked?.log === log && looked.upTo === upTo ? looked : undefined
  if (known) return known.board
  let fromUpTo = 0
  let board: Grimoire | undefined
  for (const candidate of [latest, looked]) {
    if (continues(candidate, script, log, upTo) && candidate.upTo > fromUpTo) {
      fromUpTo = candidate.upTo
      board = candidate.board
    }
  }
  if (!atEnd) {
    if (!replayCheckpoints || replayCheckpoints.script !== script || replayCheckpoints.log !== log) {
      replayCheckpoints = { script, log, points: new Map() }
    }
    const exact = replayCheckpoints.points.get(upTo)
    if (exact) {
      looked = { script, log, upTo, board: exact }
      return exact
    }
    for (let at = Math.floor(upTo / checkpointStep) * checkpointStep; at > fromUpTo; at -= checkpointStep) {
      const point = replayCheckpoints.points.get(at)
      if (point) {
        fromUpTo = at
        board = point
        break
      }
    }
  }
  let current = board ?? emptyGrimoire(script)
  for (let i = fromUpTo; i < upTo; i++) {
    current = apply(current, log[i]!)
    if (!atEnd && (i + 1) % checkpointStep === 0) replayCheckpoints!.points.set(i + 1, current)
  }
  const reduced = { script, log, upTo, board: current }
  if (atEnd) {
    whole.set(log, reduced)
    latest = reduced
  } else looked = reduced
  return current
}

// Drop module-level strong references when closing a game or leaving replay so old logs and
// reduced boards can be collected.
export const releaseSessionCache = (scope: 'all' | 'looked' = 'all'): void => {
  looked = undefined
  replayCheckpoints = undefined
  if (scope === 'all') latest = undefined
}

// The board as a screen shows it, with default seat names in the UI locale.
export const inLocale = (board: Grimoire, locale: Locale): Grimoire => {
  const seats = board.seats.map((seat) => {
    const name = seatName(locale, seat.name)
    return name === seat.name ? seat : { ...seat, name }
  })
  return seats.every((seat, i) => seat === board.seats[i]) ? board : { ...board, seats }
}
