import { bundles, locales } from './i18n'
import { characters, jinxes } from './index'
import { rawRoles, rawJinxes } from './upstream'

test('all bundled characters and jinxes remain available as reference', () => {
  expect(characters.size).toBe(rawRoles.length)
  expect(jinxes.length).toBe(rawJinxes.reduce((n, row) => n + row.jinx.length, 0))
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
