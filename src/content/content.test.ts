import { bundles, locales } from './i18n'
import { characters, gameText, jinxes, loadLocale } from './index'

test('all bundled characters and jinxes remain available as reference', () => {
  const count = (edition: string) => [...characters.values()].filter(c => c.edition === edition && c.team !== 'traveller').length
  expect(['tb', 'bmr', 'snv'].map(count)).toEqual([22, 25, 25])
  // The other sets only grow, so a sync that loses characters or jinxes shows here.
  expect(characters.size).toBeGreaterThanOrEqual(181)
  expect(jinxes.length).toBeGreaterThanOrEqual(131)
})

test('a homebrew reminder named like something every object has keeps its name', async () => {
  await loadLocale('fr')
  expect(gameText('fr').reminder('Constructor')).toBe('Constructor')
})

describe('locales', () => {
  const entriesOf = (locale: (typeof locales)[number]) =>
    Object.entries(bundles[locale]).flatMap(([area, entries]) => Object.entries(entries).map(([name, entry]) => [`${area}.${name}`, entry] as const))
  const keysOf = (locale: (typeof locales)[number]) => new Set(entriesOf(locale).map(([key]) => key))
  const en = keysOf('en')

  test.each(locales.filter((l) => l !== 'en'))('%s has exactly the keys en has', (locale) => {
    const have = keysOf(locale)
    expect({ missing: [...en.difference(have)], extra: [...have.difference(en)] }).toEqual({ missing: [], extra: [] })
  })
})
