// Device preferences are independent of saved games (docs/store.md).
import type { BoardColour, Locale } from '../content'
import { boardColours, locales } from '../content'

export interface Settings {
  readonly locale: Locale
  readonly boardColour: BoardColour
  readonly usage?: boolean // send the anonymous usage counts; unset follows the browser (usageOn)
  // The largest seat token the person wants on the board, in points; unset, as large as fits.
  // Undefined in a patch puts it back to that.
  readonly tokenSize?: number | undefined
}

// A size the board can draw: a whole number of points, never zero. The board keeps it within its
// own smallest and largest token.
const tokenSizeOf = (raw: unknown): { readonly tokenSize?: number } =>
  typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 ? { tokenSize: Math.round(raw) } : {}

// The usage counts are on unless the person said otherwise, here or in their browser: Global
// Privacy Control or Do Not Track turns the default off, and a choice made in Settings wins.
export const usageOn = (settings: Pick<Settings, 'usage'>): boolean => {
  if (settings.usage !== undefined) return settings.usage
  if (typeof navigator === 'undefined') return false
  const signals = navigator as { readonly globalPrivacyControl?: unknown; readonly doNotTrack?: unknown }
  return signals.globalPrivacyControl !== true && signals.doNotTrack !== '1'
}

// The bundled locale for a browser language tag: the exact tag, else the same language. Spanish
// from anywhere but Spain reads the Latin American translation, and Norwegian reads Bokmål.
const matchLocale = (tag: string): Locale | undefined => {
  const lower = tag.toLowerCase()
  const exact = locales.find((l) => l.toLowerCase() === lower)
  if (exact) return exact
  const [language = '', region] = lower.split('-')
  if (language === 'es' && region && region !== 'es' && locales.includes('es-419')) return 'es-419'
  const base = ['no', 'nb', 'nn'].includes(language) ? 'nb' : language
  return locales.find((l) => l.toLowerCase().split('-')[0] === base)
}

// The first of the browser's languages that we have, English otherwise: a reader who lists
// Portuguese, then Spanish, reads Spanish rather than English.
const browserLocale = (): Locale => {
  if (typeof navigator === 'undefined') return 'en'
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const tag of tags) {
    const found = matchLocale(tag)
    if (found) return found
  }
  return 'en'
}

// The export and the first browser render must match: English, or the language of a page that
// has one. The device's locale is applied after mount.
export const defaultSettings = (page?: Locale): Settings => ({ locale: page ?? 'en', boardColour: 'burgundy' })

export const withDefaults = (partial: Partial<Settings> | undefined, page?: Locale): Settings => ({
  // A translated entry page seeds a first visit; the root follows the browser. Saved choices win.
  locale: locales.find((l) => l === partial?.locale) ?? (page === 'en' ? undefined : page) ?? browserLocale(),
  // Older settings have no colour; unknown values must never become missing image sources.
  boardColour: boardColours.find((colour) => colour === partial?.boardColour) ?? 'burgundy',
  // Only a choice the person made is kept, so the browser's signal still decides until then.
  ...(typeof partial?.usage === 'boolean' ? { usage: partial.usage } : {}),
  ...tokenSizeOf(partial?.tokenSize),
})
