import { asCharacterId, character } from '../../content'
import type { CharacterId, Team } from '../../content'
import { baseCounts } from '../../engine'
import { listed } from '../../store/scriptSheet'
import { drawAround, randomBag } from './randomBag'

const roles = (...ids: string[]) => ids.map(id => character(asCharacterId(id)))
const townsfolk = ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor']
const outsiders = ['butler', 'drunk', 'recluse', 'saint']
const countTeam = (bag: readonly CharacterId[], team: Team) => bag.filter(id => character(id).team === team).length
const rng = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}

test.each([['fanggu', 7, 1], ['vigormortis', 8, 0], ['vigormortis', 7, 0]] as const)(
  '%s adjusts Outsiders for %i players', (demon, players, expected) => {
    const bag = randomBag(roles(...townsfolk, ...outsiders, 'poisoner', demon), players, () => 0)!
    expect(bag).toHaveLength(players)
    expect(countTeam(bag, 'outsider')).toBe(expected)
    expect(countTeam(bag, 'demon')).toBe(1)
  },
)

test.each(['tb', 'bmr', 'snv'] as const)('%s shuffles respect setup counts across all supported table sizes', script => {
  const pool = listed(script, 'en')
  for (let count = 5; count <= 20; count++) {
    for (let seed = 0; seed < 25; seed++) {
      const bag = randomBag(pool, count, rng(seed))!
      expect(bag).toHaveLength(count)
      expect(new Set(bag).size).toBe(count)
      const has = (id: string) => bag.includes(asCharacterId(id))
      const base = baseCounts(Math.min(count, 15))!
      expect(countTeam(bag, 'minion')).toBe(base.minions)
      expect(countTeam(bag, 'demon')).toBe(1)
      expect(countTeam(bag, 'traveller')).toBe(Math.max(0, count - 15))
      const adjustment = (has('baron') ? 2 : 0) + (has('fanggu') ? 1 : 0) - (has('vigormortis') ? 1 : 0)
      const expected = base.outsiders + adjustment
      const possible = has('godfather') ? [expected - 1, expected + 1].filter(n => n >= 0) : [Math.max(0, expected)]
      expect(possible).toContain(countTeam(bag, 'outsider'))
      expect(countTeam(bag, 'townsfolk')).toBe(Math.min(count, 15) - base.minions - 1 - countTeam(bag, 'outsider'))
    }
  }
})

test('characters who stay bring the counts that go with them', () => {
  const pool = roles(...townsfolk, ...outsiders, 'poisoner', 'spy', 'scarletwoman', 'baron', 'imp')
  for (let seed = 1; seed <= 20; seed++) {
    const poisoned = drawAround([asCharacterId('chef'), asCharacterId('poisoner')], pool, 7, rng(seed))!
    expect(poisoned).toEqual(expect.arrayContaining(['chef', 'poisoner', 'imp']))
    expect(poisoned).toHaveLength(7)
    expect(countTeam(poisoned, 'outsider')).toBe(0)
    expect(countTeam(drawAround([asCharacterId('baron')], pool, 7, rng(seed))!, 'outsider')).toBe(2)
  }
})
