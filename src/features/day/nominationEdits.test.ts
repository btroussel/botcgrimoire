import { contentPin } from '../../content'
import { onTheBlock, today } from '../../engine'
import { game, kill } from '../../engine/testing/board'
import { append, appendAll, boardOf, openSession, redo, undo } from '../../store/session'
import { deserialize, mintGameId, SAVED_VERSION, serialize } from '../../store/saved'
import { chronicleOf } from '../../store/chronicle'
import { blockByHand, cancelNomination, confirmNomination, countEdits, countResult, endDay } from './nominationEdits'
import { askedSeats, countOrder } from './votes'

const prepare = () => {
  const fixture = game().seat('Alice', 'chef').seat('Bob', 'imp').seat('Ghost', 'monk')
    .night(1, [kill('Ghost')]).day().build()
  const session = openSession({ version: SAVED_VERSION, id: mintGameId(), createdAt: 1, updatedAt: 1,
    script: 'tb', content: contentPin, mode: 'free', playTime: [], log: fixture.log })
  const nominated = appendAll(session, [
    { kind: 'markForExecution', seat: null },
    { kind: 'nominate', by: fixture.id('Alice'), of: fixture.id('Bob') },
  ], 2)
  const nomination = today(boardOf(nominated))!.nominations[0]!
  const voted = append(nominated, { kind: 'vote', nomination: nomination.opened, seat: fixture.id('Ghost'), weight: 1, free: true }, 3)
  return { session: voted, id: fixture.id }
}

// Bob is nominated, so the count asks Ghost, then Alice, then Bob. Ghost's hand is already up.
const place = (session: ReturnType<typeof prepare>['session']) => {
  const board = boardOf(session)
  const nomination = today(board)!.nominations[0]!
  const order = countOrder(board.seats.map(seat => seat.id), nomination.of)
  return { board, nomination, order, asked: order[askedSeats(session.game.log, nomination.opened, order)] }
}
const answer = (session: ReturnType<typeof prepare>['session'], seat: ReturnType<ReturnType<typeof prepare>['id']>, up: boolean, now: number) => {
  const { board, nomination } = place(session)
  return appendAll(session, countEdits(board, session.game.log, nomination, seat, up), now)
}

test('each answer is one undo step, a hand kept down included, and a reload finds the same seat', () => {
  const { session, id } = prepare()
  expect(place(session).asked).toBe(id('Alice'))
  const passed = answer(session, id('Alice'), false, 4)
  expect(place(passed).asked).toBe(id('Bob'))
  expect(place(passed).nomination).toEqual(place(session).nomination)
  expect(place(openSession(deserialize(serialize(passed.game)))).asked).toBe(id('Bob'))
  expect(place(undo(passed, 5)).asked).toBe(id('Alice'))
})

test('the nominee\'s answer closes the vote and puts them on the block, and Undo reopens the count on them', () => {
  const { session, id } = prepare()
  const passed = answer(session, id('Alice'), false, 4)
  expect(countResult(passed.game.log, place(passed).nomination)).toBeUndefined()
  const closed = answer(passed, id('Bob'), true, 5)
  const { board, nomination } = place(closed)
  expect(nomination).toMatchObject({ votes: [id('Ghost'), id('Bob')], weight: 2 })
  expect(countResult(closed.game.log, nomination)).toEqual({ onBlock: true, before: null })
  expect(onTheBlock(board)).toBe(id('Bob'))
  expect(board.seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(false)

  const reopened = undo(closed, 6)
  expect(countResult(reopened.game.log, place(reopened).nomination)).toBeUndefined()
  expect(place(reopened).asked).toBe(id('Bob'))
  expect(onTheBlock(place(reopened).board)).toBeUndefined()
  expect(place(reopened).board.seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(true)

  // Cancel puts the skull back where it was and keeps the vote.
  const cancelled = append(closed, { kind: 'markForExecution', seat: countResult(closed.game.log, nomination)!.before }, 7)
  expect(onTheBlock(boardOf(cancelled))).toBeUndefined()
  expect(today(boardOf(cancelled))!.nominations[0]).toEqual(nomination)
  expect(countResult(cancelled.game.log, nomination)!.onBlock).toBe(false)
})

test('a tap on a token further round moves the count past it, and one on a seat already passed only corrects that hand', () => {
  const { session, id } = prepare()
  const fresh = undo(session, 4)
  expect(place(fresh).asked).toBe(id('Ghost'))
  const jumped = answer(fresh, id('Alice'), true, 5)
  expect(place(jumped).asked).toBe(id('Bob'))
  expect(place(jumped).nomination.votes).toEqual([id('Alice')])
  const corrected = answer(answer(jumped, id('Ghost'), true, 6), id('Alice'), false, 7)
  expect(place(corrected).asked).toBe(id('Bob'))
  expect(place(corrected).nomination).toMatchObject({ votes: [id('Ghost')], weight: 1 })
})

test('cancelling an unconfirmed vote spends no ghost vote', () => {
  const { session, id } = prepare()
  const nomination = today(boardOf(session))!.nominations[0]!
  const cancelled = appendAll(session, cancelNomination(session.game.log, nomination), 4)
  const board = boardOf(cancelled)
  expect(today(board)!.nominations).toEqual([])
  expect(board.seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(true)
  expect(onTheBlock(board)).toBeUndefined()
})

test('closing a vote that reaches the threshold spends the dead voter token and places the skull as one undoable, reloadable action', () => {
  const { session, id } = prepare()
  const board = boardOf(session)
  const marked = appendAll(session, confirmNomination(board, session.game.log, today(board)!.nominations[0]!), 4)
  const restored = openSession(deserialize(serialize(marked.game)))
  expect(boardOf(restored).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(false)
  expect(onTheBlock(boardOf(restored))).toBe(id('Bob'))
  expect(boardOf(restored).seats.find(s => s.id === id('Bob'))!.alive).toBe(true)
  const undone = undo(restored, 5)
  expect(boardOf(undone).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(true)
  expect(onTheBlock(boardOf(undone))).toBeUndefined()
  expect(onTheBlock(boardOf(redo(undone, 6)))).toBe(id('Bob'))
  const cancelled = appendAll(restored, cancelNomination(restored.game.log, today(boardOf(restored))!.nominations[0]!), 7)
  expect(today(boardOf(cancelled))!.nominations).toEqual([])
  expect(boardOf(cancelled).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(true)
  expect(onTheBlock(boardOf(cancelled))).toBeUndefined()
})

// A second nomination already holds the day's best tally, which sets what Bob's vote has to beat.
const against = (best: number) => {
  const { session, id } = prepare()
  const other = append(session, { kind: 'nominate', by: id('Bob'), of: id('Alice') }, 4)
  const leader = appendAll(other, [
    { kind: 'setVoteTotal', nomination: today(boardOf(other))!.nominations[1]!.opened, total: best },
    { kind: 'markForExecution', seat: id('Alice') },
  ], 5)
  return { leader, id, nomination: today(boardOf(leader))!.nominations[0]! }
}

test('a vote short of the threshold records the tally and spends the dead voter\'s token but leaves the skull where it was', () => {
  const { leader, id, nomination } = against(2)
  const edits = confirmNomination(boardOf(leader), leader.game.log, nomination)
  expect(edits.some(e => e.kind === 'markForExecution')).toBe(false)
  const done = appendAll(leader, edits, 6)
  const board = boardOf(openSession(deserialize(serialize(done.game))))
  expect(today(board)!.nominations[0]).toEqual({ ...nomination, weight: 1 })
  expect(board.seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(false)
  expect(onTheBlock(board)).toBe(id('Alice'))
  expect(countResult(done.game.log, nomination)).toEqual({ onBlock: false, before: id('Alice') })
  const cancelled = appendAll(done, cancelNomination(done.game.log, today(boardOf(done))!.nominations[0]!), 7)
  expect(boardOf(cancelled).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(true)
  expect(onTheBlock(boardOf(cancelled))).toBe(id('Alice'))
})

test('a vote that ties the day\'s best takes the skull off the board, and Cancel puts it back', () => {
  const { leader, id, nomination } = against(1)
  const tied = appendAll(leader, confirmNomination(boardOf(leader), leader.game.log, nomination), 6)
  expect(onTheBlock(boardOf(tied))).toBeUndefined()
  expect(countResult(tied.game.log, nomination)).toEqual({ onBlock: false, before: id('Alice') })
  expect(onTheBlock(boardOf(undo(tied, 7)))).toBe(id('Alice'))
})

test('cancelling never restores a token spent before this nomination or overwrites a later manual edit', () => {
  const { session, id } = prepare()
  const spentBefore = append(session, { kind: 'setGhostVote', seat: id('Ghost'), available: false }, 4)
  const board = boardOf(spentBefore)
  const marked = appendAll(spentBefore, confirmNomination(board, spentBefore.game.log, today(board)!.nominations[0]!), 5)
  const cancelled = appendAll(marked, cancelNomination(marked.game.log, today(boardOf(marked))!.nominations[0]!), 6)
  expect(boardOf(cancelled).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(false)

  const confirmed = appendAll(session, confirmNomination(boardOf(session), session.game.log, today(boardOf(session))!.nominations[0]!), 4)
  const edited = appendAll(confirmed, [{ kind: 'setGhostVote', seat: id('Ghost'), available: false }, { kind: 'markForExecution', seat: id('Alice') }], 5)
  const corrected = appendAll(edited, cancelNomination(edited.game.log, today(boardOf(edited))!.nominations[0]!), 6)
  expect(boardOf(corrected).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(false)
  expect(onTheBlock(boardOf(corrected))).toBe(id('Alice'))
})

test('removing a previously confirmed dead hand returns its token on the next confirmation', () => {
  const { session, id } = prepare()
  const nomination = today(boardOf(session))!.nominations[0]!
  const marked = appendAll(session, confirmNomination(boardOf(session), session.game.log, nomination), 4)
  const edited = append(marked, { kind: 'unvote', nomination: nomination.opened, seat: id('Ghost'), weight: 1 }, 5)
  const saved = appendAll(edited, confirmNomination(boardOf(edited), edited.game.log, today(boardOf(edited))!.nominations[0]!), 6)
  expect(boardOf(saved).seats.find(s => s.id === id('Ghost'))!.ghostVote).toBe(true)
  expect(today(boardOf(saved))!.nominations[0]!.weight).toBe(0)
})

test('a dead voter with no ghost vote left is counted and spends nothing', () => {
  const { session, id } = prepare()
  const spent = append(session, { kind: 'setGhostVote', seat: id('Ghost'), available: false }, 4)
  const nomination = today(boardOf(spent))!.nominations[0]!
  const edits = confirmNomination(boardOf(spent), spent.game.log, nomination)
  expect(edits).toEqual([{ kind: 'setVoteTotal', nomination: nomination.opened, total: 1 }, { kind: 'markForExecution', seat: id('Bob') }])
})

test('an exile counts the dead hand without spending its ghost vote and marks nobody', () => {
  const { session, id } = prepare()
  const called = append(session, { kind: 'nominate', by: 'storyteller', of: id('Alice'), exile: true }, 4)
  const exile = today(boardOf(called))!.nominations[1]!
  const voted = append(called, { kind: 'vote', nomination: exile.opened, seat: id('Ghost'), weight: 1, free: true }, 5)
  const ballot = today(boardOf(voted))!.nominations[1]!
  expect(confirmNomination(boardOf(voted), voted.game.log, ballot)).toEqual([{ kind: 'setVoteTotal', nomination: exile.opened, total: 1 }])
})

test('Execute kills the player on the block and starts the night as one undo step', () => {
  const { session, id } = prepare()
  const board = boardOf(session)
  const marked = appendAll(session, confirmNomination(board, session.game.log, today(board)!.nominations[0]!), 4)
  const night = appendAll(marked, endDay(boardOf(marked), { execute: true }), 5)
  const after = boardOf(openSession(deserialize(serialize(night.game))))
  expect(after.clock).toEqual({ phase: 'night', night: 2 })
  expect(after.seats.find(s => s.id === id('Bob'))!.alive).toBe(false)
  const day = chronicleOf(night.game.log, after.script).chapters.find(c => c.phase === 'day')!
  expect(day.facts.filter(f => f.kind !== 'nomination').map(f => f.kind)).toEqual(['executed', 'dies'])
  const undone = boardOf(undo(night, 6))
  expect(undone.clock.phase).toBe('day')
  expect(undone.seats.find(s => s.id === id('Bob'))!.alive).toBe(true)
  expect(onTheBlock(undone)).toBe(id('Bob'))
})

test('No execution starts the night and kills nobody, and an execution of a dead player kills nobody twice', () => {
  const { session, id } = prepare()
  const marked = appendAll(session, [{ kind: 'markForExecution', seat: id('Ghost') }], 4)
  expect(endDay(boardOf(marked), { execute: false })).toEqual([{ kind: 'phase', to: 'night', night: 2 }])
  expect(endDay(boardOf(marked), { execute: true })).toEqual([
    { kind: 'execute', seat: id('Ghost'), cause: 'vote' },
    { kind: 'phase', to: 'night', night: 2 },
  ])
})

test('a vote that ends short can still put its nominee on the block, as one undo step', () => {
  const fixture = game().seat('Alice', 'chef').seat('Bob', 'imp').seat('Cleo', 'monk').seat('Dan', 'empath').seat('Eve', 'saint').day().build()
  const session = openSession({ version: SAVED_VERSION, id: mintGameId(), createdAt: 1, updatedAt: 1,
    script: 'tb', content: contentPin, mode: 'free', playTime: [], log: fixture.log })
  const nominated = appendAll(session, [
    { kind: 'markForExecution', seat: null },
    { kind: 'nominate', by: fixture.id('Alice'), of: fixture.id('Bob') },
  ], 2)
  const ended = appendAll(nominated, confirmNomination(place(nominated).board, nominated.game.log, place(nominated).nomination), 3)
  const { board, nomination } = place(ended)
  expect(countResult(ended.game.log, nomination)).toEqual({ onBlock: false, before: null })
  expect(onTheBlock(board)).toBeUndefined()
  const marked = appendAll(ended, blockByHand(board, nomination), 4)
  expect(onTheBlock(place(marked).board)).toBe(fixture.id('Bob'))
  expect(blockByHand(place(marked).board, place(marked).nomination)).toEqual([])
  expect(onTheBlock(place(undo(marked, 5)).board)).toBeUndefined()
})
