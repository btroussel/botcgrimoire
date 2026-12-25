import { contentPin } from '../../content'
import { onTheBlock, today } from '../../engine'
import { game, kill } from '../../engine/testing/board'
import { append, appendAll, boardOf, openSession, redo, undo } from '../../store/session'
import { deserialize, mintGameId, SAVED_VERSION, serialize } from '../../store/saved'
import { chronicleOf } from '../../store/chronicle'
import { cancelNomination, confirmNomination, endDay } from './nominationEdits'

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
