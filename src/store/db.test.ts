import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'

import {
  addPlayTime,
  closeDb,
  deleteGame,
  getDrafts,
  getGame,
  getSettings,
  putSettings,
  importGame,
  listGames,
  loadInitial,
  PURGE_AFTER_MS,
  purgeDeleted,
  putDraft,
  putGame,
  putGameOn,
  sameRecord,
} from './db'
import { asCharacterId } from '../content'
import { asSeatId } from '../engine'
import { InvalidSavedGame, newGame, serialize } from './saved'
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
  test('sameRecord matches JSON equality including absent vs undefined optional fields', () => {
    const start = newGame('tb', 1)
    const withUndefined = { ...start, dayTimer: undefined, draw: undefined, deletedAt: undefined } as unknown as SavedGame
    expect(sameRecord(start, withUndefined)).toBe(true)
    const different = edited(start, ['chef'], 1)
    expect(sameRecord(start, different)).toBe(false)
    // The reveal moves no other field, so it has to count by itself for a second window to follow it.
    expect(sameRecord(start, { ...start, revealed: [asSeatId('Ann')] })).toBe(false)
    expect(sameRecord({ ...start, revealed: [asSeatId('Ann')] }, { ...start, revealed: [asSeatId('Ann')] })).toBe(true)
  })

  test('a write lands while the stored copy is the one the window built on, and each landing moves that on', async () => {
    const start = newGame('tb', 1)
    await putGame(start)
    const first = edited(start, ['chef', 'monk', 'saint'], 2)
    expect(await putGameOn(first, start)).toEqual({ written: true })
    const second = edited(first, ['chef', 'monk', 'soldier'], 3)
    expect(await putGameOn(second, first)).toEqual({ written: true })
    expect(await getGame(start.id)).toEqual(second)
  })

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

  test('a game deleted in another window, or one this version cannot read, is left alone', async () => {
    const start = newGame('tb', 1)
    await putGame(start)
    await deleteGame(start.id)
    expect(await putGameOn(edited(start, ['chef', 'monk', 'saint'], 2), start)).toEqual({ written: false })
    expect(await getGame(start.id)).toBeUndefined()

    const newer = { ...newGame('tb', 1), version: start.version + 1 }
    await putGame(newer)
    expect(await putGameOn(edited({ ...newer, version: start.version }, ['chef', 'monk', 'saint'], 2), newer)).toEqual({ written: false })
    await expect(getGame(newer.id)).rejects.toThrow()
  })
})

describe('play time a closing page could not save', () => {
  test('joins the stored copy, another window\'s edit included, and is added once', async () => {
    const start = newGame('tb', 1)
    await putGame({ ...start, playTime: [{ start: 10, end: 40 }] })
    const other = edited({ ...start, playTime: [{ start: 10, end: 40 }] }, ['chef', 'monk', 'saint'], 45)
    await putGame(other)
    expect(await addPlayTime([{ id: start.id, start: 10, end: 70 }])).toEqual([start.id])
    expect(await getGame(start.id)).toEqual({ ...other, playTime: [{ start: 10, end: 70 }] })
    expect(await addPlayTime([{ id: start.id, start: 10, end: 70 }])).toEqual([])
    expect(await getGame(start.id)).toEqual({ ...other, playTime: [{ start: 10, end: 70 }] })
  })

  test('a game that is gone, or one this version cannot read, is skipped and the rest still get theirs', async () => {
    const gone = newGame('tb', 1)
    const newer = { ...newGame('tb', 1), version: gone.version + 1 }
    const kept = newGame('tb', 1)
    await putGame(newer)
    await putGame(kept)
    const span = { start: 10, end: 70 }
    expect(await addPlayTime([{ id: gone.id, ...span }, { id: newer.id, ...span }, { id: kept.id, ...span }])).toEqual([kept.id])
    expect((await getGame(kept.id))?.playTime).toEqual([span])
    expect(await getGame(gone.id)).toBeUndefined()
    await expect(getGame(newer.id)).rejects.toThrow()
  })
})

describe('games', () => {
  test('a game is written whole and read back', async () => {
    const game = newGame('tb', 1)
    await putGame(game)
    expect(await getGame(game.id)).toEqual(game)
  })

  test('the list is newest first and hides deleted games', async () => {
    const a = newGame('tb', 1)
    const b = { ...newGame('bmr', 2), updatedAt: 5 }
    await putGame(a)
    await putGame(b)
    expect((await listGames()).map((g) => g.id)).toEqual([b.id, a.id])
    await deleteGame(a.id)
    expect((await listGames()).map((g) => g.id)).toEqual([b.id])
    expect(await getGame(a.id)).toBeUndefined()
  })

  test('deletion removes the stored record', async () => {
    const a = newGame('tb', 1)
    await putGame(a)
    await deleteGame(a.id)
    await closeDb()
    expect(await getGame(a.id)).toBeUndefined()
    expect(await listGames()).toEqual([])
    await expect(deleteGame(a.id)).resolves.toBeUndefined()
  })

  test('legacy deleted records stay hidden and are purged after their original grace period', async () => {
    const a = newGame('tb', 1)
    await putGame(a)
    await putGame({ ...a, deletedAt: 100 })
    expect(await listGames()).toEqual([])
    expect(await purgeDeleted(100 + PURGE_AFTER_MS)).toBe(0)
    expect(await purgeDeleted(101 + PURGE_AFTER_MS)).toBe(1)
    expect(await getGame(a.id)).toBeUndefined()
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

  test('importing a game the database lacks writes it under its own id', async () => {
    const a = newGame('snv', 1)
    expect(await importGame(serialize(a))).toBe(a.id)
    expect(await getGame(a.id)).toEqual(a)
  })

  test('an exported backup can be imported after permanent deletion', async () => {
    const a = newGame('tb', 1)
    await putGame(a)
    const file = serialize(a)
    await deleteGame(a.id)
    expect(await importGame(file)).toBe(a.id)
    expect((await listGames()).map((g) => g.id)).toEqual([a.id])
  })

  test('a different game under a known id is kept beside it under a new id', async () => {
    const a = newGame('tb', 1)
    await putGame(a)
    const other = { ...a, updatedAt: 9, log: [{ id: 0, audience: 'storyteller', kind: 'phase', to: 'night', night: 1 }] }
    const id = await importGame(JSON.stringify(other))
    expect(id).not.toBe(a.id)
    expect(await getGame(a.id)).toEqual(a)
    expect(await getGame(id)).toEqual({ ...other, id })
  })

  test('a bad file is refused and writes nothing', async () => {
    await expect(importGame('nonsense')).rejects.toThrow(InvalidSavedGame)
    expect(await listGames()).toEqual([])
  })
})

test('the velvet preference survives closing and reopening the database', async () => {
  const settings = { locale: 'fr', boardColour: 'plum' } as const
  await putSettings(settings)
  await closeDb()
  expect(await getSettings()).toEqual(settings)
})

test('loadInitial reads settings, games and drafts in one pass and purges expired deletions', async () => {
  const active = newGame('tb', 10)
  const expired = { ...newGame('bmr', 1), deletedAt: 100 }
  await putSettings({ locale: 'fr', boardColour: 'forest' })
  await putGame(active)
  await putGame(expired)
  await putDraft('script', { draft: 's' })
  await putDraft('character', { draft: 'c' })

  const initial = await loadInitial(101 + PURGE_AFTER_MS)
  expect(initial.settings).toEqual({ locale: 'fr', boardColour: 'forest' })
  expect(initial.games.map((g) => g.id)).toEqual([active.id])
  expect(await getDrafts()).toEqual({ script: { draft: 's' }, character: { draft: 'c' } })
  // Allow background expired deletion transaction to complete.
  await new Promise((r) => setTimeout(r, 20))
  expect(await getGame(expired.id)).toBeUndefined()
})
