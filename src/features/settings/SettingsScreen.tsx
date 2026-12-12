import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { Locale, Translate } from '../../content'
import { focusStyle, isFocused, isHovered } from '../../ui/Button'
import { useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { Picker } from '../../ui/Picker'
import { Screen } from '../../ui/Screen'
import { Section } from '../../ui/Section'
import { hoverWash, palette, radius, space, type } from '../../ui/theme'
import { AboutSection } from './AboutSection'
import { BoardAppearance } from './BoardAppearance'
import { useBuildVersion } from './feedback'
import { FeedbackSection } from './FeedbackSection'
import { UsageSection } from './UsageSection'
import type { SettingsView } from './useSettings'
import { useSettings } from './useSettings'

export const SettingsScreen = () => {
  const s = useSettings()
  const { t } = s
  const version = useBuildVersion()
  const languageName = s.localeOptions.find((o) => o.selected)?.name ?? ''
  // Home's feedback link opens this screen on its group, which sits below the fold on a phone.
  const { section } = useLocalSearchParams<{ section?: string }>()
  useEffect(() => {
    if (section === 'feedback') document.getElementById('settings-feedback')?.scrollIntoView({ block: 'start' })
  }, [section])
  return (
    <Screen surface="village" title={t('common.settings')} onBack={s.back} backLabel={t('common.back')}>
      <View style={styles.paper}>
        <Section label={t('common.language')}>
          <Languages t={t} options={s.localeOptions} onChange={s.setLocale} />
        </Section>

        <BoardAppearance settings={s} />

        <View id="settings-feedback" style={styles.feedback}>
          <Section label={t('common.feedback')}>
            <FeedbackSection t={t} locale={s.locale} languageName={languageName} version={version} />
          </Section>
        </View>

        <Section label={t('common.usageCounts')}>
          <UsageSection t={t} on={s.usage} onChange={s.setUsage} />
        </Section>

        <Section label={t('common.about')}>
          <AboutSection t={t} version={version} />
        </Section>
      </View>
    </Screen>
  )
}

// A language's code, short unless two bundled variants share it: nb, but es and es-419. A name
// that already ends in a parenthesis takes the code inside it.
const withCode = (name: string, locale: Locale, options: SettingsView['localeOptions']) => {
  const language = locale.split('-')[0]!
  // A non-breaking hyphen keeps es-419 on one line when the name wraps.
  const code = (options.filter((o) => o.locale.split('-')[0] === language).length > 1 ? locale : language).replace('-', '\u2011')
  return name.endsWith(')') ? `${name.slice(0, -1)}, ${code})` : `${name} (${code})`
}

// One row names the chosen language. The whole list would crowd the page, so it opens in the
// shared picker as one short line per language: its own name and its code.
const Languages = ({ t, options, onChange }: {
  readonly t: Translate
  readonly options: SettingsView['localeOptions']
  readonly onChange: (locale: Locale) => void
}) => {
  const [open, setOpen] = useState(false)
  const focusVisible = useFocusVisible()
  const current = options.find((o) => o.selected)
  return (
    <>
      <Pressable accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel={`${t('common.language')}, ${current?.name ?? ''}`}
        onPress={() => setOpen(true)}
        style={(state) => [styles.languageRow, isHovered(state) && { backgroundColor: hoverWash.paper },
          state.pressed && { backgroundColor: palette.paperPressed },
          focusStyle(palette, isFocused(state) && focusVisible, 'paper')]}>
        <Icon name="letters" color={palette.wine} size={24} />
        <span lang={current?.locale} style={{ flex: 1, minWidth: 0, display: 'block', textAlign: 'start' }}><Text style={[type.text.strong, styles.languageName]}>{current?.name}</Text></span>
        <Icon name="chevronRight" color={palette.wine} size={19} />
      </Pressable>
      <Picker visible={open} title={t('common.language')} onClose={() => setOpen(false)} closeLabel={t('common.close')}
        rows={options.map((o) => ({ id: o.locale, name: withCode(o.name, o.locale, options), lang: o.locale }))}
        selected={current ? [current.locale] : []}
        onPick={(id) => {
          setOpen(false)
          const picked = options.find((o) => o.locale === id)
          if (picked) onChange(picked.locale)
        }} />
    </>
  )
}

const styles = StyleSheet.create({
  paper: { gap: space.xl },
  // Opened from Home, the group stops a little below the top instead of under its edge.
  feedback: { scrollMarginTop: space.lg } as object,
  languageRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.md, paddingVertical: space.sm,
    borderWidth: 1, borderColor: palette.fieldEdge, borderRadius: radius.control,
  },
  languageName: { color: palette.ink },
})
