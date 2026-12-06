import type { CustomScript } from '../../content'
import type { Payload } from '../../engine'
import { asSeatId } from '../../engine'
import { addTraveller, game, kill, token } from '../../engine/testing/board'
import { boardView } from './board'
import { playerTokens, spectatorSeats } from './spectator'
import type { TownInput } from './town'
import { noteIndex, receivedScript, receivedView, sharedScript, townView, withNotes, withOwnToken } from './town'

const table = () =>
  game()
    .seat('Ann', 'imp')
    .seat('Bob', 'poisoner')
    .seat('Cat', 'drunk', { shown: 'empath' })
    .seat('Dan', 'chef')
    .seat('Eve', 'monk')

const ended = { kind: 'endGame', winner: 'good' } as Payload
const timer = { durationMs: 300_000, remainingMs: 120_000, pauseOnNomination: false, nominationPaused: false }

const input = (built: ReturnType<ReturnType<typeof table>['build']>, extra: Partial<TownInput> = {}): TownInput => ({
  board: built.g, log: built.log, seats: boardView(built.g, built.log, 'en').seats, revealed: [], bluffsRevealed: false, ballot: undefined,
  name: 'Trouble Brewing', colour: 'burgundy', played: { ms: 60_000, running: true }, timer: undefined, now: 1_000, ...extra,
})

describe('the town a shared game sends', () => {
  test('carries the spectators\' seats and the plaque, and no secret', () => {
    const built = table().night(1, [token('Bob', 'poisoner/Poisoned', 'Cat'), token('storyteller', 'note/', 'Dan', 'Saw the Imp'), kill('Eve')]).day().build()
    const view = townView(input(built))
    expect(view).toMatchObject({ name: 'Trouble Brewing', status: 'day', night: 1, played: { ms: 60_000, running: true } })
    expect(view.seats).toEqual(spectatorSeats(built.g, built.log, boardView(built.g, built.log, 'en').seats, []))
    const text = JSON.stringify(view)
    for (const secret of ['imp', 'poisoner', 'drunk', 'empath', 'Poisoned', 'Saw the Imp', 'evil']) expect(text).not.toContain(secret)
  })

  test('reads the day\'s timer by day alone, running or paused', () => {
    const day = table().night(1).day().build()
    expect(townView(input(day, { timer })).timer).toEqual({ ms: 120_000, running: false })
    expect(townView(input(day, { timer: { ...timer, deadline: 31_000 } })).timer).toEqual({ ms: 30_000, running: true })
    expect(townView(input(table().night(1).build(), { timer })).timer).toBeUndefined()
  })

  test('keeps the bluffs face down where a game has them, until the Storyteller turns them up after the ending', () => {
    const bluffs = { kind: 'setBluffs', characters: ['mayor', 'saint', 'soldier'] } as unknown as Payload
    const seven = () => table().seat('Fay', 'mayor').seat('Gil', 'virgin')
    expect(townView(input(table().add(() => bluffs).build())).bluffs).toBeUndefined()
    const playing = seven().add(() => bluffs).night(1).build()
    expect(townView(input(playing)).bluffs).toEqual([])
    expect(townView(input(playing, { bluffsRevealed: true })).bluffs).toEqual([])
    expect(JSON.stringify(townView(input(playing)))).not.toContain('saint')
    const over = seven().add(() => bluffs).night(1).add(() => ended).build()
    expect(townView(input(over)).bluffs).toEqual([])
    expect(townView(input(over, { bluffsRevealed: true })).bluffs).toEqual(['mayor', 'saint', 'soldier'])
    // A small game the Storyteller gave bluffs to anyway shows them once turned up.
    const small = table().add(() => bluffs).add(() => ended).build()
    expect(townView(input(small, { bluffsRevealed: true })).bluffs).toEqual(['mayor', 'saint', 'soldier'])
  })

  test('after the ending shows the winner and keeps the phase the game ended in', () => {
    const built = table().night(1).day().add(() => ended).build()
    expect(townView(input(built))).toMatchObject({ status: 'day', winner: 'good' })
  })
})

describe('each player\'s own token', () => {
  test('is the token their own view turns up, for every seat with something to show', () => {
    const built = table().night(1, [token('Bob', 'poisoner/Poisoned', 'Cat'), addTraveller('Gus', 'gunslinger', 5, 'evil')]).build()
    const seats = boardView(built.g, built.log, 'en').seats
    const owns = playerTokens(built.g, built.log, seats, [])
    expect(owns.size).toBe(6)
    for (const [seat, own] of owns) expect(own).toEqual(spectatorSeats(built.g, built.log, seats, [], seat).find(each => each.id === seat))
    // The Drunk gets the character they were shown, and the town with it is theirs alone.
    expect(owns.get(built.id('Cat'))).toMatchObject({ character: 'empath', faceDown: false })
    const town = spectatorSeats(built.g, built.log, seats, [])
    expect(withOwnToken(town, owns.get(built.id('Cat')))).toEqual(spectatorSeats(built.g, built.log, seats, [], built.id('Cat')))
  })

  test('is not sent for a seat turned up for everyone after the ending', () => {
    const built = table().night(1).add(() => ended).build()
    const owns = playerTokens(built.g, built.log, boardView(built.g, built.log, 'en').seats, [built.id('Cat')])
    expect(owns.has(built.id('Cat'))).toBe(false)
    expect(owns.has(built.id('Ann'))).toBe(true)
  })
})

describe('a player\'s notes', () => {
  const words = { name: (id: string) => id.toUpperCase(), reminder: (name: string) => `~${name}` }

  test('draw a guess on a face-down seat on its team\'s side or the one given it, and reminders as chips a tap takes back', () => {
    const built = table().night(1).build()
    const town = spectatorSeats(built.g, built.log, boardView(built.g, built.log, 'en').seats, [])
    const ann = built.id('Ann')
    const bob = built.id('Bob')
    const seats = withNotes(town, { [ann]: { character: 'imp', reminders: ['monk/Safe', 'poisoner/Poisoned', 'monk/Safe'] },
      [bob]: { character: 'chef', alignment: 'evil' } }, undefined, words)
    expect(seats.find(seat => seat.id === ann)).toMatchObject({ character: 'imp', characterName: 'IMP', faceDown: false, alignment: 'evil',
      chips: [{ key: 'note/0/monk/Safe', label: '~Safe', character: 'monk', own: true }, { key: 'note/1/poisoner/Poisoned', label: '~Poisoned', own: true },
        { key: 'note/2/monk/Safe', own: true }] })
    expect(seats.find(seat => seat.id === ann)?.veiled).toBeUndefined()
    expect(seats.find(seat => seat.id === bob)).toMatchObject({ character: 'chef', alignment: 'evil' })
    expect(seats.filter(seat => seat.id !== ann && seat.id !== bob)).toEqual(town.filter(seat => seat.id !== ann && seat.id !== bob))
    expect(noteIndex('note/2/monk/Safe')).toBe(2)
    expect(noteIndex('poisoner/Poisoned')).toBeUndefined()
  })

  test('never cover a player\'s own token or one the table can see, but still add the reminders', () => {
    const built = table().night(1, [addTraveller('Gus', 'gunslinger', 5, 'evil')]).build()
    const seats = boardView(built.g, built.log, 'en').seats
    const cat = built.id('Cat')
    const gus = built.id('Gus')
    const mine = spectatorSeats(built.g, built.log, seats, [], cat)
    const noted = withNotes(mine, { [cat]: { character: 'imp', alignment: 'evil', reminders: ['empath/Safe'] }, [gus]: { character: 'imp' } }, cat, words)
    expect(noted.find(seat => seat.id === cat)).toMatchObject({ character: 'empath', alignment: 'good', chips: [{ key: 'note/0/empath/Safe', label: '~Safe' }] })
    expect(noted.find(seat => seat.id === gus)).toEqual(mine.find(seat => seat.id === gus))
    expect(withNotes(mine, { [asSeatId('nobody')]: { reminders: ['monk/Safe'] } }, cat, words)).toEqual(mine)
  })
})

describe('what a screen reads off the relay', () => {
  test('a script comes back as it went, and anything else is dropped', () => {
    expect(receivedScript(sharedScript('bmr'))).toBe('bmr')
    const custom: CustomScript = { kind: 'custom', name: 'Small', items: [{ id: '_meta', name: 'Small' }, 'washerwoman', 'imp',
      { id: 'bakerab12', name: 'Baker', team: 'outsider', ability: 'You bake.' }] }
    expect(receivedScript(sharedScript(custom))).toEqual(custom)
    for (const junk of ['xyz', 3, null, {}, [{ id: 'imp' }]]) expect(receivedScript(junk)).toBeUndefined()
  })

  test('a view is drawn only when it has the shape of one', () => {
    const view = townView(input(table().night(1).build()))
    expect(receivedView(JSON.parse(JSON.stringify(view)))).toEqual(view)
    for (const junk of [null, 'town', { ...view, seats: 'none' }, { ...view, status: 'dusk' }, { ...view, seats: [{ id: 'a' }] }, { ...view, played: 5 }, { ...view, bluffs: 'imp' }, { ...view, bluffs: [3] }])
      expect(receivedView(junk)).toBeUndefined()
  })
})
