import { useLocalSearchParams } from 'expo-router'
import type { ReactNode } from 'react'
import { useEffect, useId, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'

import type { Locale, Translate } from '../../content'
import { boardColours, boardScenes } from '../../content'
import { BoardBackground } from '../../ui/BoardBackground'
import { focusStyle, isFocused, isHovered } from '../../ui/Button'
import { useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { grain } from '../../ui/InkTexture'
import { useReducedMotion } from '../../ui/motion'
import { Picker } from '../../ui/Picker'
import { Screen } from '../../ui/Screen'
import { Section } from '../../ui/Section'
import { Switch } from '../../ui/Switch'
import { focusRing, hoverWash, motion, palette, radius, space, type } from '../../ui/theme'
import { velvetArt } from '../../ui/Velvet'
import { AboutSection } from './AboutSection'
import { useBuildVersion } from './feedback'
import { FeedbackSection } from './FeedbackSection'
import { UsageSection } from './UsageSection'
import type { SettingsView } from './useSettings'
import { useSettings } from './useSettings'

export const SettingsScreen = () => {
  const s = useSettings()
  const { t } = s
  const version = useBuildVersion()
  const reduced = useReducedMotion()
  const canAnimate = s.boardScene !== 'velvet' && !reduced
  const languageName = s.localeOptions.find((o) => o.selected)?.name ?? ''
  // Home's feedback link opens this screen on its group, which sits below the fold on a phone.
  const { section } = useLocalSearchParams<{ section?: string }>()
  useEffect(() => {
    if (section === 'feedback') document.getElementById('settings-feedback')?.scrollIntoView({ block: 'start' })
  }, [section])
  return (
    <Screen surface="village" title={t('common.settings')} onBack={s.back} backLabel={t('common.back')}>
      <SettingsStyles />
      <View style={styles.paper}>
        <Section label={t('common.language')}>
          <Languages t={t} options={s.localeOptions} onChange={s.setLocale} />
        </Section>

        <Section label={t('common.grimoireStyle')}>
          <Swatches label={t('common.grimoireStyle')} options={boardColours} selected={s.boardColour} onChange={s.setBoardColour}
            nameOf={key => t(`common.velvet_${key}`)}
            preview={key => <Image source={velvetArt[key]} resizeMode="cover" style={styles.fabric} accessible={false} />} />
        </Section>

        <Section label={t('common.boardBackground')}>
          <Swatches label={t('common.boardBackground')} options={boardScenes} selected={s.boardScene} onChange={s.setBoardScene}
            nameOf={key => t(`common.scene_${key}`)}
            preview={key => <BoardBackground colour={s.boardColour} scene={key} animate={s.boardMotion && key === s.boardScene} />} />
          <Switch label={t('common.boardMotion')} checked={canAnimate && s.boardMotion} disabled={!canAnimate} onChange={s.setBoardMotion} />
        </Section>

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

// Native radios, as in Segment, give the swatches one tab stop and arrow-key selection.
const Swatches = <Key extends string>({ label, options, selected, onChange, nameOf, preview }: {
  readonly label: string
  readonly options: readonly Key[]
  readonly selected: Key
  readonly onChange: (key: Key) => void
  readonly nameOf: (key: Key) => string
  readonly preview: (key: Key) => ReactNode
}) => {
  const name = useId()
  return (
    <div className="settings-swatch-frame">
      <div className="settings-swatches" role="radiogroup" aria-label={label}>
        {options.map((key) => (
          <label key={key} className="settings-swatch">
            <input type="radio" name={name} value={key} checked={selected === key} onChange={() => onChange(key)} />
            <span className="settings-fabric" aria-hidden="true">
              {preview(key)}
              <span className="settings-check" aria-hidden="true"><Icon name="check" color={palette.wine} size={18} /></span>
            </span>
            <span className="settings-swatch-name">{nameOf(key)}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

// The swatches go to one row once there is room for four without cramping the names. A container
// query decides before paint, by the panel's width rather than the window's.
const SettingsStyles = () => <style href="grimoire-settings" precedence="default">{`
  .settings-swatch-frame { container: settings-swatches / inline-size; }
  .settings-swatches { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: ${space.sm}px; }
  @container settings-swatches (min-width: 520px) { .settings-swatches { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .settings-swatch {
    position: relative; display: flex; flex-direction: column; min-width: 0; cursor: pointer;
    border: 1px solid ${palette.fieldEdge}; border-radius: ${radius.control}px; overflow: hidden;
    -webkit-tap-highlight-color: transparent;
    transition: border-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .settings-swatch input { position: absolute; width: 1px; height: 1px; opacity: 0; margin: 0; }
  .settings-swatch:hover { border-color: ${palette.ink}; }
  .settings-swatch:active { opacity: ${motion.pressedOpacity}; }
  .settings-swatch:has(input:focus-visible) { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  .settings-swatch:has(input:checked) { border-color: ${palette.wine}; }
  .settings-fabric { position: relative; display: block; height: clamp(64px, 18cqw, 88px); overflow: hidden; }
  .settings-fabric [data-scene="roofs"] { top: -190%; bottom: -30%; }
  .settings-fabric [data-scene="woodland"] { bottom: -294%; }
  .settings-fabric [data-scene="dial"] { inset: -35% 0; }
  .settings-swatch-name {
    display: flex; flex: 1; align-items: center; justify-content: center;
    padding: ${space.xs}px ${space.sm}px; text-align: center; overflow-wrap: anywhere;
    font: ${type.text.strong.fontSize}px/${type.text.strong.lineHeight}px ${type.text.strong.fontFamily};
    color: ${palette.ink};
    transition: background-color ${motion.duration.mark}ms ${motion.css.ease}, color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .settings-swatch:has(input:checked) .settings-swatch-name { background: ${palette.wine} ${grain}; color: ${palette.text}; }
  .settings-check {
    position: absolute; top: ${space.sm}px; right: ${space.sm}px; width: 24px; height: 24px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; background: ${palette.parchment};
    opacity: 0; transform: scale(0.8);
    transition: opacity ${motion.duration.mark}ms ${motion.css.ease}, transform ${motion.duration.mark}ms ${motion.css.ease};
  }
  .settings-swatch:has(input:checked) .settings-check { opacity: 1; transform: none; }
  @media (prefers-reduced-motion: reduce) {
    .settings-swatch, .settings-swatch-name { transition: none; }
    .settings-check { transform: none; transition: opacity ${motion.duration.fade}ms linear; }
  }
`}</style>

const styles = StyleSheet.create({
  paper: { gap: space.xl },
  // Opened from Home, the group stops a little below the top instead of under its edge.
  feedback: { scrollMarginTop: space.lg } as object,
  // A close crop shows the weave instead of shrinking the whole board into a flat colour.
  fabric: { position: 'absolute', width: '300%', height: '300%', left: '-100%', top: '-100%' },
  languageRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.md, paddingVertical: space.sm,
    borderWidth: 1, borderColor: palette.fieldEdge, borderRadius: radius.control,
  },
  languageName: { color: palette.ink },
})
