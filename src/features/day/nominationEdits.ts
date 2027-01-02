import type { Event, EventId, Grimoire, Nomination, Payload, SeatId } from '../../engine'
import { halfAlive, nominationThresholds, onTheBlock, reduce, today } from '../../engine'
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

// Where the skull goes once a nomination is cancelled: the day's other votes are counted again
// without it, since a tie or a losing vote left no mark to go back to, and the Storyteller's own
// marks are kept. A mark belongs to the last vote closed before it, and goes with it. Nobody stays
// on the block without a nomination that is still there.
const blockWithout = (board: Grimoire, log: readonly Event[], nomination: Nomination): readonly Payload[] => {
  const start = log.findLastIndex(e => e.kind === 'phase') + 1
  const day = log.slice(start)
  const now = day.findLast(e => e.kind === 'markForExecution')?.seat
  if (now === undefined) return []
  const left = new Map(today(board)?.nominations.filter(each => each.opened !== nomination.opened).map(each => [each.opened, each]))
  // The marks made by a closing vote or by a cancellation, which the count below replaces.
  const counted = new Set(day.flatMap(e => e.kind === 'setVoteTotal' || e.kind === 'cancelNomination' ? e.batch ?? [] : []))
  let closed: EventId | undefined
  let seat: SeatId | 'storyteller' | null = null
  let highest = 0
  for (const [i, event] of day.entries()) {
    if (event.kind === 'markForExecution') {
      const byHand = event.batch === undefined || !counted.has(event.batch)
      if (byHand && (closed === undefined || left.has(closed))) seat = event.seat
    }
    if (event.kind !== 'setVoteTotal') continue
    closed = event.nomination
    const vote = left.get(closed)
    if (!vote || vote.exile) continue
    // Half of those alive when the vote closed: a death later in the day changes nothing to it.
    const minimum = halfAlive(reduce(board.script, log.slice(0, start + i)))
    if (event.total >= Math.max(minimum, highest + 1)) seat = vote.of
    else if (highest >= minimum && event.total === highest) seat = null
    highest = Math.max(highest, event.total)
  }
  const nominee = [...left.values()].some(each => !each.exile && each.of === seat) ? board.seats.find(each => each.id === seat)?.id ?? null : null
  return now === nominee ? [] : [{ kind: 'markForExecution', seat: nominee }]
}

export const cancelNomination = (board: Grimoire, log: readonly Event[], nomination: Nomination): readonly Payload[] => [
  ...[...nominationGhostVotes(log, nomination.opened)].map(seat => ({ kind: 'setGhostVote' as const, seat, available: true })),
  ...blockWithout(board, log, nomination),
  { kind: 'cancelNomination', nomination: nomination.opened },
]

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
