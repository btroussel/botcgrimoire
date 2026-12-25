import { onTheBlock } from './block'
import type { Event, Payload } from './events'
import { asEventId } from './ids'
import { reduce } from './reduce'
import { game } from './testing/board'

const table = game().seat('A', 'imp').seat('B', 'chef').seat('C', 'monk')
  .seat('D', 'soldier').seat('E', 'slayer').seat('F', 'empath').seat('G', 'beggar').night(1).day().build()
const nominee = table.id('B')
const other = table.id('C')
const first = asEventId(table.log.length)
const second = asEventId(table.log.length + 2)
const nomination: Payload = { kind: 'nominate', by: table.id('A'), of: nominee }
const total = (value: number): Payload => ({ kind: 'setVoteTotal', nomination: first, total: value })
const logWith = (...payloads: Payload[]): Event[] => [...table.log, ...payloads.map((payload, i): Event => ({
  ...payload, id: asEventId(table.log.length + i), audience: 'storyteller', manual: true,
}))]
const boardWith = (...payloads: Payload[]) => reduce('tb', logWith(...payloads))

test('requires half the living players rounded up, including living Travellers', () => {
  expect(onTheBlock(boardWith())).toBeUndefined()
  expect(onTheBlock(boardWith(nomination, total(3)))).toBeUndefined()
  expect(onTheBlock(boardWith(nomination, total(4)))).toBe(nominee)
  expect(onTheBlock(boardWith(nomination, total(3), { kind: 'kill', seat: table.id('G'), cause: 'storyteller' }))).toBe(nominee)
})

test('ties clear the block and only a strictly higher total takes it', () => {
  const tied: Payload[] = [nomination, total(4), { kind: 'nominate', by: table.id('D'), of: other },
    { kind: 'setVoteTotal', nomination: second, total: 4 }]
  expect(onTheBlock(boardWith(...tied))).toBeUndefined()
  expect(onTheBlock(boardWith(...tied, { kind: 'setVoteTotal', nomination: second, total: 5 }))).toBe(other)
  expect(onTheBlock(boardWith(...tied, { kind: 'cancelNomination', nomination: second }))).toBe(nominee)
})
