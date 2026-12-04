// Immutable board edits shared by the manual reduction and the legacy one.
import type { Day, Grimoire, Seat, TokenInstance } from './grimoire'
import type { EventId, SeatId } from './ids'

export const patchSeat = (g: Grimoire, id: Seat['id'], patch: (seat: Seat) => Seat): Grimoire => {
  const index = g.seats.findIndex((s) => s.id === id)
  if (index < 0) return g
  const current = g.seats[index]!
  const next = patch(current)
  if (next === current) return g
  const seats = g.seats.slice()
  seats[index] = next
  return { ...g, seats }
}

export const patchToday = (g: Grimoire, patch: (day: Day) => Day): Grimoire => {
  const last = g.days.length - 1
  if (last < 0) return g
  const current = g.days[last]!
  const next = patch(current)
  if (next === current) return g
  const days = g.days.slice()
  days[last] = next
  return { ...g, days }
}

// A raised hand on today's nomination: the voter joins it and its total grows by the hand's weight.
export const raiseHand = (g: Grimoire, nomination: EventId, seat: SeatId, weight: number): Grimoire =>
  patchToday(g, (d) => ({
    ...d,
    nominations: d.nominations.map((n) =>
      n.opened === nomination ? { ...n, votes: [...n.votes, seat], weight: n.weight + weight } : n,
    ),
  }))

export const dropTokens = (g: Grimoire, keep: (t: TokenInstance) => boolean): Grimoire => {
  let seats: Seat[] | undefined
  for (let i = 0; i < g.seats.length; i++) {
    const s = g.seats[i]!
    if (s.tokens.length === 0) continue
    const next = s.tokens.filter(keep)
    if (next.length === s.tokens.length) continue
    seats ??= g.seats.slice()
    seats[i] = { ...s, tokens: next }
  }
  return seats ? { ...g, seats } : g
}
