import { describe, expect, test } from 'vitest'

import { boardKeys, shortcutGroups } from './shortcuts'

describe('the board keys', () => {
  test('give each action its own key', () => {
    const keys = Object.values(boardKeys)
    expect(new Set(keys).size).toBe(keys.length)
  })

  test('list every key in the help, once, with a label', () => {
    const t = ((key: string) => key) as Parameters<typeof shortcutGroups>[0]
    const rows = shortcutGroups(t, false).flatMap(group => group.rows)
    const listed = rows.flatMap(row => row.keys.flat()).map(key => key.toLowerCase())
    for (const key of Object.values(boardKeys)) expect(listed.filter(k => k === key)).toHaveLength(1)
    expect(rows.every(row => row.label.length > 0 && row.keys.length > 0)).toBe(true)
  })

  test('name Cmd on a Mac and Ctrl elsewhere for Undo', () => {
    const t = ((key: string) => key) as Parameters<typeof shortcutGroups>[0]
    const undo = (mac: boolean) => shortcutGroups(t, mac)[0]!.rows.find(row => row.label === 'common.undo')?.keys
    expect(undo(true)).toEqual([['⌘', 'Z']])
    expect(undo(false)).toEqual([['Ctrl', 'Z']])
  })
})
