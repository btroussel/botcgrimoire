import { recordPlayTime } from './gameTiming'
import type { GameId, SavedGame } from './saved'
import { deserialize, migrate, mintGameId, SAVED_VERSION } from './saved'
import { askPersistence, done, openDb, request } from './database'

// How long an older version kept a deleted game before purging it.
export const PURGE_AFTER_MS = 30 * 24 * 60 * 60 * 1000

// Zero-allocation structural comparison matching JSON.stringify semantics: undefined own properties
// equal absent properties, and arrays check from the tail where logs and play-time spans diverge.
export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = a.length - 1; i >= 0; i--) {
      if (!sameValue(a[i], b[i])) return false
    }
    return true
  }
  if (Array.isArray(b)) return false
  const ao = a as Record<string, unknown>
  const bo = b as Record<string, unknown>
  for (const key in ao) {
    if (!Object.prototype.hasOwnProperty.call(ao, key)) continue
    const av = ao[key]
    if (av === undefined) {
      if (bo[key] !== undefined) return false
    } else if (!sameValue(av, bo[key])) {
      return false
    }
  }
  for (const key in bo) {
    if (!Object.prototype.hasOwnProperty.call(bo, key)) continue
    if (bo[key] !== undefined && ao[key] === undefined) return false
  }
  return true
}

const sameGameIgnoringDeleted = (a: SavedGame, b: SavedGame): boolean =>
  a === b || (
    a.id === b.id
    && a.version === b.version
    && a.mode === b.mode
    && a.createdAt === b.createdAt
    && a.updatedAt === b.updatedAt
    && a.log.length === b.log.length
    && a.playTime.length === b.playTime.length
    && sameValue(a.revealed, b.revealed)
    && a.bluffsRevealed === b.bluffsRevealed
    && sameValue(a.content, b.content)
    && sameValue(a.dayTimer, b.dayTimer)
    && sameValue(a.draw, b.draw)
    && sameValue(a.playTime, b.playTime)
    && sameValue(a.log, b.log)
    && sameValue(a.script, b.script)
  )

// Whole records, as the database returns them: compared once per write without stringifying
// embedded scripts or art. Cheap fields and tails go first, since differing copies diverge there.
export const sameRecord = (a: SavedGame, b: SavedGame): boolean =>
  a === b || (a.deletedAt === b.deletedAt && sameGameIgnoringDeleted(a, b))

export const putGame = async (game: SavedGame): Promise<void> => {
  const db = await openDb()
  const tx = db.transaction('games', 'readwrite')
  tx.objectStore('games').put(game)
  tx.commit()
  await done(tx)
  askPersistence()
}

// A window's write of a game it holds, made against `base`, the stored copy its screen was built
// on. Inside one transaction: while the stored copy is still `base`, `game` is put. When another
// window wrote since, nothing is written and the stored copy comes back for the window to show,
// since `game` carries what that window saw. A deleted game, or one this version cannot read, is
// left alone and comes back as undefined.
export const putGameOn = async (game: SavedGame, base: SavedGame): Promise<{ readonly written: true } | { readonly written: false; readonly stored?: SavedGame }> => {
  const db = await openDb()
  const tx = db.transaction('games', 'readwrite')
  const store = tx.objectStore('games')
  let outcome: { readonly written: true } | { readonly written: false; readonly stored?: SavedGame } = { written: false }
  // The put is made from the read's own callback, inside the same transaction, so no other
  // window's write can fall between the comparison and the write. The commit follows it there:
  // a closing page still has to be around for the read's answer, but not for the put's.
  const read = store.get(game.id)
  read.onsuccess = () => {
    const raw: unknown = read.result
    if (raw === undefined) return
    // `base` is already validated at SAVED_VERSION. Matching the raw copy directly avoids
    // re-validating every event on the common path where no other window wrote since.
    if (
      typeof raw === 'object' && raw !== null
      && (raw as { version?: unknown }).version === SAVED_VERSION
      && base.version === SAVED_VERSION
      && Array.isArray((raw as SavedGame).log) && Array.isArray((raw as SavedGame).playTime)
      && sameRecord(raw as SavedGame, base)
    ) {
      store.put(game)
      tx.commit()
      outcome = { written: true }
      return
    }
    let stored: SavedGame
    try { stored = migrate(raw) } catch { return }
    if (sameRecord(stored, base)) {
      store.put(game)
      tx.commit()
      outcome = { written: true }
    } else outcome = { written: false, stored }
  }
  await done(tx)
  if (outcome.written) askPersistence()
  return outcome
}

// Play time a closing page could not save, added to the stored copy of each game inside one
// transaction: the span joins whatever any window saved since, and nothing is written from an
// older copy. A game that is gone, or that this version cannot read, is skipped. Returns the
// games it changed.
export const addPlayTime = async (spans: readonly { readonly id: GameId; readonly start: number; readonly end: number }[]): Promise<readonly GameId[]> => {
  if (spans.length === 0) return []
  const db = await openDb()
  const tx = db.transaction('games', 'readwrite')
  const store = tx.objectStore('games')
  const changed: GameId[] = []
  spans.forEach((span, i) => {
    const read = store.get(span.id)
    read.onsuccess = () => {
      try {
        const stored = migrate(read.result)
        const game = recordPlayTime(stored, span.start, span.end)
        if (game !== stored) {
          store.put(game)
          changed.push(span.id)
        }
      } catch { /* left as it is */ }
      if (i === spans.length - 1) tx.commit()
    }
  })
  await done(tx)
  return changed
}

// Migrations and imports both depend on what the id holds at the instant of writing.
// Queue the read and its dependent write in the same transaction.
const readGameForWrite = async (id: GameId, change: (store: IDBObjectStore, saved: SavedGame | undefined, migrated: boolean) => void) => {
  const db = await openDb()
  const tx = db.transaction('games', 'readwrite')
  const store = tx.objectStore('games')
  const read = store.get(id)
  let failure: unknown
  read.onsuccess = () => {
    try {
      const raw = read.result
      const saved = raw === undefined ? undefined : migrate(raw)
      change(store, saved, saved !== undefined && raw.version !== saved.version)
      tx.commit()
    } catch (error) {
      failure = error
      tx.abort()
    }
  }
  try {
    await done(tx)
  } catch (error) {
    throw failure ?? error
  }
}

export const getGame = async (id: GameId): Promise<SavedGame | undefined> => {
  let game: SavedGame | undefined
  await readGameForWrite(id, (store, saved, migrated) => {
    game = saved
    if (migrated) store.put(saved)
  })
  return game
}

// Every game but those an older version flagged deleted, newest first. Games that fail to migrate
// are skipped here and left in place, so a bug in the app cannot lose a log.
export const listGames = async (): Promise<readonly SavedGame[]> => {
  const db = await openDb()
  const all = await request(db.transaction('games').objectStore('games').getAll())
  const games: SavedGame[] = []
  for (const raw of all) {
    try {
      const game = migrate(raw)
      if (game.deletedAt === undefined) games.push(game)
    } catch {
      // kept as is, invisible until a later version can read it
    }
  }
  return games.sort((a, b) => b.updatedAt - a.updatedAt)
}

export const deleteGame = async (id: GameId): Promise<void> => {
  const db = await openDb()
  const tx = db.transaction('games', 'readwrite')
  tx.objectStore('games').delete(id)
  tx.commit()
  await done(tx)
}

// Older versions kept deleted records for thirty days. Finish that cleanup without
// exposing a restore path or retaining newly deleted games.
export const purgeDeleted = async (now: number): Promise<number> => {
  const db = await openDb()
  const tx = db.transaction('games', 'readwrite')
  const store = tx.objectStore('games')
  const read = store.getAll()
  let removed = 0
  read.onsuccess = () => {
    for (const game of read.result as SavedGame[]) {
      if (game.deletedAt !== undefined && now - game.deletedAt > PURGE_AFTER_MS) {
        store.delete(game.id)
        removed++
      }
    }
    tx.commit()
  }
  await done(tx)
  return removed
}

// The startup scan may already be stale. Recheck just the rows that needed work.
export const maintainGame = (id: GameId, now: number) => readGameForWrite(id, (store, saved, migrated) => {
  if (!saved) return
  if (saved.deletedAt !== undefined && now - saved.deletedAt > PURGE_AFTER_MS) store.delete(id)
  else if (migrated) store.put(saved)
})

// Import keeps the file's id when the database has no such game, or the very same game (the
// same file imported twice is one game, and importing a deleted one restores it). A different
// game under that id is a copy from another device that went on being played, so the imported
// one gets a fresh id and both are kept.
export const importGameRecord = async (text: string): Promise<SavedGame> => {
  const imported = deserialize(text)
  let game = imported
  await readGameForWrite(imported.id, (store, existing) => {
    if (existing && !sameGameIgnoringDeleted(existing, imported)) {
      game = { ...imported, id: mintGameId() }
      store.add(game)
    } else if (!existing || existing.deletedAt !== undefined) {
      store.put(game)
    }
  })
  askPersistence()
  return game
}

export const importGame = async (text: string): Promise<GameId> => (await importGameRecord(text)).id
