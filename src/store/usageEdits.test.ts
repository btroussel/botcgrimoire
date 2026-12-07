import { asCharacterId } from '../content'
import type { CustomScript } from '../content'
import type { Payload } from '../engine'
import { asSeatId } from '../engine'
import { recordPlayTime } from './gameTiming'
import { newGame } from './saved'
import type { Session } from './session'
import { appendAll, openSession } from './session'
import { countUse, gameEnded, gameStarted } from './usage'
import { countEdits, usageScript } from './usageEdits'

vi.mock('./usage', () => ({ countUse: vi.fn(), gameStarted: vi.fn(), gameEnded: vi.fn(), usageCounting: () => true }))

beforeEach(() => vi.clearAllMocks())

const seat = (name: string, at: number, character: string): Payload =>
  ({ kind: 'addSeat', seat: asSeatId(name), name, at, character: asCharacterId(character), alignment: 'good' })
const table = (script: Session['game']['script'] = 'tb') => appendAll(openSession(newGame(script, 1000)), [
  seat('Alice', 0, 'imp'), seat('Bob', 1, 'washerwoman'), seat('Carol', 2, 'washerwoman'), seat('Dan', 3, 'mybrew1x2y'), seat('Eve', 4, '_empty'),
  { kind: 'addLoose', character: asCharacterId('doomsayer') },
], 1001)

// An edit as the store records it: appended, then counted against the session before it.
const record = (before: Session, payloads: readonly Payload[], at: number, dealt = false): Session => {
  const after = appendAll(before, payloads, at)
  countEdits(before, after, payloads, dealt)
  return after
}
const counted = () => vi.mocked(countUse).mock.calls

describe('the board counts', () => {
  test('each kind of edit once per batch, in its game', () => {
    const s = table()
    const id = s.game.id
    record(s, [{ kind: 'kill', seat: asSeatId('Bob'), cause: 'storyteller' }, { kind: 'kill', seat: asSeatId('Carol'), cause: 'storyteller' }], 2000)
    expect(counted()).toEqual([['board.kill', id]])
  })

  test('not what a gesture does on the way to another', () => {
    const s = record(table(), [{ kind: 'phase', to: 'night', night: 1 }, { kind: 'phase', to: 'day' }], 2000)
    vi.clearAllMocks()
    const nominated = record(s, [{ kind: 'nominate', by: asSeatId('Alice'), of: asSeatId('Bob') }], 2001)
    const opened = nominated.game.log.at(-1)!.id
    record(nominated, [
      { kind: 'setVoteTotal', nomination: opened, total: 4 },
      { kind: 'markForExecution', seat: asSeatId('Bob') },
      { kind: 'setGhostVote', seat: asSeatId('Carol'), available: false },
    ], 2002)
    record(nominated, [{ kind: 'execute', seat: asSeatId('Bob'), cause: 'vote' }, { kind: 'kill', seat: asSeatId('Bob'), cause: 'execution' }], 2003)
    expect(counted().map(([name]) => name)).toEqual(['day.nominate', 'day.voteTotal', 'day.execute'])
  })

  test('nothing for a batch that was not recorded, or with no game', () => {
    const s = table()
    countEdits(s, s, [{ kind: 'kill', seat: asSeatId('Bob'), cause: 'storyteller' }])
    countEdits(undefined, s, [{ kind: 'kill', seat: asSeatId('Bob'), cause: 'storyteller' }])
    expect(counted()).toEqual([])
  })

  test('no token the deal places', () => {
    record(table(), [{ kind: 'setCharacter', seat: asSeatId('Eve'), to: asCharacterId('chef') }, { kind: 'phase', to: 'night', night: 1 }], 2000, true)
    expect(counted().map(([name]) => name)).toEqual(['game.night'])
  })
})

describe('a game', () => {
  test('starts when it leaves setup, with its official characters only', () => {
    const s = table()
    const night = record(s, [{ kind: 'phase', to: 'night', night: 1 }], 2000)
    expect(gameStarted).toHaveBeenCalledTimes(1)
    expect(gameStarted).toHaveBeenCalledWith(s.game.id, { script: 'tb', seats: '5-7' }, ['imp', 'washerwoman', 'doomsayer'])
    record(night, [{ kind: 'phase', to: 'day' }], 2001)
    expect(gameStarted).toHaveBeenCalledTimes(1)
  })

  test('ends when its ending is recorded, with its last night, play time and winner', () => {
    let s = record(table(), [{ kind: 'phase', to: 'night', night: 1 }], 2000)
    s = record(s, [{ kind: 'phase', to: 'day' }, { kind: 'phase', to: 'night', night: 2 }], 3000)
    s = { ...s, game: recordPlayTime(s.game, 1000, 1000 + 75 * 60_000) }
    record(s, [{ kind: 'endGame', winner: 'evil' }], 1000 + 75 * 60_000)
    expect(gameEnded).toHaveBeenCalledWith(s.game.id, { script: 'tb', seats: '5-7', nights: '2', minutes: '60-90', winner: 'evil' })
  })

  test('with no winner recorded ends with none', () => {
    record(table(), [{ kind: 'endGame' }], 2000)
    expect(vi.mocked(gameEnded).mock.calls[0]?.[1]).toMatchObject({ winner: 'none', nights: '0' })
  })

  test('on a custom script is only custom', () => {
    const custom = { name: 'Alice and Bob', author: 'Alice', items: [] } as unknown as CustomScript
    expect(usageScript(custom)).toBe('custom')
    expect(usageScript('bmr')).toBe('bmr')
  })
})
