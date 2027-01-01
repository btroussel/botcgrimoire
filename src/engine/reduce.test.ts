import { asCharacterId } from '../content'
import { game, kill, nominate, setCharacter, token } from './testing/board'
import { reduce } from './reduce'
import type { Event } from './events'
import { asEventId } from './ids'

describe('reduce', () => {

  test('a kill leaves the seat dead with its ghost vote', () => {
    const { g, id } = game().seat('Ann', 'imp').seat('Bob', 'monk').night(1).day([kill('Bob', 'ability')]).build()
    const bob = g.seats.find((s) => s.id === id('Bob'))
    expect(bob?.alive).toBe(false)
    expect(bob?.ghostVote).toBe(true)
  })

  test('votes land on the nomination they name, and a dead voter keeps the ghost vote', () => {
    const board = game().seat('Ann', 'imp').seat('Bob', 'monk').seat('Cat', 'chef').night(1).day([kill('Cat'), nominate('Ann', 'Bob')])
    const built = board.build()
    const nomination = built.g.days[0]?.nominations[0]
    const log: Event[] = [
      ...built.log,
      { id: asEventId(built.log.length), audience: 'storyteller', manual: true, kind: 'vote', nomination: nomination!.opened, seat: built.id('Cat'), weight: 1 },
    ]
    const g = reduce('tb', log)
    expect(g.days[0]?.nominations[0]).toMatchObject({ votes: [built.id('Cat')], weight: 1 })
    expect(g.seats.find((s) => s.id === built.id('Cat'))?.ghostVote).toBe(true)
  })

  test('a token is placed with its source and removed by the event that placed it', () => {
    const built = game().seat('Ann', 'poisoner').seat('Bob', 'monk').night(1, [token('Ann', 'poisoner/Poisoned', 'Bob')]).build()
    const bob = built.g.seats.find((s) => s.id === built.id('Bob'))
    expect(bob?.tokens).toEqual([{ def: ['poisoner', 'Poisoned'], source: built.id('Ann'), placedBy: built.log.length - 1 }])
    const placedBy = bob!.tokens[0]!.placedBy
    const g = reduce('tb', [...built.log, { id: asEventId(built.log.length), audience: 'storyteller', kind: 'removeToken', placedBy }])
    expect(g.seats.find((s) => s.id === built.id('Bob'))?.tokens).toEqual([])
  })

  test('changing a character keeps the alignment and every reminder until they are edited', () => {
    const built = game()
      .seat('Ann', 'poisoner')
      .seat('Bob', 'monk')
      .seat('Cat', 'chef')
      .night(1, [token('Ann', 'poisoner/Poisoned', 'Cat'), token('Bob', 'monk/Safe', 'Ann'), setCharacter('Ann', 'imp')])
      .build()
    const ann = built.g.seats.find((s) => s.id === built.id('Ann'))
    const cat = built.g.seats.find((s) => s.id === built.id('Cat'))
    expect(ann?.character).toBe(asCharacterId('imp'))
    expect(ann?.alignment).toBe('evil')
    expect(ann?.tokens.map((t) => t.def)).toEqual([['monk', 'Safe']])
    expect(cat?.tokens.map((t) => t.def)).toEqual([['poisoner', 'Poisoned']])
  })

  test('a shown character is what the seat believes, and setting the character keeps it', () => {
    const built = game().seat('Ann', 'drunk', { shown: 'chef' }).night(1, [setCharacter('Ann', 'imp')]).build()
    expect(built.g.seats[0]?.shown).toBe(asCharacterId('chef'))
    expect(built.g.seats[0]?.character).toBe(asCharacterId('imp'))
  })
})
