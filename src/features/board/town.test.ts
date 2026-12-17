import type { CustomScript } from '../../content'
import { asCharacterId, emptySeat } from '../../content'
import type { Event, Payload, SeatId } from '../../engine'
import { reduce } from '../../engine'
import type { TownSeen } from '../../store/town'
import { addTraveller, game, kill, token } from '../../engine/testing/board'
import { boardView } from './board'
import { playerTokens, spectatorSeats } from './spectator'
import type { TownInput } from './town'
import { followTown, forGame, receivedScript, receivedView, recorded, seenOf, sharedScript, townView, withOwnToken } from './town'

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
    expect(townView(input(built, { game: 'g1' })).game).toBe('g1')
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

describe('a player\'s own grimoire', () => {
  type Built = ReturnType<ReturnType<typeof table>['build']>
  const seen = (built: Built, holds?: string, extra: Partial<TownInput> = {}) => {
    const seats = boardView(built.g, built.log, 'en').seats
    const own = holds ? playerTokens(built.g, built.log, seats, extra.revealed ?? []).get(built.id(holds)) : undefined
    return seenOf(townView(input(built, extra)), own)
  }
  // The player's log, after the town as seen before and now.
  const follow = (log: readonly Event[], before: TownSeen | undefined, after: TownSeen) => recorded(log, followTown(reduce('tb', log), before, after))
  const mine = (log: readonly Event[]) => reduce('tb', log)
  const add = (log: readonly Event[], ...payloads: readonly Payload[]) => recorded(log, payloads, 1)
  const rename = (who: string, name: string) => (id: (name: string) => SeatId): Payload => ({ kind: 'renameSeat', seat: id(who), name })

  test('starts as the town: its seats by name, blank but for the player\'s own token, at the town\'s moment', () => {
    const built = table().night(1).day().build()
    const cat = built.id('Cat')
    const board = mine(follow([], undefined, seen(built, 'Cat')))
    expect(board.seats.map(seat => [seat.id, seat.name, seat.character, seat.alignment, seat.alive]))
      .toEqual(built.g.seats.map(seat => [seat.id, seat.name, seat.id === cat ? 'empath' : emptySeat, 'good', true]))
    expect(board.clock).toEqual({ night: 1, phase: 'day' })
    expect(board.days).toHaveLength(1)
    expect(followTown(board, seen(built, 'Cat'), seen(built, 'Cat'))).toEqual([])
  })

  test('keeps what the player put down, and takes from the town only what the Storyteller changed', () => {
    const start = table().night(1)
    const first = seen(start.build(), 'Cat')
    const seat = start.build().id
    let log = follow([], undefined, first)
    log = add(log, { kind: 'setCharacter', seat: seat('Ann'), to: asCharacterId('imp') }, { kind: 'setAlignment', seat: seat('Ann'), to: 'evil' },
      { kind: 'placeToken', seat: seat('Bob'), token: [asCharacterId('monk'), 'Safe'] }, { kind: 'kill', seat: seat('Dan'), cause: 'storyteller' },
      { kind: 'renameSeat', seat: seat('Eve'), name: 'Evie' })
    const later = start.day([kill('Ann', 'storyteller'), rename('Bob', 'Bobby'), id => ({ kind: 'setShown', seat: id('Cat'), to: asCharacterId('chef') })]).build()
    const board = mine(follow(log, first, seen(later, 'Cat')))
    const at = (name: string) => board.seats.find(each => each.id === seat(name))
    expect(at('Ann')).toMatchObject({ character: 'imp', alignment: 'evil', alive: false })
    expect(at('Bob')).toMatchObject({ name: 'Bobby', tokens: [{ def: ['monk', 'Safe'] }] })
    expect(at('Cat')).toMatchObject({ character: 'chef', alignment: 'good' })
    expect(at('Dan')).toMatchObject({ alive: false })
    expect(at('Eve')).toMatchObject({ name: 'Evie' })
    expect(board.clock).toEqual({ night: 1, phase: 'day' })
  })

  test('follows the seats the Storyteller adds, takes away and moves, with the reminders on them', () => {
    const start = table().night(1)
    const first = seen(start.build())
    const seat = start.build().id
    const log = add(follow([], undefined, first), { kind: 'placeToken', seat: seat('Ann'), token: [asCharacterId('monk'), 'Safe'] })
    const later = start.add(addTraveller('Gus', 'gunslinger', 2, 'evil'), id => ({ kind: 'removeSeat', seat: id('Eve') }),
      id => ({ kind: 'moveSeat', seat: id('Ann'), to: 3 })).build()
    const board = mine(follow(log, first, seen(later)))
    expect(board.seats.map(each => each.name)).toEqual(later.g.seats.map(each => each.name))
    expect(board.seats.find(each => each.name === 'Ann')?.tokens).toHaveLength(1)
    // A Traveller sits face up for the whole table.
    expect(board.seats.find(each => each.name === 'Gus')?.character).toBe('gunslinger')
  })

  test('turns up what the table sees, and spends a ghost vote when the town does', () => {
    const start = table().night(1, [kill('Eve')])
    const first = seen(start.build())
    const later = start.day([id => ({ kind: 'setGhostVote', seat: id('Eve'), available: false })]).add(() => ended).build()
    const board = mine(follow(follow([], undefined, first), first, seen(later, undefined, { revealed: [later.id('Ann')] })))
    expect(board.seats.find(each => each.id === later.id('Ann'))).toMatchObject({ character: 'imp', alignment: 'evil' })
    expect(board.seats.find(each => each.id === later.id('Eve'))).toMatchObject({ alive: false, ghostVote: false })
  })

  test('gives a screen that missed a night that night before the day after it', () => {
    const start = table().night(1)
    const first = seen(start.build())
    const log = follow([], undefined, first)
    const missed = followTown(mine(log), first, seen(start.day().night(2).day().build()))
    expect(missed).toEqual([{ kind: 'phase', to: 'night', night: 2 }, { kind: 'phase', to: 'day', night: 2 }])
    expect(mine(recorded(log, missed)).clock).toEqual({ night: 2, phase: 'day' })
  })

  test('starts clean when the town moves on to the game played after it', () => {
    const notes = { log: follow([], undefined, seen(table().build())), seen: seen(table().build()), game: 'g1' }
    expect(forGame(notes, 'g1')).toBe(notes)
    expect(forGame(notes, undefined)).toBe(notes)
    expect(forGame(notes, 'g2')).toEqual({ log: [], game: 'g2' })
    // Kept before views named their game: the first game it sees is its own.
    const { game: _none, ...older } = notes
    expect(forGame(older, 'g1')).toEqual({ ...older, game: 'g1' })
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
