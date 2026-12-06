// What's new: each line of locales/<tag>/news.json is one change a player or Storyteller would
// notice, keyed `date.kind.name`, newest date first. The key carries the date and the kind, so
// adding a line to the file is the whole entry; the English file sets the order.
import { englishUi } from './generated/locales'

export const newsKinds = ['new', 'better', 'fix'] as const
export type NewsKind = (typeof newsKinds)[number]

export interface NewsItem {
  readonly key: string // for t(), as `news.${key}`
  readonly kind: NewsKind
}

export interface NewsRelease {
  readonly date: string // YYYY-MM-DD, the day the changes went live
  readonly items: readonly NewsItem[]
}

export const newsKey = /^(\d{4}-\d{2}-\d{2})\.(new|better|fix)\.[a-zA-Z][a-zA-Z0-9]*$/

const kindOrder = (kind: NewsKind) => newsKinds.indexOf(kind)

// Within a day, new things first, then improvements, then fixes, each in the file's order.
export const news: readonly NewsRelease[] = Object.keys(englishUi.news ?? {}).reduce<NewsRelease[]>((releases, key) => {
  const match = newsKey.exec(key)
  if (!match) return releases
  const date = match[1] ?? ''
  const item = { key, kind: match[2] as NewsKind }
  const last = releases.at(-1)
  if (last?.date === date) releases[releases.length - 1] = { date, items: [...last.items, item].sort((a, b) => kindOrder(a.kind) - kindOrder(b.kind)) }
  else releases.push({ date, items: [item] })
  return releases
}, [])

// The newest date, which a device that has read the page has stored as seen.
export const latestNews: string | undefined = news[0]?.date
