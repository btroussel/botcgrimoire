// A custom script kept on this device (docs/app.md, Scripts). The file form is the official
// schema's array, so `script.items` is the file but for how it counts night positions; the
// record around it only says when it was last edited. A game embeds its own copy of the script,
// so editing or deleting one here never changes a game already played on it.
import type { CustomScript } from '../content'
import { scriptFile } from '../content'
import { randomId } from '../engine'
import { sameValue } from './db'

export type SavedScriptId = string & { readonly __brand: 'SavedScriptId' }

export interface SavedScript {
  readonly id: SavedScriptId
  readonly script: CustomScript
  readonly updatedAt: number
}

export const mintScriptId = (): SavedScriptId => randomId('s', 10) as SavedScriptId

// The file form, the official schema's array as other tools read it.
export const serializeScript = (script: CustomScript): string => JSON.stringify(scriptFile(script), null, 2)

export const sameScriptFile = (a: CustomScript, b: CustomScript): boolean =>
  a === b || sameValue(scriptFile(a), scriptFile(b))

// The saved script a received one would replace: the one with the same name, the most recently
// edited if several share it. A script file carries no id of its own that other tools keep, so the
// name the Storyteller gave it is what says two files are the same script. Case and the spaces
// around it do not count.
export const namesake = (saved: readonly SavedScript[], script: CustomScript): SavedScript | undefined => {
  const name = script.name.trim().toLocaleLowerCase()
  if (name === '') return undefined
  return saved
    .filter((s) => s.script.name.trim().toLocaleLowerCase() === name)
    .reduce<SavedScript | undefined>((newest, s) => (newest === undefined || s.updatedAt > newest.updatedAt ? s : newest), undefined)
}
