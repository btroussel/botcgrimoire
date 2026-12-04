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

// The count's order is shared with the spectator view of the board, so it lives in the engine.
export { votingOrder } from '../../engine'
