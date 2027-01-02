import { contentPin } from '../../content'
import { onTheBlock, today } from '../../engine'
import { game, kill } from '../../engine/testing/board'
import { append, appendAll, boardOf, openSession, redo, undo } from '../../store/session'
import type { Session } from '../../store/session'
import { deserialize, mintGameId, SAVED_VERSION, serialize } from '../../store/saved'
import { chronicleOf } from '../../store/chronicle'
import { blockByHand, cancelNomination, confirmNomination, countEdits, endDay } from './nominationEdits'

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
  const cancelled = appendAll(restored, cancelNomination(boardOf(restored), restored.game.log, today(boardOf(restored))!.nominations[0]!), 7)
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

describe('cancelling a nomination', () => {
  // Five living players, so three votes reach the block.
  const fixture = game().seat('Alice', 'chef').seat('Bob', 'imp').seat('Cara', 'monk').seat('Dan', 'soldier').seat('Eve', 'poisoner')
    .night(1).day().build()
  const id = fixture.id
  const start = appendAll(openSession({ version: SAVED_VERSION, id: mintGameId(), createdAt: 1, updatedAt: 1,
    script: 'tb', content: contentPin, mode: 'free', playTime: [], log: fixture.log }), [{ kind: 'markForExecution', seat: null }], 2)
  const nominationOf = (s: Session, of: string) => today(boardOf(s))!.nominations.find(n => n.of === id(of))!
  const vote = (s: Session, of: string, weight: number): Session => {
    const open = append(s, { kind: 'nominate', by: id('Alice'), of: id(of) }, 3)
    return appendAll(open, confirmNomination(boardOf(open), open.game.log, { ...nominationOf(open, of), weight }), 4)
  }
  const cancel = (s: Session, of: string) => appendAll(s, cancelNomination(boardOf(s), s.game.log, nominationOf(s, of)), 5)

  test('takes off the block the player the Storyteller put there by hand after that vote', () => {
    const short = vote(start, 'Bob', 1)
    const marked = appendAll(short, blockByHand(boardOf(short), nominationOf(short, 'Bob')), 5)
    expect(onTheBlock(boardOf(marked))).toBe(id('Bob'))
    expect(onTheBlock(boardOf(cancel(marked, 'Bob')))).toBeUndefined()
  })

  test('puts back the player that vote took off the block, unless their own nomination is gone', () => {
    const replaced = vote(vote(start, 'Bob', 3), 'Dan', 4)
    expect(onTheBlock(boardOf(replaced))).toBe(id('Dan'))
    expect(onTheBlock(boardOf(cancel(replaced, 'Dan')))).toBe(id('Bob'))
    const tied = vote(vote(start, 'Bob', 3), 'Dan', 3)
    expect(onTheBlock(boardOf(tied))).toBeUndefined()
    expect(onTheBlock(boardOf(cancel(tied, 'Dan')))).toBe(id('Bob'))
    const alone = cancel(replaced, 'Bob')
    expect(onTheBlock(boardOf(alone))).toBe(id('Dan'))
    expect(onTheBlock(boardOf(cancel(alone, 'Dan')))).toBeUndefined()
  })

  test('leaves the block to the votes that remain, whatever was cancelled before', () => {
    const both = vote(vote(start, 'Bob', 3), 'Dan', 4)
    // A vote that never moved the skull takes nobody off when it goes.
    expect(onTheBlock(boardOf(cancel(cancel(vote(both, 'Eve', 1), 'Dan'), 'Eve')))).toBe(id('Bob'))
    const three = vote(both, 'Eve', 5)
    expect(onTheBlock(boardOf(cancel(cancel(three, 'Eve'), 'Dan')))).toBe(id('Bob'))
    expect(onTheBlock(boardOf(cancel(cancel(three, 'Dan'), 'Eve')))).toBe(id('Bob'))
    // Nominated again, Bob is not put back by the vote that was cancelled.
    const again = vote(cancel(vote(vote(start, 'Bob', 3), 'Eve', 1), 'Bob'), 'Bob', 1)
    expect(onTheBlock(boardOf(cancel(again, 'Eve')))).toBeUndefined()
  })

  test('counts the remaining votes again when none of them left a mark', () => {
    const tied = vote(vote(start, 'Cara', 3), 'Dan', 3)
    expect(onTheBlock(boardOf(cancel(tied, 'Cara')))).toBe(id('Dan'))
    const beaten = vote(vote(vote(start, 'Alice', 3), 'Bob', 5), 'Dan', 4)
    expect(onTheBlock(boardOf(cancel(beaten, 'Bob')))).toBe(id('Dan'))
    const three = vote(vote(vote(start, 'Alice', 3), 'Dan', 4), 'Eve', 3)
    expect(onTheBlock(boardOf(cancel(three, 'Dan')))).toBeUndefined()
  })

  test('keeps a mark made by hand, and the count needed when each vote closed', () => {
    const byHand = vote(vote(start, 'Bob', 4), 'Dan', 1)
    const marked = appendAll(byHand, blockByHand(boardOf(byHand), nominationOf(byHand, 'Dan')), 5)
    expect(onTheBlock(boardOf(cancel(marked, 'Bob')))).toBe(id('Dan'))
    // Two votes were not enough with five alive, and a death afterwards doesn't make them so.
    const short = vote(vote(start, 'Bob', 2), 'Dan', 3)
    const death = append(short, { kind: 'kill', seat: id('Eve'), cause: 'ability' }, 5)
    expect(onTheBlock(boardOf(cancel(death, 'Dan')))).toBeUndefined()
  })
})

describe('counting round the ring', () => {
  const fixture = game().seat('Ann', 'chef').seat('Bob', 'imp').seat('Cat', 'monk').seat('Dan', 'soldier').seat('Gus', 'beggar')
    .night(1, [kill('Cat')]).day().build()
  const { id } = fixture
  const open = (exile: boolean) => appendAll(openSession({ version: SAVED_VERSION, id: mintGameId(), createdAt: 1, updatedAt: 1,
    script: 'tb', content: contentPin, mode: 'free', playTime: [], log: fixture.log }),
  [{ kind: 'markForExecution', seat: null }, { kind: 'nominate', by: id('Ann'), of: id(exile ? 'Gus' : 'Bob'), ...(exile ? { exile: true as const } : {}) }], 2)
  const answer = (s: Session, who: string, up: boolean) =>
    appendAll(s, countEdits(boardOf(s), s.game.log, today(boardOf(s))!.nominations[0]!, id(who), up), 3)
  const spent = (s: Session) => boardOf(s).seats.filter(seat => !seat.ghostVote).map(seat => seat.name)

  test('the nominee answers last, which closes the vote with every hand in it', () => {
    let s = answer(answer(open(false), 'Cat', true), 'Dan', true)
    // Dan's hand was a slip: it comes down and takes its vote back.
    s = answer(s, 'Dan', false)
    expect(today(boardOf(s))!.nominations[0]).toMatchObject({ votes: [id('Cat')], weight: 1 })
    expect(onTheBlock(boardOf(s))).toBeUndefined()
    const closed = answer(s, 'Bob', true)
    expect(today(boardOf(closed))!.nominations[0]).toMatchObject({ votes: [id('Cat'), id('Bob')], weight: 2 })
    expect(onTheBlock(boardOf(closed))).toBe(id('Bob'))
    // Cat is dead, Bob is not.
    expect(spent(closed)).toEqual(['Cat'])
    expect(boardOf(undo(closed, 4))).toEqual(boardOf(s))
  })

  test('an exile spends no ghost vote and leaves the block alone', () => {
    const closed = ['Ann', 'Bob', 'Cat', 'Dan', 'Gus'].reduce((s, who) => answer(s, who, true), open(true))
    expect(today(boardOf(closed))!.nominations[0]).toMatchObject({ exile: true, weight: 5 })
    expect(onTheBlock(boardOf(closed))).toBeUndefined()
    expect(spent(closed)).toEqual([])
  })
})
