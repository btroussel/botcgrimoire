import { asCharacterId } from '../../content'
import { asEventId, reduce } from '../../engine'
import { game } from '../../engine/testing/board'
import type { Draw } from '../../store'
import { dealDraw, everyoneDrew, nextDrawer, takeToken } from './draw'

const ids = (...names: string[]) => names.map(asCharacterId)
// Four seats, the third already given a character by hand.
const table = () => game().seat('Ann', '_empty').seat('Bob', '_empty').seat('Cat', 'chef').seat('Dan', '_empty').build()
const bag = (...characters: string[]): Draw => ({ tokens: ids(...characters).map(character => ({ character })) })

describe('the players draw from the bag', () => {

  test('everyone has seen their token only once each seat drew one', () => {
    const { g, id } = game().seat('Ann', '_empty').seat('Bob', '_empty').build()
    const first = takeToken(g, bag('imp', 'empath'), id('Ann'), 1)!
    expect(everyoneDrew(g, first)).toBe(false)
    expect(everyoneDrew(g, takeToken(g, first, id('Bob'), 0)!)).toBe(true)
  })

  test('a taken token cannot be taken again, and a player takes one at most', () => {
    const { g, id } = table()
    const first = takeToken(g, bag('imp', 'empath', 'monk'), id('Ann'), 1)!
    expect(first.tokens.map(token => token.seat)).toEqual([undefined, id('Ann'), undefined])
    expect(nextDrawer(g, first)).toBe(id('Bob'))
    expect(takeToken(g, first, id('Bob'), 1)).toBeUndefined()
    expect(takeToken(g, first, id('Ann'), 0)).toBeUndefined()
    expect(takeToken(g, first, id('Cat'), 0)).toBeUndefined()
    expect(takeToken(g, first, id('Bob'), 5)).toBeUndefined()
  })

  test('the deal gives each player their token and the rest at random to the other empty seats', () => {
    const { g, id, log } = table()
    let draw = bag('imp', 'empath', 'monk')
    draw = takeToken(g, draw, id('Bob'), 0)!
    const events = dealDraw(g, draw, () => 0)
    expect(events).toHaveLength(3)
    expect(events).toContainEqual({ kind: 'setCharacter', seat: id('Bob'), to: 'imp', alignment: 'evil' })
    const dealt = reduce(g.script, [...log, ...events.map((event, i) => ({ ...event, id: asEventId(log.length + i), audience: 'storyteller' as const, manual: true as const }))])
    expect(dealt.seats.map(seat => seat.character).sort()).toEqual(['chef', 'empath', 'imp', 'monk'])
    expect(dealt.seats.find(seat => seat.id === id('Cat'))?.character).toBe('chef')
  })
})
