import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'

import {
  closeDb,
  deleteGame,
  getGame,
  importGame,
  listGames,
  loadInitial,
  putGame,
  putGameOn,
} from './db'
import { asCharacterId } from '../content'
import { InvalidSavedGame, newGame, SAVED_VERSION, serialize } from './saved'
import type { SavedGame } from './saved'
import { append, openSession } from './session'

beforeEach(async () => {
  await closeDb()
  indexedDB = new IDBFactory()
})

// One more bluff choice on a game: a board edit that grows the log by one event.
const edited = (game: SavedGame, characters: readonly string[], now: number): SavedGame =>
  append(openSession(game), { kind: 'setBluffs', characters: characters.map(asCharacterId) }, now).game

describe('two windows writing one game', () => {

  test('a window that built on an older copy writes nothing and gets the stored copy back', async () => {
    const start = newGame('tb', 1)
    await putGame(start)
    // Window A records bluffs and a timer; window B, still on the start, records others.
    const timer = { durationMs: 120_000, remainingMs: 90_000, pauseOnNomination: true, nominationPaused: false }
    const a = { ...edited(start, ['chef', 'monk', 'saint'], 2), dayTimer: timer }
    expect(await putGameOn(a, start)).toEqual({ written: true })
    const b = edited(start, ['chef', 'monk', 'soldier'], 3)
    expect(await putGameOn(b, start)).toEqual({ written: false, stored: a })
    expect(await getGame(start.id)).toEqual(a)
  })

  test('a window left open never brings back a deleted game, nor writes over one from a newer app', async () => {
    const start = newGame('tb', 1)
    await putGame(start)
    await deleteGame(start.id)
    expect(await putGameOn(edited(start, ['chef'], 2), start)).toEqual({ written: false })
    expect(await listGames()).toEqual([])
    const newer = { ...start, version: SAVED_VERSION + 1 }
    await putGame(newer)
    expect(await putGameOn(edited(start, ['chef'], 3), start)).toEqual({ written: false })
    await putGame(start)
    expect(await putGameOn(newer, start)).toEqual({ written: true })
  })
})

describe('games', () => {
  test('a game is written whole and read back', async () => {
    const game = newGame('tb', 1)
    await putGame(game)
    expect(await getGame(game.id)).toEqual(game)
  })
})

describe('import', () => {
  test('a saved game file imports as the same game, once', async () => {
    const a = newGame('tb', 1)
    await putGame(a)
    const file = serialize(a)
    expect(await importGame(file)).toBe(a.id)
    expect(await importGame(file)).toBe(a.id)
    expect((await listGames()).length).toBe(1)
  })

  test('an aborted import leaves the existing copy intact and can be retried', async () => {
    const start = newGame('tb', 1)
    await putGame(start)
    const backup = serialize(edited(start, ['chef'], 2))
    const commit = vi.spyOn(IDBTransaction.prototype, 'commit').mockImplementationOnce(function (this: IDBTransaction) {
      this.abort()
    })
    try {
      await expect(importGame(backup)).rejects.toBeDefined()
    } finally {
      commit.mockRestore()
    }
    expect(await listGames()).toEqual([start])
    expect(await importGame(backup)).not.toBe(start.id)
  })

  test.each([
    { kind: 'renameSeat', seat: 's1', manual: true },
    { kind: 'renameSeat', seat: 's1', name: 7 },
    { kind: 'addSeat', seat: 's1' },
    { kind: 'placeToken', seat: 's1', token: null },
    { kind: 'info', to: ['s1'], told: { kind: 'characters' } },
    { kind: 'grant', seat: 's1', source: 'self' },
    { kind: 'addLoose' },
    { kind: 'phase', to: 'unknown' },
    { kind: 'unknown' },
  ])('refuses a broken $kind before it can reach History', async event => {
    const game = { ...newGame('tb', 1), log: [{ id: 0, audience: 'storyteller', ...event }] }
    await expect(importGame(JSON.stringify(game))).rejects.toThrow(InvalidSavedGame)
    // An earlier build may already have saved the bad row. Keep the rest readable.
    await putGame(game as unknown as SavedGame)
    const healthy = newGame('tb', 2)
    await putGame(healthy)
    expect((await loadInitial(3)).games).toEqual([healthy])
    await expect(getGame(game.id)).rejects.toThrow(InvalidSavedGame)
  })

  test('a bad file is refused and writes nothing', async () => {
    await expect(importGame('nonsense')).rejects.toThrow(InvalidSavedGame)
    expect(await listGames()).toEqual([])
  })
})
