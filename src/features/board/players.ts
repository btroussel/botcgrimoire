// What the players' view may show of the board. The Storyteller's device draws it in a second
// window for the table, so every seat is rebuilt from an allowlist of facts the table already
// knows: names, the layout, deaths, ghost votes, the day's nominations and the block. A
// Traveller's character is announced when they join, so it shows, but in its team's colours,
// since their side is secret. Anything else, characters, sides, reminders and notes, stays off
// this view until the Storyteller turns a seat face up after the ending.
import { character, isEmptySeat } from '../../content'
import type { Event, EventId, Grimoire, SeatId } from '../../engine'
import { exileThreshold, nominationThresholds, today, votingOrder } from '../../engine'
import type { SeatView } from './board'

// The facts every seat shows, face up or not.
const publicFacts = (seat: SeatView): SeatView => ({
  id: seat.id,
  name: seat.name,
  character: '',
  characterName: '',
  alignment: 'good',
  untinted: true,
  faceDown: true,
  dead: seat.dead,
  ghostVote: seat.ghostVote,
  chips: [],
  ...(seat.onBlock ? { onBlock: true } : {}),
  ...(seat.nominator ? { nominator: true } : {}),
  ...(seat.nominee ? { nominee: true } : {}),
  ...(seat.place ? { place: seat.place } : {}),
})

// A seat turned face up shows what the grimoire shows, its reminders included, except the
// Storyteller's own notes, which were never written for the table.
const faceUp = (seat: SeatView): SeatView => ({
  ...publicFacts(seat),
  character: seat.character,
  characterName: seat.characterName,
  alignment: seat.alignment,
  untinted: false,
  faceDown: false,
  chips: seat.chips.filter(chip => chip.character !== undefined),
})

const isTraveller = (g: Grimoire, id: SeatId): boolean => {
  const seat = g.seats.find(each => each.id === id)
  return !!seat && !seat.shown && !isEmptySeat(seat.character) && character(seat.character).team === 'traveller'
}

// The seats as the table may see them. `revealed` counts only once the game is over.
export const playerSeats = (g: Grimoire, seats: readonly SeatView[], revealed: readonly SeatId[]): readonly SeatView[] => {
  const over = g.clock.phase === 'over'
  return seats.map(seat => {
    if (over && revealed.includes(seat.id)) return faceUp(seat)
    if (isTraveller(g, seat.id)) return { ...publicFacts(seat), character: seat.character, characterName: seat.characterName }
    return publicFacts(seat)
  })
}

export interface PublicVote {
  readonly by: SeatId | 'storyteller'
  readonly of: SeatId | 'storyteller'
  readonly exile: boolean
  readonly hands: readonly SeatId[] // in the order the count reaches them
  readonly count: number // the total the Storyteller's screen shows
  readonly needed: number
  readonly closed: boolean // the Storyteller has ended the count with Done or Mark
}

// The day's latest nomination, as its hands stand. Which ballot is open is screen state in the
// Storyteller's tab, so the players' view reads the log instead: a count stays open until a total
// is recorded after its last hand.
export const latestVote = (g: Grimoire, log: readonly Event[]): PublicVote | undefined => {
  const day = g.clock.phase === 'day' ? today(g) : undefined
  const nomination = day && !day.closed ? day.nominations.at(-1) : undefined
  if (!nomination) return undefined
  const about = (e: Event): e is Event & { readonly nomination: EventId } =>
    (e.kind === 'vote' || e.kind === 'unvote' || e.kind === 'setVoteTotal') && e.nomination === nomination.opened
  const last = log.findLast(about)
  return {
    by: nomination.by,
    of: nomination.of,
    exile: nomination.exile === true,
    hands: votingOrder(g.seats.map(seat => seat.id), nomination.of, nomination.votes) as readonly SeatId[],
    count: nomination.weight,
    needed: nomination.exile ? exileThreshold(g) : nominationThresholds(g, nomination.opened).execute,
    closed: last?.kind === 'setVoteTotal',
  }
}
