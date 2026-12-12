import type { SavedScript, SavedScriptId } from './customScripts'
import type { SavedCharacter } from './homebrew'
import { scriptWithWakeSteps, withHomebrew, withWakeSteps } from './homebrew'
import { askPersistence, done, openDb, request } from './database'

// The custom scripts live as one list under their own key in the settings store: a script is a
// few dozen ids, a Storyteller keeps a handful, and a third object store would mean a database
// version for a list that fits in one write. The Storyteller's own characters are the same kind
// of list; an image is a few tens of kilobytes, so even dozens of them are still one write.
export const SCRIPTS_KEY = 'scripts'
export const CHARACTERS_KEY = 'characters'

export const newestFirst = <T extends { readonly updatedAt: number }>(list: readonly T[]): readonly T[] =>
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
export const updateLists = async (keys: readonly string[], change: (lists: Lists) => readonly (readonly unknown[] | undefined)[]): Promise<readonly (readonly unknown[] | undefined)[]> => {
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
export const scriptsNow = (raw: readonly unknown[]): readonly SavedScript[] => (raw as readonly SavedScript[]).map((s) => {
  const script = scriptWithWakeSteps(s.script)
  return script === s.script ? s : { ...s, script }
})

export const charactersNow = (raw: readonly unknown[]): readonly SavedCharacter[] => (raw as readonly SavedCharacter[]).map((c) => {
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
