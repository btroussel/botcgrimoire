import { asCharacterId, character } from '../../content'
import { asEventId, playerIdentity, reduce } from '../../engine'
import { game } from '../../engine/testing/board'
import type { Draw } from '../../store'
import { bagDisguises, bagFor, chosenTokens, dealDraw, drawPlayer, fillBag, nextDrawer, recast, settledTokens, takeToken } from './draw'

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
    // This random source swaps the two tokens left, so Ann gets the second.
    expect(dealt.seats.map(seat => seat.character)).toEqual(['monk', 'imp', 'chef', 'empath'])
  })

  test('a Drunk and a Lunatic draw the character they believe in, and the deal keeps the secret', () => {
    const { g, id, log } = game('bmr').seat('Ann', '_empty').seat('Bob', '_empty').seat('Cat', '_empty').build()
    const pool = ids('drunk', 'lunatic', 'chef', 'monk', 'zombuul').map(role => ({ id: role, team: character(role).team }))
    let draw = fillBag(ids('chef', 'drunk', 'lunatic'), pool, () => 0)!
    for (const name of ['Ann', 'Bob', 'Cat']) {
      draw = takeToken(g, draw, id(name), draw.tokens.findIndex(token => !token.seat))!
    }
    const drawn = g.seats.map(seat => {
      const seen = drawPlayer(g, draw, seat.id, 'en')
      expect(JSON.stringify(seen)).not.toMatch(/drunk|lunatic/i)
      return seen && 'character' in seen ? { character: seen.character, alignment: seen.alignment } : undefined
    })
    expect(drawn.map(each => `${each?.character} ${each?.alignment}`).sort()).toEqual(['chef good', 'monk good', 'zombuul evil'])
    const board = reduce(g.script, [...log, ...dealDraw(g, draw).map((event, i) => ({ ...event, id: asEventId(log.length + i), audience: 'storyteller' as const, manual: true as const }))])
    // A card or a shared town still tells each player what they drew.
    expect(board.seats.map(seat => playerIdentity(board, seat.id))).toEqual(drawn)
    // Only the Storyteller's board says who they are.
    expect(board.seats.flatMap(seat => seat.tokens.map(token => token.def[1]))).toEqual(['Is The Drunk'])
    expect(board.seats.map(seat => seat.character)).toContain('lunatic')
  })

  const roles = [{ id: asCharacterId('drunk'), team: 'outsider' as const }, ...ids('monk', 'empath', 'mayor', 'chef').map(role => ({ id: role, team: 'townsfolk' as const }))]

  test('characters picked again leave the players who still have theirs, and keep the disguise chosen', () => {
    const { g, id } = table()
    const draw = takeToken(g, bag('imp', 'empath', 'monk'), id('Bob'), 1)!
    const cast = ids('chef', 'empath', 'drunk', 'imp')
    // Bob drew the Empath and Cat sits as the Chef, so the Drunk can't be shown either.
    expect(bagDisguises(cast, roles, new Map(), settledTokens(g, draw))[0]!.choices).toEqual(ids('monk', 'mayor'))
    const next = recast(g, draw, cast, roles, chosenTokens(new Map([[asCharacterId('drunk'), asCharacterId('mayor')]])))
    expect(next.events).toEqual([])
    expect(next.draw!.tokens).toHaveLength(3)
    expect(next.draw!.tokens).toContainEqual({ character: 'empath', seat: id('Bob') })
    expect(next.draw!.tokens).toContainEqual({ character: 'drunk', shown: 'mayor', chosen: true })
  })

  test('a character taken out of the game leaves its seat empty and its place in the bag', () => {
    const { g, id } = table()
    const draw = takeToken(g, bag('imp', 'empath', 'monk'), id('Bob'), 1)!
    const next = recast(g, draw, ids('mayor', 'imp', 'monk', 'monk'), roles)
    expect(next.events).toEqual([{ kind: 'setCharacter', seat: id('Cat'), to: '_empty', alignment: 'good' }])
    expect(next.draw!.tokens.map(token => token.character).sort()).toEqual(['imp', 'mayor', 'monk', 'monk'])
    expect(next.draw!.tokens.some(token => token.seat)).toBe(false)
  })

  test('one character swapped on a full table goes straight to the seat it frees', () => {
    const { g, id } = game().seat('Ann', 'chef').seat('Bob', 'imp').build()
    const next = recast(g, undefined, ids('imp', 'monk'), roles)
    expect(next.draw).toBeUndefined()
    expect(next.events.at(-1)).toEqual({ kind: 'setCharacter', seat: id('Ann'), to: 'monk', alignment: 'good' })
    expect(next.events.some(event => 'seat' in event && event.seat === id('Bob'))).toBe(false)
  })

  test('a character put on a seat by hand takes the place of a token from the bag', () => {
    const { g } = table()
    const left = (...characters: string[]) => bagFor(g, bag(...characters))!.tokens.map(token => token.character)
    expect(left('imp', 'empath', 'chef', 'monk')).toEqual(['imp', 'empath', 'monk'])
    // The bag held no Chef, so another Townsfolk makes room and the Demon stays.
    expect(left('imp', 'empath', 'monk', 'poisoner')).toEqual(['imp', 'monk', 'poisoner'])
    // Each seat takes one token at most, so the Poisoner seated beside the Chef takes the other Minion's.
    const both = game().seat('Ann', 'chef').seat('Bob', 'poisoner').seat('Cat', '_empty').seat('Dan', '_empty').build().g
    expect(bagFor(both, bag('chef', 'monk', 'spy', 'imp'))!.tokens.map(token => token.character)).toEqual(['monk', 'imp'])
    // A second Chef meant for the bag stays, since the bag has a place for each of its tokens.
    expect(left('chef', 'imp', 'empath')).toHaveLength(3)
  })

  test('the Demon stays in a bag that holds more tokens than the seats left', () => {
    const seats = (...characters: string[]) => characters.reduce((b, character, i) => b.seat(`P${i}`, character), game()).build().g
    const left = (g: ReturnType<typeof seats>, ...characters: string[]) => bagFor(g, bag(...characters))!.tokens.map(token => token.character)
    // A seat removed before the deal.
    expect(left(seats('_empty', '_empty', '_empty', '_empty'), 'imp', 'chef', 'monk', 'poisoner', 'mayor')).toEqual(['imp', 'monk', 'poisoner', 'mayor'])
    // The Mayor and the Chef seated, with one Townsfolk in the bag.
    expect(left(seats('mayor', 'chef', '_empty', '_empty', '_empty', '_empty'), 'imp', 'chef', 'drunk', 'recluse', 'saint', 'baron'))
      .toEqual(['imp', 'recluse', 'saint', 'baron'])
    // The Marionette has no token in the bag, so the Poisoner stays.
    expect(left(seats('marionette', '_empty', '_empty', '_empty'), 'poisoner', 'chef', 'monk', 'imp')).toEqual(['poisoner', 'monk', 'imp'])
  })

  test('a Traveller already seated keeps the seat whatever is picked again', () => {
    const { g, id } = game().seat('Ann', '_empty').seat('Bob', 'beggar').build()
    expect(settledTokens(g, undefined)).toEqual([])
    expect(recast(g, undefined, ids('imp')).events).toEqual([{ kind: 'setCharacter', seat: id('Ann'), to: 'imp', alignment: 'evil' }])
  })
})
