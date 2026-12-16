import type { Event, EventId, Grimoire, Nomination, Payload, SeatId } from '../../engine'
import { nominationThresholds, onTheBlock } from '../../engine'
import { countOrder, recordedVoteWeight } from './votes'

// The ghost votes a nomination's closing spent, so a later correction gives back exactly those.
// The tally identifies which nomination owns those edits after reload or replay.
export const nominationGhostVotes = (log: readonly Event[], nomination: EventId): ReadonlySet<SeatId> => {
  const confirmations = new Set(log.filter(e => e.kind === 'setVoteTotal' && e.nomination === nomination && e.batch !== undefined).map(e => e.batch))
  const spent = new Set<SeatId>()
  for (const event of log) {
    if (event.kind === 'setGhostVote') {
      if (!event.available && event.batch !== undefined && confirmations.has(event.batch)) spent.add(event.seat)
      else spent.delete(event.seat)
    } else if (event.kind === 'unvote' && event.restoreGhost) spent.delete(event.seat)
  }
  return spent
}

// A closed vote records the final tally, the ghost-token edits and where the skull goes, in one
// undo batch. The skull follows the count the dock shows: on the nominee once the tally reaches
// the number to execute, off the board on a tie with the day's highest, and left alone otherwise.
// It only marks: the Storyteller still chooses the execution when the day ends. An exile spends no
// ghost vote and marks no one.
const blockEdit = (board: Grimoire, nomination: Nomination): readonly Payload[] => {
  const nominee = nomination.of
  if (nomination.exile || nominee === 'storyteller' || !board.seats.some(seat => seat.id === nominee)) return []
  const { execute, tie } = nominationThresholds(board, nomination.opened)
  if (nomination.weight >= execute) return [{ kind: 'markForExecution', seat: nominee }]
  return nomination.weight === tie ? [{ kind: 'markForExecution', seat: null }] : []
}

// A vote that closed with the skull elsewhere, or nowhere, can still put its nominee on the block by
// the Storyteller's word, for tables that call the block out loud instead of counting every hand.
// Nothing to offer for an exile, the Storyteller, or a nominee already there.
export const blockByHand = (board: Grimoire, nomination: Nomination): readonly Payload[] => {
  const nominee = board.seats.find(seat => seat.id === nomination.of)?.id
  if (nomination.exile || !nominee || onTheBlock(board) === nominee) return []
  return [{ kind: 'markForExecution', seat: nominee }]
}

export const confirmNomination = (board: Grimoire, log: readonly Event[], nomination: Nomination): readonly Payload[] => {
  const spent = nominationGhostVotes(log, nomination.opened)
  const ghostEdits: Payload[] = []
  for (const seat of board.seats) {
    if (spent.has(seat.id) && !nomination.votes.includes(seat.id)) ghostEdits.push({ kind: 'setGhostVote', seat: seat.id, available: true })
    else if (!nomination.exile && !seat.alive && seat.ghostVote && nomination.votes.includes(seat.id)) ghostEdits.push({ kind: 'setGhostVote', seat: seat.id, available: false })
  }
  return [
    { kind: 'setVoteTotal', nomination: nomination.opened, total: nomination.weight },
    ...ghostEdits,
    ...blockEdit(board, nomination),
  ]
}

// One answer in the count: the seat's hand goes up or stays down. "No hand" is a correction that
// takes nothing back, so the log still says the seat was asked. The nominee answers last, and
// that answer closes the vote in the same undo step, so Undo reopens the count where it stood.
export const countEdits = (board: Grimoire, log: readonly Event[], nomination: Nomination, seat: SeatId, up: boolean): readonly Payload[] => {
  const raised = nomination.votes.includes(seat)
  if (up && raised) return []
  const taken = raised ? recordedVoteWeight(log, nomination.opened, seat) ?? 1 : 0
  const edit: Payload = up
    ? { kind: 'vote', nomination: nomination.opened, seat, weight: 1, free: true }
    : { kind: 'unvote', nomination: nomination.opened, seat, weight: taken }
  if (countOrder(board.seats.map(s => s.id), nomination.of).at(-1) !== seat) return [edit]
  const counted: Nomination = up
    ? { ...nomination, votes: [...nomination.votes, seat], weight: nomination.weight + 1 }
    : { ...nomination, votes: nomination.votes.filter(id => id !== seat), weight: Math.max(0, nomination.weight - taken) }
  return [edit, ...confirmNomination(board, log, counted)]
}

// A closed vote, read back from the log: whether its own closing put the nominee on the block,
// and who was there before, which is where Cancel puts the skull back.
export const countResult = (log: readonly Event[], nomination: Nomination): { readonly onBlock: boolean; readonly before: SeatId | null } | undefined => {
  const closing = log.findLast(e => e.kind === 'setVoteTotal' && e.nomination === nomination.opened)
  if (!closing) return undefined
  const marker = log.findLast(e => e.kind === 'markForExecution')
  const onBlock = marker?.kind === 'markForExecution' && closing.batch !== undefined && marker.batch === closing.batch && marker.seat === nomination.of
  const before = log.findLast(e => e.kind === 'markForExecution' && e.id < (closing.batch ?? closing.id))
  return { onBlock, before: before?.kind === 'markForExecution' ? before.seat : null }
}

export const cancelNomination = (log: readonly Event[], nomination: Nomination): readonly Payload[] => {
  const spent = nominationGhostVotes(log, nomination.opened)
  const marker = log.findLast(e => e.kind === 'markForExecution')
  const ownsMarker = marker?.batch !== undefined && log.some(e => e.batch === marker.batch && e.kind === 'setVoteTotal' && e.nomination === nomination.opened)
  return [
    ...[...spent].map(seat => ({ kind: 'setGhostVote' as const, seat, available: true })),
    ...(ownsMarker ? [{ kind: 'markForExecution' as const, seat: null }] : []),
    { kind: 'cancelNomination', nomination: nomination.opened },
  ]
}

// Ending the day with the player on the block executed records the execution, their death and
// the night as one undo step. An execution that spares someone, as a Zombuul or Tea Lady can, is
// undone with Revive like any other correction, so every ordinary day costs one tap.
export const endDay = (board: Grimoire, { execute }: { readonly execute: boolean }): readonly Payload[] => {
  const blocked = onTheBlock(board)
  const seat = execute ? board.seats.find(s => s.id === blocked) : undefined
  return [
    ...(seat ? [{ kind: 'execute' as const, seat: seat.id, cause: 'vote' as const }] : []),
    ...(seat?.alive ? [{ kind: 'kill' as const, seat: seat.id, cause: 'execution' as const }] : []),
    { kind: 'phase', to: 'night', night: board.clock.night + 1 },
  ]
}
