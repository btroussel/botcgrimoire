import { asCharacterId } from '../content'
import { game } from '../engine/testing/board'
import { evilLearnsTeam, firstNightReminders, firstNightTokens } from './firstNight'

it('reads the reminders a first-night step points at from the night sheet', () => {
  expect(firstNightReminders(asCharacterId('washerwoman'))).toEqual(['Townsfolk', 'Wrong'])
  expect(firstNightReminders(asCharacterId('fortuneteller'))).toEqual(['Red Herring'])
  // The Widow's Poisoned is chosen in the night; only the player marked KNOW is pointed at.
  expect(firstNightReminders(asCharacterId('widow'))).toEqual(['Know'])
  expect(firstNightReminders(asCharacterId('monk'))).toEqual([])
  expect(firstNightReminders(asCharacterId('imp'))).toEqual([])
})

it('lists the characters in play that need them, in first-night order', () => {
  const { g } = game().seat('A', 'fortuneteller').seat('B', 'monk').seat('C', 'washerwoman').seat('D', 'imp').build()
  expect(firstNightTokens(g)).toEqual([
    { character: 'washerwoman', reminders: ['Townsfolk', 'Wrong'] },
    { character: 'fortuneteller', reminders: ['Red Herring'] },
  ])
})

it('gives the Demon bluffs from seven players, Travellers not counted', () => {
  const six = game().seat('A', 'chef').seat('B', 'monk').seat('C', 'empath').seat('D', 'saint').seat('E', 'poisoner').seat('F', 'imp')
  expect(evilLearnsTeam(six.build().g)).toBe(false)
  expect(evilLearnsTeam(six.seat('G', 'thief').build().g)).toBe(false)
  expect(evilLearnsTeam(six.seat('H', 'soldier').build().g)).toBe(true)
})
