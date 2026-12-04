// What a spectator may see of the board. The Storyteller's device draws it in a second window for
// the table, so every seat is rebuilt from an allowlist of facts everyone already knows: names,
// the layout, deaths, ghost votes, the day's nominations and the block. A Traveller's character is
// announced when they join, so it shows, but with its art in grey: the art comes only in a good or
// an evil colour, and their side is secret. The seat carries no side at all, so the same drawing
// is greyed for a good Traveller and an evil one, and its shade tells nothing. Characters, sides, reminders and notes stay off this view until the
// Storyteller turns the grimoire up after the ending. A death at night stays unknown until the
// Storyteller announces it, so by night the view shows each seat's life as it was when the night
// began.
import { character, isEmptySeat } from '../../content'
import type { Event, EventId, Grimoire, SeatId } from '../../engine'
import { exileThreshold, nominationThresholds, reduce, today, votingOrder } from '../../engine'
import type { SeatView } from './board'

// The facts every seat shows, face up or not. A face-down seat draws no side, so the one it
// carries here is a filler that says nothing.
const publicFacts = (seat: SeatView): SeatView => ({
  id: seat.id,
  name: seat.name,
  character: '',
  characterName: '',
  alignment: 'good',
  faceDown: true,
  dead: seat.dead,
  ghostVote: seat.ghostVote,
  chips: [],
  ...(seat.onBlock ? { onBlock: true } : {}),
  ...(seat.nominator ? { nominator: true } : {}),
  ...(seat.nominee ? { nominee: true } : {}),
  ...(seat.place ? { place: seat.place } : {}),
})

// The grimoire turned up: each token, its side and the reminders beside it, as a paper grimoire
// shows them. A note was written for the Storyteller alone, so it never shows.
const faceUp = (seat: SeatView): SeatView => ({
  ...publicFacts(seat),
  character: seat.character,
  characterName: seat.characterName,
  alignment: seat.alignment,
  faceDown: false,
  chips: seat.chips.filter(chip => chip.character !== undefined),
})

// By night, each seat's life and ghost vote as they were at dusk: a seat added since keeps its own.
// Start the day is when the Storyteller reads the deaths out, so that is when they show here.
export const announcedLife = (g: Grimoire, log: readonly Event[]): ReadonlyMap<SeatId, { readonly alive: boolean; readonly ghostVote: boolean }> => {
  const dusk = g.clock.phase === 'night' ? log.findLastIndex(e => e.kind === 'phase' && e.to === 'night') : -1
  const board = dusk < 0 ? g : reduce(g.script, log.slice(0, dusk + 1))
  return new Map(g.seats.map(seat => {
    const then = board.seats.find(each => each.id === seat.id) ?? seat
    return [seat.id, { alive: then.alive, ghostVote: then.ghostVote }]
  }))
}

const isTraveller = (g: Grimoire, id: SeatId): boolean => {
  const seat = g.seats.find(each => each.id === id)
  return !!seat && !seat.shown && !isEmptySeat(seat.character) && character(seat.character).team === 'traveller'
}

// The seats as a spectator may see them. `revealed` counts only once the game is over.
export const spectatorSeats = (g: Grimoire, log: readonly Event[], seats: readonly SeatView[], revealed: boolean): readonly SeatView[] => {
  const over = g.clock.phase === 'over'
  const life = announcedLife(g, log)
  return seats.map(each => {
    const known = life.get(each.id)
    // After the ending the grimoire is drawn clean: deaths and ghost votes belong to the game just played.
    const seat = over ? { ...each, dead: false, ghostVote: false } : known ? { ...each, dead: !known.alive, ghostVote: known.ghostVote } : each
    if (over && revealed) return faceUp(seat)
    if (isTraveller(g, seat.id)) return { ...publicFacts(seat), faceDown: false, character: seat.character, characterName: seat.characterName, veiled: true }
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
}

// The count the Storyteller has open, as its hands stand. Which one is open is theirs to say
// (store/openBallot), so nothing here guesses it from the log.
export const openVote = (g: Grimoire, ballot: EventId | undefined): PublicVote | undefined => {
  const day = g.clock.phase === 'day' ? today(g) : undefined
  const nomination = day && !day.closed && ballot !== undefined ? day.nominations.find(each => each.opened === ballot) : undefined
  if (!nomination) return undefined
  return {
    by: nomination.by,
    of: nomination.of,
    exile: nomination.exile === true,
    hands: votingOrder(g.seats.map(seat => seat.id), nomination.of, nomination.votes) as readonly SeatId[],
    count: nomination.weight,
    needed: nomination.exile ? exileThreshold(g) : nominationThresholds(g, nomination.opened).execute,
  }
}
