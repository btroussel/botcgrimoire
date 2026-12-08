// The IndexedDB database: one database, two object stores, `games` keyed by id and `settings`
// with the preferences, the saved lists, the editors' drafts and the usage counts under their own keys (docs/store.md). Each game is written whole; a log is a few kilobytes
// and partial writes would be machinery for its own sake.
//
// The game, settings and list writes each commit their transaction by hand, right after its last
// request. Left to itself a transaction commits only after the page has heard that its last
// request succeeded, and a page being reloaded or closed is gone before then, which drops a write
// made in its last moments.
import type { SavedScript, SavedScriptId } from './customScripts'
import { recordPlayTime } from './gameTiming'
import type { SavedCharacter } from './homebrew'
import { scriptWithWakeSteps, withHomebrew, withWakeSteps } from './homebrew'
import type { GameId, SavedGame } from './saved'
import { deserialize, migrate, mintGameId, SAVED_VERSION } from './saved'
import type { Settings } from './settings'

// Not 'botc-grimoire': the app this one replaced at botcgrimoire.com left a database of that
// name, at another version and with other stores, in returning browsers.
const DB_NAME = 'botcgrimoire'
const DB_VERSION = 1
const SETTINGS_KEY = 'settings'
// The custom scripts live as one list under their own key in the settings store: a script is a
// few dozen ids, a Storyteller keeps a handful, and a third object store would mean a database
// version for a list that fits in one write. The Storyteller's own characters are the same kind
// of list; an image is a few tens of kilobytes, so even dozens of them are still one write.
const SCRIPTS_KEY = 'scripts'
const CHARACTERS_KEY = 'characters'
// The usage counts waiting to be sent and what counts a game once (usageDays.ts): one small
// record, read and rewritten whole a few times a session, so it is a key here too.
const USAGE_KEY = 'usage'

// How long an older version kept a deleted game before purging it.
export const PURGE_AFTER_MS = 30 * 24 * 60 * 60 * 1000

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

let opening: Promise<IDBDatabase> | undefined
let opened: IDBDatabase | undefined

const openDb = (): Promise<IDBDatabase> => {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings')
    }
    req.onsuccess = () => {
      opened = req.result
      resolve(req.result)
    }
    req.onerror = () => {
      opening = undefined
      reject(req.error)
    }
  })
  return opening
}

// For tests, which replace the database between runs.
export const closeDb = async () => {
  if (!opening) return
  const db = await opening
  db.close()
  opening = undefined
  opened = undefined
}

let persistenceAsked = false

// Ask the browser once to keep the games, scripts and characters out of storage eviction, on the
// first write of any of them: someone who only writes scripts needs it as much. A refusal
// changes nothing.
const askPersistence = () => {
  if (persistenceAsked) return
  persistenceAsked = true
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) void navigator.storage.persist().catch(() => false)
}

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

export const getGame = async (id: GameId): Promise<SavedGame | undefined> => {
  const db = await openDb()
  const raw = await request(db.transaction('games').objectStore('games').get(id))
  if (raw === undefined) return undefined
  const game = migrate(raw)
  // Loading migrated it; write it back so the next open is a straight read.
  if ((raw as { version?: number }).version !== game.version) await putGame(game)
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
  const all = await request(db.transaction('games').objectStore('games').getAll())
  const gone = (all as SavedGame[]).filter((g) => g.deletedAt !== undefined && now - g.deletedAt > PURGE_AFTER_MS)
  if (gone.length === 0) return 0
  const tx = db.transaction('games', 'readwrite')
  for (const g of gone) tx.objectStore('games').delete(g.id)
  tx.commit()
  await done(tx)
  return gone.length
}

// Import keeps the file's id when the database has no such game, or the very same game (the
// same file imported twice is one game, and importing a deleted one restores it). A different
// game under that id is a copy from another device that went on being played, so the imported
// one gets a fresh id and both are kept.
export const importGameRecord = async (text: string): Promise<SavedGame> => {
  const imported = deserialize(text)
  const existing = await getGame(imported.id)
  const game = existing && !sameGameIgnoringDeleted(existing, imported) ? { ...imported, id: mintGameId() } : imported
  await putGame(game)
  return game
}

export const importGame = async (text: string): Promise<GameId> => (await importGameRecord(text)).id

// Reads settings, saved lists and every game in one readonly transaction on startup, so cold start
// never scans the games store twice or waits on serial transaction waves. Legacy deletions and
// migrations finish asynchronously in the background without blocking first interaction.
export const loadInitial = async (now: number): Promise<{
  readonly settings: Partial<Settings> | undefined
  readonly games: readonly SavedGame[]
  readonly scripts: readonly SavedScript[]
  readonly characters: readonly SavedCharacter[]
}> => {
  const db = await openDb()
  const tx = db.transaction(['settings', 'games'], 'readonly')
  const settingsStore = tx.objectStore('settings')
  const gamesStore = tx.objectStore('games')
  const [savedSettings, rawScripts, rawCharacters, rawGames] = await Promise.all([
    request<Partial<Settings> | undefined>(settingsStore.get(SETTINGS_KEY)),
    request<unknown>(settingsStore.get(SCRIPTS_KEY)),
    request<unknown>(settingsStore.get(CHARACTERS_KEY)),
    request<unknown[]>(gamesStore.getAll()),
  ])

  const games: SavedGame[] = []
  const expired: GameId[] = []
  const migrated: SavedGame[] = []
  for (const raw of rawGames) {
    const maybe = raw as { id?: GameId; deletedAt?: number; version?: number }
    if (maybe.deletedAt !== undefined && now - maybe.deletedAt > PURGE_AFTER_MS && maybe.id) {
      expired.push(maybe.id)
      continue
    }
    try {
      const game = migrate(raw)
      if (maybe.version !== game.version) migrated.push(game)
      if (game.deletedAt === undefined) games.push(game)
    } catch {
      // kept as is, invisible until a later version can read it
    }
  }
  games.sort((a, b) => b.updatedAt - a.updatedAt)

  const scriptList: readonly SavedScript[] = Array.isArray(rawScripts) ? newestFirst(rawScripts as SavedScript[]) : []
  const scripts = scriptsNow(scriptList)
  const scriptsChanged = scripts.some((item, i) => item !== scriptList[i])

  const characterList: readonly SavedCharacter[] = Array.isArray(rawCharacters) ? newestFirst(rawCharacters as SavedCharacter[]) : []
  const characters = charactersNow(characterList)
  const charactersChanged = characters.some((item, i) => item !== characterList[i])

  if (expired.length > 0 || migrated.length > 0) {
    void (async () => {
      try {
        const writeTx = db.transaction('games', 'readwrite')
        const store = writeTx.objectStore('games')
        for (const id of expired) store.delete(id)
        for (const game of migrated) store.put(game)
        writeTx.commit()
        await done(writeTx)
      } catch {
        // Background cleanup can retry on a later launch.
      }
    })()
  }
  if (scriptsChanged) void updateLists([SCRIPTS_KEY], ([stored = []]) => [scriptsNow(stored)]).catch(() => {})
  if (charactersChanged) void updateLists([CHARACTERS_KEY], ([stored = []]) => [charactersNow(stored)]).catch(() => {})

  return { settings: savedSettings, games, scripts, characters }
}

export const getSettings = async (): Promise<Partial<Settings> | undefined> => {
  const db = await openDb()
  return request(db.transaction('settings').objectStore('settings').get(SETTINGS_KEY))
}

export const putSettings = async (settings: Settings): Promise<void> => {
  const db = await openDb()
  const tx = db.transaction('settings', 'readwrite')
  tx.objectStore('settings').put(settings, SETTINGS_KEY)
  tx.commit()
  await done(tx)
}

// Reads the usage record and writes what `change` makes of it in one transaction, so two windows
// flushing at once both land and a bundle is taken out only once. Returning the same value writes
// nothing, and returning undefined deletes the record. The write goes out from the read's callback
// and commits there, so a page being put away needs to last only for the read.
//
// The saved switch is read in the same transaction: another window may have turned the counts
// off since this one loaded its settings, and from then on nothing is kept or handed out here
// either, whatever this window still believes.
export const updateUsage = async <T>(change: (stored: unknown) => T | undefined): Promise<T | undefined> => {
  const db = await openDb()
  const tx = db.transaction('settings', 'readwrite')
  const store = tx.objectStore('settings')
  let next: T | undefined
  const saved = store.get(SETTINGS_KEY)
  const req = store.get(USAGE_KEY)
  req.onsuccess = () => {
    const stored: unknown = req.result
    const off = (saved.result as Partial<Settings> | undefined)?.usage === false
    next = off ? undefined : change(stored)
    if (next === undefined) store.delete(USAGE_KEY)
    else if (next !== stored) store.put(next, USAGE_KEY)
    tx.commit()
  }
  await done(tx)
  return next
}

const newestFirst = <T extends { readonly updatedAt: number }>(list: readonly T[]): readonly T[] =>
  [...list].sort((a, b) => b.updatedAt - a.updatedAt)

const readList = async <T extends { readonly updatedAt: number }>(key: string): Promise<readonly T[]> => {
  const db = await openDb()
  const raw: unknown = await request(db.transaction('settings').objectStore('settings').get(key))
  return Array.isArray(raw) ? newestFirst(raw as T[]) : []
}

// Read lists and write their replacements in one transaction, so two saves that overlap cannot
// each write a list as they found it and drop the other's change. The writes go out from the
// last read's callback, since a transaction closes as soon as it has nothing left to do, and the
// commit follows the last of them.
type Lists = readonly (readonly unknown[])[]
const updateLists = async (keys: readonly string[], change: (lists: Lists) => readonly (readonly unknown[] | undefined)[]): Promise<readonly (readonly unknown[] | undefined)[]> => {
  const db = await openDb()
  const tx = db.transaction('settings', 'readwrite')
  const store = tx.objectStore('settings')
  const lists: (readonly unknown[])[] = []
  let written: readonly (readonly unknown[] | undefined)[] = []
  keys.forEach((key, i) => {
    const req = store.get(key)
    req.onsuccess = () => {
      lists[i] = Array.isArray(req.result) ? req.result : []
      if (i === keys.length - 1) {
        written = change(lists)
        written.forEach((list, j) => { if (list) store.put(list, keys[j]) })
        tx.commit()
      }
    }
  })
  await done(tx)
  askPersistence()
  return written
}

// Through the wake migration, so a record from an older editor names the step it wakes after.
// Reading a list that needed it writes it back at once, while the sheet still matches the numbers.
const scriptsNow = (raw: readonly unknown[]): readonly SavedScript[] => (raw as readonly SavedScript[]).map((s) => {
  const script = scriptWithWakeSteps(s.script)
  return script === s.script ? s : { ...s, script }
})

const charactersNow = (raw: readonly unknown[]): readonly SavedCharacter[] => (raw as readonly SavedCharacter[]).map((c) => {
  const character = withWakeSteps(c.character)
  return character === c.character ? c : { ...c, character }
})

const listNow = async <T extends { readonly updatedAt: number }>(key: string, now: (raw: readonly unknown[]) => readonly T[]): Promise<readonly T[]> => {
  const raw = await readList<T>(key)
  const list = now(raw)
  if (list.some((item, i) => item !== raw[i])) await updateLists([key], ([stored = []]) => [now(stored)])
  return list
}

export const listScripts = (): Promise<readonly SavedScript[]> => listNow(SCRIPTS_KEY, scriptsNow)

// Saving under an id the list holds replaces that script; a new id joins the list.
export const putScript = async (script: SavedScript): Promise<readonly SavedScript[]> => {
  const [next = []] = await updateLists([SCRIPTS_KEY], ([scripts = []]) => [[script, ...scriptsNow(scripts).filter((s) => s.id !== script.id)]])
  return newestFirst(next as readonly SavedScript[])
}

export const deleteScript = async (id: SavedScriptId): Promise<readonly SavedScript[]> => {
  const [next = []] = await updateLists([SCRIPTS_KEY], ([scripts = []]) => [scriptsNow(scripts).filter((s) => s.id !== id)])
  return newestFirst(next as readonly SavedScript[])
}

export const listCharacters = (): Promise<readonly SavedCharacter[]> => listNow(CHARACTERS_KEY, charactersNow)

// A saved script carries a copy of each character it uses, so saving the character replaces that
// copy in the same write, and no script is left behind if the page closes in between.
export const putCharacter = async (saved: SavedCharacter): Promise<{ readonly characters: readonly SavedCharacter[]; readonly scripts?: readonly SavedScript[] }> => {
  const [nextCharacters = [], nextScripts] = await updateLists([CHARACTERS_KEY, SCRIPTS_KEY], ([own = [], scripts = []]) => {
    const before = scriptsNow(scripts)
    const after = before.map((s) => {
      const script = withHomebrew(s.script, saved.character)
      return script === s.script ? s : { ...s, script }
    })
    return [
      [saved, ...charactersNow(own).filter((c) => c.character.id !== saved.character.id)],
      after.some((s, i) => s !== before[i]) ? after : undefined,
    ]
  })
  return {
    characters: newestFirst(nextCharacters as readonly SavedCharacter[]),
    ...(nextScripts ? { scripts: newestFirst(nextScripts as readonly SavedScript[]) } : {}),
  }
}

export const deleteCharacter = async (id: string): Promise<readonly SavedCharacter[]> => {
  const [next = []] = await updateLists([CHARACTERS_KEY], ([own = []]) => [charactersNow(own).filter((c) => c.character.id !== id)])
  return newestFirst(next as readonly SavedCharacter[])
}

// What each scripts-screen editor has written and not yet saved, kept as it changes so a reload,
// an automatic update or a closed tab gives it back. The screen that writes a draft reads it
// back and checks its shape; here it is only a value under its own key.
export type DraftSlot = 'script' | 'character'
const draftKey = (slot: DraftSlot) => `draft.${slot}`

export const getDraft = async (slot: DraftSlot): Promise<unknown> => {
  const db = await openDb()
  return request(db.transaction('settings').objectStore('settings').get(draftKey(slot)))
}

export const getDrafts = async (): Promise<{ readonly script: unknown; readonly character: unknown }> => {
  const db = await openDb()
  const store = db.transaction('settings', 'readonly').objectStore('settings')
  const [script, character] = await Promise.all([
    request<unknown>(store.get(draftKey('script'))),
    request<unknown>(store.get(draftKey('character'))),
  ])
  return { script, character }
}

// Committed at once. Left to itself a transaction commits only after the page has heard that its
// write succeeded, and a page being reloaded or closed is gone before then, which dropped the
// last edit made before it and every write started while it was closing.
const writeDraftTx = (db: IDBDatabase, slot: DraftSlot, draft: unknown): IDBTransaction => {
  const tx = db.transaction('settings', 'readwrite')
  if (draft === undefined) tx.objectStore('settings').delete(draftKey(slot))
  else tx.objectStore('settings').put(draft, draftKey(slot))
  tx.commit()
  return tx
}

// Nothing to keep clears the slot.
export const putDraft = async (slot: DraftSlot, draft: unknown): Promise<void> => {
  const db = await openDb()
  await done(writeDraftTx(db, slot, draft))
  askPersistence()
}

// Starts a draft write synchronously inside pagehide/visibilitychange when the connection is
// already open, so it is on its way before the page tears down.
export const flushDraftSync = (slot: DraftSlot, draft: unknown): void => {
  if (opened) {
    try {
      writeDraftTx(opened, slot, draft)
      return
    } catch {
      // Fall back to opening the database if the cached handle closed.
    }
  }
  void putDraft(slot, draft).catch(() => {})
}
