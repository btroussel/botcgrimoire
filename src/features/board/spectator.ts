// What a spectator may see of the board. The Storyteller's device draws it in a second window for
// the table, so every seat is rebuilt from an allowlist of facts everyone already knows: names,
// the layout, deaths, ghost votes, the day's nominations and the block. A Traveller's character is
// announced when they join, so it shows, but with its art in grey: the art comes only in a good or
// an evil colour, and their side is secret. The seat carries no side at all, so the same drawing
// is greyed for a good Traveller and an evil one, and its shade tells nothing. Characters, sides, reminders and notes stay off this view until the
// Storyteller turns a token up after the ending. A death at night stays unknown until the
// Storyteller announces it, so by night the view shows each seat's life as it was when the night
// began.
import { character, isEmptySeat } from '../../content'
import type { Event, EventId, Grimoire, SeatId } from '../../engine'
import { exileThreshold, nominationThresholds, playerIdentity, reduce, today, votingOrder } from '../../engine'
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

// A token turned up: its character, its side and the reminders beside it, as a paper grimoire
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

// After the ending the deaths and ghost votes stay as the game left them, so the table reads
// who was alive at the end while the tokens are turned up.
const withLife = (seat: SeatView, life: ReturnType<typeof announcedLife>): SeatView => {
  const known = life.get(seat.id)
  return known ? { ...seat, dead: !known.alive, ghostVote: known.ghostVote } : seat
}

const isTraveller = (g: Grimoire, id: SeatId): boolean => {
  const seat = g.seats.find(each => each.id === id)
  return !!seat && !seat.shown && !isEmptySeat(seat.character) && character(seat.character).team === 'traveller'
}

// A player's own token, as they believe it: a Drunk sees the character they were shown, and a
// Lunatic or a Marionette the side they think they are on. The true token must never come here,
// so the name of a shown character is read from its own chip and not from the seat.
const ownToken = (g: Grimoire, seat: SeatView): SeatView => {
  const identity = playerIdentity(g, seat.id)
  if (!identity) return publicFacts(seat)
  const name = identity.character === seat.character ? seat.characterName : seat.chips.find(chip => chip.key === 'shown')?.label ?? ''
  return { ...publicFacts(seat), faceDown: false, character: identity.character, characterName: name, alignment: identity.alignment }
}

// The seats as a spectator may see them, or as one player may: `player` adds that seat's own
// token to what everyone sees, and nothing else. `revealed` counts only once the game is over.
export const spectatorSeats = (g: Grimoire, log: readonly Event[], seats: readonly SeatView[], revealed: readonly SeatId[],
  player?: SeatId): readonly SeatView[] => {
  const over = g.clock.phase === 'over'
  const life = announcedLife(g, log)
  return seats.map(each => {
    const seat = withLife(each, life)
    if (over && revealed.includes(seat.id)) return faceUp(seat)
    if (seat.id === player) return ownToken(g, seat)
    if (isTraveller(g, seat.id)) return { ...publicFacts(seat), faceDown: false, character: seat.character, characterName: seat.characterName, veiled: true }
    return publicFacts(seat)
  })
}

// Every player's own token, by seat, as `spectatorSeats` turns it up for that player alone: what a
// shared town sends to the one screen holding the seat. A seat with nothing to show its player, or
// already turned up for everyone after the ending, has none.
export const playerTokens = (g: Grimoire, log: readonly Event[], seats: readonly SeatView[], revealed: readonly SeatId[]):
  ReadonlyMap<SeatId, SeatView> => {
  const over = g.clock.phase === 'over'
  const life = announcedLife(g, log)
  return new Map(seats.flatMap(each => {
    if (over && revealed.includes(each.id)) return []
    const own = ownToken(g, withLife(each, life))
    return own.faceDown ? [] : [[each.id, own] as const]
  }))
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
