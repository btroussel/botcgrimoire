import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'

import type { SavedScript, SavedScriptId } from './customScripts'
import { closeDb, listScripts, putScript } from './db'

const saved = (id: string, updatedAt: number): SavedScript => ({
  id: id as SavedScriptId,
  script: { kind: 'custom', name: id, items: [{ id: '_meta', name: id }, 'imp', 'chef', 'spy', 'butler', 'empath'] },
  updatedAt,
})

beforeEach(async () => {
  await closeDb()
  indexedDB = new IDBFactory()
})

describe('saving scripts at the same time', () => {
  test('two saves that overlap both land', async () => {
    await Promise.all([putScript(saved('a', 1)), putScript(saved('b', 2)), putScript(saved('c', 3))])
    expect((await listScripts()).map((s) => s.id)).toEqual(['c', 'b', 'a'])
  })
})
