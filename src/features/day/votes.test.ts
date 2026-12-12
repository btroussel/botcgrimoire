import { asCharacterId } from '../../content'
import { asEventId, asSeatId, reduce } from '../../engine'
import type { Payload } from '../../engine'
import { askedSeats, countOrder, recordedVoteWeight, votingOrder } from './votes'

const seat = asSeatId('player')
const nomination = asEventId(2)
const vote = (weight: number): Payload => ({ kind: 'vote', nomination, seat, weight })
const unvote = (weight: number): Payload => ({ kind: 'unvote', nomination, seat, weight })

test.each([2, 3, -1, 0])('a legacy hand retains its recorded weight %s through correction', weight => {
  const log = [vote(weight)]
  expect(recordedVoteWeight(log, nomination, seat)).toBe(weight)
  expect(recordedVoteWeight([...log, unvote(weight)], nomination, seat)).toBeUndefined()
  expect(recordedVoteWeight([...log, unvote(weight), vote(1)], nomination, seat)).toBe(1)
  expect(recordedVoteWeight([...log, unvote(weight), vote(1), unvote(1)], nomination, seat)).toBeUndefined()
})

test.each([2, 3, -1])('correcting weight %s adjusts an explicit total without reconstructing it from hands', weight => {
  const payloads: Payload[] = [
    { kind: 'addSeat', seat, name: 'Player', at: 0, character: asCharacterId('imp'), alignment: 'evil' },
    { kind: 'phase', to: 'day' },
    { kind: 'nominate', by: seat, of: seat },
    vote(weight),
    { kind: 'setVoteTotal', nomination, total: 8 },
  ]
  const removed = recordedVoteWeight(payloads, nomination, seat)!
  const board = reduce('tb', [...payloads, unvote(removed)].map((event, i) => ({ ...event, id: asEventId(i), audience: 'storyteller', manual: true })))
  expect(board.days.at(-1)?.nominations[0]?.weight).toBe(8 - weight)
  expect(board.days.at(-1)?.nominations[0]?.votes).toEqual([])
})

test('another nomination and another player do not replace the selected recorded weight', () => {
  expect(recordedVoteWeight([
    vote(3),
    { kind: 'vote', nomination: asEventId(20), seat, weight: 2 },
    { kind: 'vote', nomination, seat: asSeatId('other'), weight: -1 },
  ], nomination, seat)).toBe(3)
})

test('hands are numbered clockwise from the seat after the nominee, the nominee last', () => {
  const seats = ['a', 'b', 'c', 'd', 'e']
  expect(votingOrder(seats, 'c', [])).toEqual([])
  // Round past the top: after the nominee come d, e, a, b, and the nominee last.
  expect(votingOrder(seats, 'c', ['c', 'a', 'd', 'e'])).toEqual(['d', 'e', 'a', 'c'])
  expect(votingOrder(seats, 'storyteller', ['e', 'a'])).toEqual(['a', 'e'])
  expect(votingOrder(seats, 'c', ['gone', 'b'])).toEqual(['b'])
  expect(votingOrder(seats, 'c', ['a', 'd', 'd'])).toEqual(['d', 'd', 'a'])
})

test('the count has come as far as the furthest seat answered, whichever way it answered', () => {
  const order = countOrder(['a', 'b', 'c', 'd', 'e'].map(asSeatId), 'c')
  expect(order).toEqual(['d', 'e', 'a', 'b', 'c'])
  const hand = (of: string, up: boolean, ballot = nomination): Payload => up
    ? { kind: 'vote', nomination: ballot, seat: asSeatId(of), weight: 1, free: true }
    : { kind: 'unvote', nomination: ballot, seat: asSeatId(of), weight: 0 }
  expect(askedSeats([], nomination, order)).toBe(0)
  expect(askedSeats([hand('d', false)], nomination, order)).toBe(1)
  // A hand further round jumps the seats between, and a correction behind it moves nothing.
  expect(askedSeats([hand('d', false), hand('a', true), hand('e', true), hand('e', false)], nomination, order)).toBe(3)
  expect(askedSeats([hand('b', true, asEventId(20))], nomination, order)).toBe(0)
  expect(askedSeats([hand('gone', true)], nomination, order)).toBe(0)
})
