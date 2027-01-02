import { asCharacterId } from '../../content'
import { game, kill, token } from '../../engine/testing/board'
import { boardView } from './board'
import { spectatorSeats } from './spectator'
import type { TownInput } from './town'
import { townView } from './town'

const table = () =>
  game()
    .seat('Ann', 'imp')
    .seat('Bob', 'poisoner')
    .seat('Cat', 'drunk', { shown: 'empath' })
    .seat('Dan', 'chef')
    .seat('Eve', 'monk')

const input = (built: ReturnType<ReturnType<typeof table>['build']>, extra: Partial<TownInput> = {}): TownInput => ({
  board: built.g, log: built.log, seats: boardView(built.g, built.log, 'en').seats, revealed: [], bluffsRevealed: false, ballot: undefined,
  name: 'Trouble Brewing', colour: 'burgundy', played: { ms: 60_000, running: true }, timer: undefined, now: 1_000, ...extra,
})

describe('the town a shared game sends', () => {
  test('carries the spectators\' seats and the plaque, and no secret', () => {
    const built = table().night(1, [token('Bob', 'poisoner/Poisoned', 'Cat'), token('storyteller', 'note/', 'Dan', 'Saw the Imp'), kill('Eve'),
      () => ({ kind: 'setBluffs', characters: ['mayor', 'saint', 'slayer'].map(asCharacterId) })]).day().build()
    const view = townView(input(built))
    expect(view).toMatchObject({ name: 'Trouble Brewing', status: 'day', night: 1, played: { ms: 60_000, running: true } })
    expect(townView(input(built, { game: 'g1' })).game).toBe('g1')
    expect(view.seats).toEqual(spectatorSeats(built.g, built.log, boardView(built.g, built.log, 'en').seats, []))
    const text = JSON.stringify(view)
    for (const secret of ['imp', 'poisoner', 'drunk', 'empath', 'Poisoned', 'Saw the Imp', 'evil', 'mayor']) expect(text).not.toContain(secret)
  })

  test('keeps the Demon\'s bluffs until they are turned up after the ending', () => {
    const game = table().add(() => ({ kind: 'setBluffs', characters: ['mayor', 'saint', 'slayer'].map(asCharacterId) })).night(1)
    expect(townView(input(game.build(), { bluffsRevealed: true })).bluffs ?? []).toEqual([])
    const over = game.add(() => ({ kind: 'endGame', winner: 'good' })).build()
    expect(townView(input(over)).bluffs ?? []).toEqual([])
    expect(townView(input(over, { bluffsRevealed: true })).bluffs).toEqual(['mayor', 'saint', 'slayer'])
  })
})
