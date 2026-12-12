import type { Settings } from './settings'
import { askPersistence, done, openDb, opened, request } from './database'

export const SETTINGS_KEY = 'settings'
// The usage counts waiting to be sent and what counts a game once (usageDays.ts): one small
// record, read and rewritten whole a few times a session, so it is a key here too.
const USAGE_KEY = 'usage'

export const getSettings = async (): Promise<Partial<Settings> | undefined> => {
  const db = await openDb()
  return request(db.transaction('settings').objectStore('settings').get(SETTINGS_KEY))
}

// A tab can hold old preferences for hours. Merge only the fields it changed, while
// holding the write transaction, so it cannot undo another tab's opt-out.
export const putSettings = async (patch: Partial<Settings>, guard?: { ifLocale: Settings['locale'] | undefined }): Promise<void> => {
  const db = await openDb()
  const tx = db.transaction('settings', 'readwrite')
  const store = tx.objectStore('settings')
  const read = store.get(SETTINGS_KEY)
  read.onsuccess = () => {
    const saved = read.result as Partial<Settings> | undefined
    if (guard && saved?.locale !== guard.ifLocale) return
    const next: Partial<Settings> & { boardScene?: unknown } = { ...saved, ...patch }
    // A previous scene must never take precedence over a new theme on reload.
    if (patch.boardColour) delete next.boardScene
    store.put(next, SETTINGS_KEY)
    if (patch.usage === false) store.delete(USAGE_KEY)
    tx.commit()
  }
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
