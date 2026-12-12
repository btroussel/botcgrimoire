import {
  appNames,
  defaultSeatTemplates,
  englishUi,
  localeLoaders,
  localeNames,
  locales as registered,
  type English,
  type UiBundle,
} from './generated/locales'
import { initialUi } from './generated/locales-initial'
import { registerGameTranslation } from './upstream'

// A locale is a folder under locales/, registered by tools/build-content.mjs.
export type Locale = (typeof registered)[number]
export const locales: readonly Locale[] = registered
export { appNames, localeNames }

const loadedUi: Partial<Record<Locale, UiBundle>> = { ...initialUi }
const fullyLoaded = new Set<Locale>(Object.keys(initialUi) as Locale[])
const inflight = new Map<Locale, Promise<void>>()

// A localized Home HTML page embeds the strings Home draws, so hydration matches the exported
// markup before the full locale chunk finishes loading. A namespace Home reads and this list
// leaves out hydrates in English, which React reports as error #418 and redraws the whole page.
export const homeNamespaces = ['common', 'home', 'town'] as const
export const homeLocaleScriptId = 'grimoire-home-locale'

const hydrateHomeLocale = () => {
  if (typeof document === 'undefined') return
  const node = document.getElementById(homeLocaleScriptId)
  if (!node?.textContent) return
  try {
    const parsed = JSON.parse(node.textContent) as { readonly locale?: string; readonly ui?: UiBundle }
    if (!parsed.locale || !parsed.ui) return
    const locale = parsed.locale as Locale
    if (!loadedUi[locale]) loadedUi[locale] = parsed.ui
  } catch {
    // Ignore malformed embedded payload; the full locale chunk loads next.
  }
}
hydrateHomeLocale()

export const homeLocalePayload = (locale: Locale): string | undefined => {
  if (locale === 'en') return undefined
  const bundle = loadedUi[locale]
  if (!bundle || homeNamespaces.some((name) => !bundle[name])) return undefined
  const ui = Object.fromEntries(homeNamespaces.map((name) => [name, bundle[name]]))
  return JSON.stringify({ locale, ui }).replace(/</g, '\\u003c')
}

export const isLocaleLoaded = (locale: Locale): boolean => fullyLoaded.has(locale)

export const loadLocale = (locale: Locale): Promise<void> => {
  if (fullyLoaded.has(locale) || locale === 'en') return Promise.resolve()
  const existing = inflight.get(locale)
  if (existing) return existing
  const loader = localeLoaders[locale]
  const pending = loader().then((chunk) => {
    loadedUi[locale] = chunk.ui
    registerGameTranslation(locale, chunk.game)
    fullyLoaded.add(locale)
  }).finally(() => {
    inflight.delete(locale)
  })
  inflight.set(locale, pending)
  return pending
}

export const bundles: Readonly<Record<Locale, UiBundle>> = loadedUi as Readonly<Record<Locale, UiBundle>>

export type Values = Readonly<Record<string, string | number>>

// The translator a screen receives, already bound to its locale.
export type UiKey = { [Area in keyof English]: `${Area}.${keyof English[Area] & string}` }[keyof English]
export type Translate = (key: UiKey, values?: Values) => string

const fill = (s: string, values: Values) =>
  s.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m))

// Each language's own plural rule, created lazily on first use: French counts 0 as singular, English does not.
const pluralRules = new Map<Locale, Intl.PluralRules>()
const pluralRule = (locale: Locale): Intl.PluralRules => {
  let rule = pluralRules.get(locale)
  if (!rule) {
    rule = new Intl.PluralRules(locale)
    pluralRules.set(locale, rule)
  }
  return rule
}

// A key is `area.name`. A plural reads `count` from the values. A key missing in the locale
// falls back to English, and a key missing there too is returned as is so the gap is visible.
export const t = (locale: Locale, key: UiKey, values: Values = {}): string => {
  const dot = key.indexOf('.')
  if (dot === -1) return key
  const area = key.slice(0, dot)
  const name = key.slice(dot + 1)
  const own = loadedUi[locale]?.[area]?.[name]
  const entry = own ?? englishUi[area]?.[name]
  if (entry === undefined) return key
  if (typeof entry === 'string') return fill(entry, values)
  // An English fallback takes the English rule.
  const rule = pluralRule(own === undefined ? 'en' : locale)
  return fill(entry[rule.select(Number(values.count ?? 0))] ?? entry.other, values)
}

// A game saves its default seat names as text, so one started in French keeps "Place 3" after a
// switch to Spanish. Any locale's default reads in the current one; a typed name stays as is.
// A default a locale has since reworded stays listed, so its older games still translate.
const retiredSeats = ['Stol {n}']
const defaultSeats = [...defaultSeatTemplates, ...retiredSeats].map((template) => {
  const [before = '', after = ''] = template.split('{n}').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`^${before}(\\d+)${after}$`)
})

export const isDefaultSeat = (name: string): boolean => defaultSeats.some((pattern) => pattern.test(name))

export const seatName = (locale: Locale, name: string): string => {
  for (const pattern of defaultSeats) {
    const n = pattern.exec(name)?.[1]
    if (n !== undefined) return t(locale, 'setup.defaultSeat', { n: Number(n) })
  }
  return name
}
