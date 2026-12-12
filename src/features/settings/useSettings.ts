// Binds language, grimoire style and the usage counts' switch to the settings screen.
import { useRouter } from 'expo-router'
import { useCallback, useMemo } from 'react'

import type { BoardColour, BoardScene, Locale, Translate } from '../../content'
import { localeNames, locales } from '../../content'
import { usageOn, useStore } from '../../store'
import { backOrHome } from '../../ui/homePath'

export interface LocaleOption {
  readonly locale: Locale
  readonly name: string // the language named in itself: English, Français
  readonly selected: boolean
}

export interface SettingsView {
  readonly t: Translate
  readonly locale: Locale
  readonly localeOptions: readonly LocaleOption[]
  readonly setLocale: (locale: Locale) => void
  readonly boardColour: BoardColour
  readonly setBoardColour: (boardColour: BoardColour) => void
  readonly boardScene: BoardScene
  readonly setBoardScene: (boardScene: BoardScene) => void
  readonly boardMotion: boolean
  readonly setBoardMotion: (boardMotion: boolean) => void
  readonly usage: boolean // the switch as it stands; off until the settings have loaded, as the export draws it
  readonly setUsage: (usage: boolean) => void
  readonly back: () => void
}

export const useSettings = (): SettingsView => {
  const store = useStore()
  const router = useRouter()
  const { t, settings } = store

  const localeOptions = useMemo(
    () => locales.map((locale) => ({
      locale,
      name: localeNames[locale],
      selected: locale === settings.locale,
    })),
    [settings.locale],
  )

  const setLocale = useCallback((locale: Locale) => store.setSettings({ locale }), [store])
  const setBoardColour = useCallback((boardColour: BoardColour) => store.setSettings({ boardColour }), [store])
  const setBoardScene = useCallback((boardScene: BoardScene) => store.setSettings({ boardScene }), [store])
  const setBoardMotion = useCallback((boardMotion: boolean) => store.setSettings({ boardMotion }), [store])
  const setUsage = useCallback((usage: boolean) => store.setSettings({ usage }), [store])

  const back = useCallback(() => backOrHome(router, settings.locale), [router, settings.locale])

  return {
    t,
    locale: settings.locale,
    localeOptions,
    setLocale,
    boardColour: settings.boardColour,
    setBoardColour,
    boardScene: settings.boardScene ?? 'velvet',
    setBoardScene,
    boardMotion: settings.boardMotion !== false,
    setBoardMotion,
    usage: store.ready && usageOn(settings),
    setUsage,
    back,
  }
}
