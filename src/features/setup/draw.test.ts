import { asCharacterId } from '../../content'
import { asEventId, reduce } from '../../engine'
import { game } from '../../engine/testing/board'
import type { Draw } from '../../store'
import { bagDisguises, chosenTokens, dealDraw, nextDrawer, outsideBag, refillBag, takeToken } from './draw'

const ids = (...names: string[]) => names.map(asCharacterId)
// Four seats, the third already given a character by hand.
const table = () => game().seat('Ann', '_empty').seat('Bob', '_empty').seat('Cat', 'chef').seat('Dan', '_empty').build()
const bag = (...characters: string[]): Draw => ({ tokens: ids(...characters).map(character => ({ character })) })

describe('the players draw from the bag', () => {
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
  test('a bag changed during the draw leaves the token a player took, and keeps the disguise chosen', () => {
    const { g, id } = table()
    const draw = takeToken(g, bag('imp', 'empath', 'monk'), id('Bob'), 1)!
    const roles = [{ id: asCharacterId('drunk'), team: 'outsider' as const }, ...ids('monk', 'empath', 'mayor').map(role => ({ id: role, team: 'townsfolk' as const }))]
    // Bob drew the Empath, so the Drunk can't be shown it.
    expect(bagDisguises(ids('drunk', 'imp'), roles, new Map(), outsideBag(g, draw))[0]!.choices).toEqual(ids('monk', 'mayor'))
    const kept = chosenTokens(new Map([[asCharacterId('drunk'), asCharacterId('mayor')]]))
    const refilled = refillBag(g, draw, ids('drunk', 'imp'), roles, kept)!
    expect(refilled.tokens.filter(token => token.seat)).toEqual([{ character: 'empath', seat: id('Bob') }])
    expect(refilled.tokens.filter(token => !token.seat)).toHaveLength(2)
    expect(refilled.tokens).toContainEqual({ character: 'drunk', shown: 'mayor', chosen: true })
  })
})
