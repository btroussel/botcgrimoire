import type { EventId, Payload, SeatId } from '../../engine'

// Correct the recorded hand, including weights saved by older versions, without
// recalculating what that player's character would contribute now.
export const recordedVoteWeight = (log: readonly Payload[], nomination: EventId, seat: SeatId): number | undefined => {
  for (let i = log.length - 1; i >= 0; i--) {
    const event = log[i]!
    if ((event.kind === 'vote' || event.kind === 'unvote') && event.nomination === nomination && event.seat === seat) {
      return event.kind === 'vote' ? event.weight : undefined
    }
  }
  return undefined
}

// The seats in the order the count asks them: clockwise from the seat after the nominee, whose own
// hand closes the round. The Storyteller, who sits at no seat when an Atheist is nominated, starts
// the count at the first seat.
export const countOrder = <Seat extends string>(seats: readonly Seat[], nominee: string): readonly Seat[] => {
  const start = seats.indexOf(nominee as Seat) + 1
  return [...seats.slice(start), ...seats.slice(0, start)]
}

// The recorded hands in the order the count reaches them. A hand taken back drops out and the
// rest close up.
export const votingOrder = (seats: readonly string[], nominee: string, votes: readonly string[]): readonly string[] =>
  countOrder(seats, nominee).filter(seat => votes.includes(seat))

// How far the count has come: the seats up to the furthest one answered. Every answer is in the
// log, a hand as a vote and "no hand" as a correction that takes nothing back, so Undo returns
// one seat, and a reload or a second window finds the same place. A seat jumped by a tap on a
// later token counts as asked, and a correction to an earlier seat moves nothing.
export const askedSeats = (log: readonly Payload[], nomination: EventId, order: readonly string[]): number => {
  let asked = 0
  for (const event of log) {
    if ((event.kind === 'vote' || event.kind === 'unvote') && event.nomination === nomination) {
      asked = Math.max(asked, order.indexOf(event.seat) + 1)
    }
  }
  return asked
}
