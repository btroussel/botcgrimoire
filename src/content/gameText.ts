// Game text in the chosen language: character names, abilities, reminders and edition blurbs
// from upstream's translations, English filled in wherever the translation is missing.
import { englishNightText } from './generated/nightText'
import { homebrew } from './homebrew'
import { t, type Locale } from './i18n'
import { editions, isCustom, type Script } from './scripts'
import type { CharacterId } from './types'
import { rawJinxes, rawRoleById, rawTranslations, type RawTranslation } from './upstream'

// Upstream keys a translated reminder by its name lowercased with everything but letters and
// digits removed, so "Red Herring" is "redherring".
const reminderKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

// Upstream keys a translated jinx by its two ids joined with a hyphen, in either order.
const englishJinx = (a: string, b: string) => rawJinxes.find((row) => row.id === a)?.jinx.find((j) => j.id === b)?.reason ?? ''

const createGameText = (locale: Locale, tr: RawTranslation | undefined) => ({
  nightMarker: (id: string, phase: 'first' | 'other') => {
    const key = id.toLowerCase()
    if (phase === 'first' && (key === 'minioninfo' || key === 'demoninfo')) {
      return t(locale, `night.instruction${key}`)
    }
    return tr?.roles[key]?.[phase] ?? englishNightText[key]?.[phase] ?? ''
  },
  role: (id: CharacterId) => {
    const en = rawRoleById.get(id)
    // A homebrew character is written in one language, its author's.
    const own = en ? undefined : homebrew(id)
    if (own) {
      return {
        name: own.name,
        ability: own.ability,
        firstNight: own.firstNightReminder ?? '',
        otherNight: own.otherNightReminder ?? '',
      }
    }
    const tx = tr?.roles[id]
    return {
      name: tx?.name ?? en?.name ?? id,
      ability: tx?.ability ?? en?.ability ?? '',
      firstNight: tx?.first ?? en?.firstNightReminder ?? '',
      otherNight: tx?.other ?? en?.otherNightReminder ?? '',
    }
  },
  // A homebrew reminder can have any name, "Constructor" included, which every object already answers to.
  reminder: (name: string) => {
    const key = reminderKey(name)
    return tr && Object.hasOwn(tr.reminders, key) ? tr.reminders[key]! : name
  },
  jinx: (a: CharacterId, b: CharacterId) => tr?.jinxes[`${a}-${b}`] ?? tr?.jinxes[`${b}-${a}`] ?? englishJinx(a, b),
  edition: (id: string) => {
    const en = editions.find((e) => e.id === id)
    const tx = tr?.editions[id]
    return { name: tx?.name ?? en?.name ?? id, description: tx?.description ?? en?.description ?? '' }
  },
})

type GameText = ReturnType<typeof createGameText>
const cache = new Map<Locale, { readonly tr: RawTranslation | undefined; readonly text: GameText }>()

export const gameText = (locale: Locale): GameText => {
  const tr = rawTranslations[locale]
  const cached = cache.get(locale)
  if (cached && cached.tr === tr) return cached.text
  const text = createGameText(locale, tr)
  cache.set(locale, { tr, text })
  return text
}

// A script's title as a screen reads it: an edition in the chosen language, a custom script as its
// author named it.
export const scriptName = (script: Script, locale: Locale): string =>
  isCustom(script) ? script.name : gameText(locale).edition(script).name
