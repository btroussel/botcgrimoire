import { deflateRawSync } from 'node:zlib'

import type { CustomScript, Homebrew } from '../content'
import { parseScript } from '../content'
import { linkedScriptText, linkKey } from './scriptLink'

const official: CustomScript = {
  kind: 'custom',
  name: 'Sample Script',
  items: [
    { id: '_meta', name: 'Sample Script', author: 'Élodie', logo: 'https://example.com/logo.png' },
    'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper',
    'virgin', 'slayer', 'soldier', 'mayor', 'butler', 'drunk', 'recluse', 'saint', 'poisoner', 'spy', 'scarletwoman',
    'baron', 'imp',
  ],
}

const brewer: Homebrew = {
  id: 'brewerx7k2', name: 'Brewer', team: 'townsfolk',
  ability: 'Each night, choose a player: you learn whether they are drunk or poisoned.',
  reminders: ['Chosen'], firstNight: 40.5, firstNightAfter: 'eviltwin', firstNightReminder: 'The Brewer points to a player.',
}

// As a file writes it: counted from one, and without the step, which the schema does not know.
const { firstNightAfter: _step, ...brewerRecord } = brewer
const brewerFile = { ...brewerRecord, firstNight: 41.5 }

const withHomebrew = (image?: Homebrew['image']): CustomScript => ({
  ...official,
  items: [...official.items, image === undefined ? brewer : { ...brewer, image }],
})

// The link the app made before the site kept scripts: the file, raw deflate, base64url.
const fragmentOf = (items: unknown): string => linkKey + deflateRawSync(Buffer.from(JSON.stringify(items))).toString('base64url')

const readBack = async (fragment: string) => JSON.parse((await linkedScriptText(`https://botcgrimoire.com/scripts${fragment}`))!)

describe('a script in a link', () => {
  test('an official script comes back as the same file', async () => {
    const file = await readBack(fragmentOf(official.items))
    expect(file).toEqual(official.items)
    expect(parseScript(file)).toEqual(official)
  })

  test('a homebrew character comes back in full, with art given as a web address', async () => {
    const file = await readBack(fragmentOf([...official.items, { ...brewerFile, image: 'https://example.com/brewer.png' }]))
    expect(file.at(-1)).toEqual({ ...brewerFile, image: 'https://example.com/brewer.png' })
    expect(parseScript(file)).toEqual(withHomebrew('https://example.com/brewer.png'))
  })
})
