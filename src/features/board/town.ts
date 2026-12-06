// The town as the table may see it, as plain data: what the spectator window draws, and what the
// Storyteller's device sends when the town is shared with other screens (docs/model.md, The
// shared town). Every seat in it comes from `spectator.ts`, so building the view here is the one
// place a fact is let out, and a screen that only receives it has nothing hidden to read.
// Pure, no React.
import type { Alignment, BoardColour, CharacterId, Script, ScriptId } from '../../content'
import { asCharacterId, character, editions, isCustom, parseScript, scriptFile } from '../../content'
import type { Event, EventId, Grimoire, SeatId } from '../../engine'
import { bluffsOf } from '../../store/bluffs'
import type { DayTimer } from '../../store/dayTimer'
import { remainingDayTime } from '../../store/dayTimer'
import type { SeatNotes } from '../../store/town'
import type { ChipView, SeatView } from './board'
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

export const townView = ({ board, log, seats, revealed, bluffsRevealed, ballot, name, colour, played, timer, now }: TownInput): TownView => {
  const winner = board.clock.phase === 'over' ? board.result?.winner : undefined
  // As on the Storyteller's plaque: the result is on the board, so the plaque keeps the phase the game ended in.
  const ended = winner ? log.findLast(event => event.kind === 'phase' && event.to !== 'over') : undefined
  const status = winner ? ended?.kind === 'phase' && ended.to !== 'over' ? ended.to : 'setup' : board.clock.phase
  const vote = openVote(board, ballot)
  const day = board.clock.phase === 'day' && timer
  const bluffs = board.clock.phase === 'over' && bluffsRevealed ? bluffsOf(board, log) : []
  return {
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

// What a player keeps on their own screen about a seat, drawn over the town they follow as the
// Storyteller's grimoire draws it: the character they think a face-down token is, on the side its
// team takes or the one they gave it, and the reminders they put by any seat, which they can take
// back. Their own seat and any token the Storyteller has turned up keep what they were told, so
// the moment a token is turned up for everyone it replaces the guess.
export const withNotes = (seats: readonly SeatView[], notes: SeatNotes, mine: SeatId | undefined,
  words: { readonly name: (id: CharacterId) => string; readonly reminder: (name: string) => string }): readonly SeatView[] => seats.map(seat => {
  const note = notes[seat.id]
  if (!note) return seat
  const guess = note.character && seat.id !== mine && seat.faceDown ? asCharacterId(note.character) : undefined
  const team = guess ? character(guess).team : undefined
  const reminders = (note.reminders ?? []).flatMap((key, i): ChipView[] => {
    const at = key.indexOf('/')
    return at > 0 ? [{ key: `note/${i}/${key}`, label: words.reminder(key.slice(at + 1)), character: key.slice(0, at), own: true }] : []
  })
  return {
    ...seat,
    ...(guess ? { character: guess, characterName: words.name(guess), faceDown: false,
      alignment: note.alignment ?? (team === 'minion' || team === 'demon' ? 'evil' : 'good') } : {}),
    ...(reminders.length > 0 ? { chips: [...seat.chips, ...reminders] } : {}),
  }
})

// Which of a seat's reminders a chip from `withNotes` is, by its place in the list.
export const noteIndex = (chip: string): number | undefined => {
  const match = /^note\/(\d+)\//.exec(chip)
  return match ? Number(match[1]) : undefined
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
  return typeof view.name === 'string' && Array.isArray(view.seats) && typeof view.night === 'number'
    && ['setup', 'night', 'day', 'over'].includes(view.status ?? '') && reading(view.played)
    && view.seats.every(seat => typeof seat === 'object' && seat !== null && typeof seat.id === 'string' && Array.isArray(seat.chips))
    && (view.bluffs === undefined || (Array.isArray(view.bluffs) && view.bluffs.every(id => typeof id === 'string')))
    ? view as TownView : undefined
}
