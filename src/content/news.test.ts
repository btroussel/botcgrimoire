import { describe, expect, test } from 'vitest'

import { englishUi } from './generated/locales'
import { news, newsKey } from './news'

describe('news', () => {
  const keys = Object.keys(englishUi.news ?? {})

  test('every line is keyed date.kind.name', () => {
    for (const key of keys) expect(key, key).toMatch(newsKey)
  })

  test('the file lists the newest date first, each date in one run', () => {
    const dates = keys.map((key) => key.slice(0, 10))
    const runs = dates.filter((date, i) => date !== dates[i - 1])
    expect(runs).toEqual([...new Set(runs)].sort().reverse())
    expect(news.map((release) => release.date)).toEqual(runs)
  })

  test('every date is a real day', () => {
    for (const { date } of news) expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10), date).toBe(date)
  })

  // A line is one change in one or two short sentences, read on a phone.
  test('every English line is short', () => {
    for (const [key, text] of Object.entries(englishUi.news ?? {})) {
      expect(typeof text, key).toBe('string')
      expect(String(text).length, key).toBeLessThanOrEqual(160)
    }
  })
})
