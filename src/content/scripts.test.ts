import { parseScript, scriptCharacters } from './scripts'

const meta = { id: '_meta', name: 'Test night', author: 'Us' }

const errorsOf = (json: unknown): readonly string[] => {
  const parsed = parseScript(json)
  return 'errors' in parsed ? parsed.errors : []
}

describe('parseScript', () => {
  test('official ids, in any spelling, and a named _meta make a script', () => {
    const parsed = parseScript([meta, 'imp', 'Fortune_Teller', { id: 'poisoner' }])
    expect(parsed).toEqual({ kind: 'custom', name: 'Test night', items: [meta, 'imp', 'fortuneteller', 'poisoner'] })
    if ('errors' in parsed) return
    expect(scriptCharacters(parsed)).toEqual(['imp', 'fortuneteller', 'poisoner'])
  })

  test('an item that is neither an id nor an object with one is an error', () => {
    expect(errorsOf([meta, 7, { name: 'x' }])).toEqual([
      'item 2: not a character id or an object with one',
      'item 3: not a character id or an object with one',
    ])
  })
})
