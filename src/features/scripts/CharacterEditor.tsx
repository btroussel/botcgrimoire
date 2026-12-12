// Writing a homebrew character (docs/app.md, Scripts): its token as it will look on the board,
// which is also where its images are chosen, the schema's fields, its reminder tokens, when it
// wakes and its one jinx. A changed draft is kept on the device until it is saved or discarded,
// and leaving it in the app asks first. Saving hands the record back; the screen that opened the
// editor decides where it goes.
import { useId, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import type { Alignment, Homebrew, Team } from '../../content'
import { teamSide } from '../../content'
import { tokenArt } from '../../content/generated/art'
import { mintCharacterId, useStore } from '../../store'
import { pickFile } from '../../store/browser'
import type { Listed } from '../../store/scriptSheet'
import { sheetTeams, teamLabels } from '../../store/scriptSheet'
import { usePhone } from '../../ui/breakpoint'
import { Button, focusStyle, isFocused } from '../../ui/Button'
import { CharacterIcon, useEvilCopies } from '../../ui/CharacterIcon'
import { Confirm } from '../../ui/Confirm'
import { evilCopy } from '../../ui/evilTint'
import { Field } from '../../ui/Field'
import { useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { Screen } from '../../ui/Screen'
import { Section } from '../../ui/Section'
import { PrintedName } from '../../ui/Token'
import { TokenDisc } from '../../ui/TokenDisc'
import { border, focusRing, gutter, hoverWash, motion, palette, radius, space, touch, type } from '../../ui/theme'
import type { CharacterDraft } from './character'
import { characterOf, characterProblem, draftOfCharacter, imageForTeam, imageOf, imagesOf, limits, nightSteps, sameCharacterDraft, shownImage, teamWords } from './character'
import { composeRoster, recordsOf } from './compose'
import { keepCharacter, useKept } from './drafts'
import { iconFromFile } from './image'
import { NightPlacement } from './NightPlacement'
import { ReminderTokens } from './ReminderTokens'

export interface CharacterEditorProps {
  readonly initial?: Homebrew // editing a saved one; a new character otherwise
  readonly resume?: CharacterDraft // the kept draft to go on with, changed from initial
  readonly script?: readonly string[] // the ids on the script it is written for, whose night order it is placed in
  readonly homebrew?: readonly Homebrew[] // that script's homebrew characters, in its order, which it can wake after
  readonly onBack: () => void
  readonly onSave: (character: Homebrew) => Promise<unknown>
  readonly onDelete?: () => void
}

const previewSize = 148

export const CharacterEditor = ({ initial, resume, script, homebrew, onBack, onSave, onDelete }: CharacterEditorProps) => {
  const store = useStore()
  const { t } = store
  const locale = store.settings.locale
  const pad = usePhone() ? gutter.phone : gutter.tablet
  const start = useMemo(() => draftOfCharacter(initial, homebrew), [initial, homebrew])
  const [draft, setDraft] = useState<CharacterDraft>(resume ?? start)
  const [leaving, setLeaving] = useState(false)
  const [imageError, setImageError] = useState(false)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [flippedShown, setFlippedShown] = useState(false) // the token previewed on the other side
  const set = (patch: Partial<CharacterDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const markers = useMemo(() => ({ dusk: t('scripts.dusk'), minionInfo: t('scripts.minionInfo'), demonInfo: t('scripts.demonInfo'), dawn: t('scripts.dawn') }), [t])
  const first = useMemo(() => nightSteps('first', locale, markers), [locale, markers])
  const other = useMemo(() => nightSteps('other', locale, markers), [locale, markers])
  const onScript = useMemo(() => (script ? new Set(script) : undefined), [script])
  const placing = { ...(onScript ? { script: onScript } : {}), ...(homebrew ? { homebrew } : {}), ...(initial ? { self: initial.id } : {}) }
  // Opened from a script, it jinxes with a character on that script, since the jinx shows only
  // when both are; from the list, with any character the app knows.
  const records = useMemo(() => recordsOf(homebrew, store.characters.map((c) => c.character)), [homebrew, store.characters])
  const jinxable = useMemo(
    () => composeRoster(locale, records).filter((c) => c.id !== initial?.id && (onScript === undefined || onScript.has(c.id))),
    [locale, records, initial, onScript],
  )

  const problem = characterProblem(draft)
  const changed = !sameCharacterDraft(draft, start)
  useKept(keepCharacter, useMemo(() => (changed ? { draft, ...(initial ? { initial } : {}) } : undefined), [changed, draft, initial]))
  const back = () => (changed ? setLeaving(true) : onBack())
  // Saved, the kept draft goes; failed, it stays, and so does the editor, saying so.
  const save = () => {
    if (problem || saving) return
    const taken = new Set(store.characters.map((c) => c.character.id))
    setSaving(true)
    setSaveFailed(false)
    onSave(characterOf(draft, initial?.id ?? mintCharacterId(draft.name, (id) => taken.has(id)), initial, homebrew)).then(() => keepCharacter(undefined), () => {
      setSaving(false)
      setSaveFailed(true)
    })
  }

  const images = imagesOf(draft.image, draft.team)
  const own = teamSide(draft.team) // nothing for a Fabled or Loric, which never changes side
  const otherSide: Alignment | undefined = own === undefined ? undefined : own === 'good' ? 'evil' : 'good'
  // The other side has an image of its own only once the main one exists, as the schema lists it second.
  const flipped = flippedShown && otherSide !== undefined && images.main !== undefined ? otherSide : undefined

  // The image chosen is for the side the token shows.
  const chooseImage = async () => {
    setImageError(false)
    const file = await pickFile('image/*')
    if (!file) return
    setReading(true)
    try {
      const uri = await iconFromFile(file)
      setDraft((d) => {
        const now = imagesOf(d.image, d.team)
        return { ...d, image: imageOf(flipped ? { ...now, flipped: uri } : { main: uri, ...(now.flipped ? { flipped: now.flipped } : {}) }, d.team) }
      })
    } catch {
      setImageError(true)
    } finally {
      setReading(false)
    }
  }

  useEvilCopies()
  const image = shownImage(images.main)
  // A good character with no evil image is drawn evil from a red copy of its main one, as on the board.
  const tinted = own === 'good' && images.flipped === undefined && image !== undefined
  // The character's art at any size: its own image, or its team's icon until it has one. On the
  // other side, its image for that side, or the main one, as the board falls back.
  const art = (size: number, side?: Alignment) => {
    const uri = !side ? image : tinted ? (evilCopy(image)?.uri ?? image) : shownImage(images.flipped ?? images.main)
    return uri
      ? <img src={uri} alt="" draggable={false} width={size} height={size} style={{ width: size, height: size, objectFit: 'contain' }} />
      : <CharacterIcon id="" team={draft.team} size={size} {...(side ? { tint: side } : {})} />
  }
  const reminders = draft.reminders.filter((r) => r.trim() !== '').length
  const instruction = (value: string, onChange: (text: string) => void) =>
    <Field label={t('scripts.nightInstruction')} value={value} maxLength={limits.instruction} multiline lines={2} onChange={onChange} />

  return (
    <Screen surface="paper" scroll={false} title={t(initial ? 'scripts.editCharacter' : 'scripts.newCharacter')} onBack={back} backLabel={t('common.back')}>
      <EditorStyles />
      <View style={styles.fill}>
        <ScrollView style={styles.fill} contentContainerStyle={{ padding: pad }} keyboardShouldPersistTaps="handled">
          <div className="editor-form">
            <View style={styles.identity}>
              <div className="editor-head">
                <div className="editor-preview">
                  <TokenPreview name={draft.name} art={art(previewSize * 0.64, flipped)} disabled={reading}
                    label={flipped ? t(flipped === 'good' ? 'scripts.chooseGoodImage' : 'scripts.chooseEvilImage') : t(image ? 'scripts.changeImage' : 'scripts.chooseImage')}
                    onPress={() => void chooseImage()}
                    markers={[
                      ...(draft.firstNight !== undefined ? ['firstnight'] : []),
                      ...(draft.otherNight !== undefined ? ['othernight'] : []),
                      ...(draft.setup ? ['setup'] : []),
                      ...(reminders > 0 ? [`count_${Math.min(7, reminders)}`] : []),
                    ]} />
                  {own !== undefined && otherSide !== undefined && images.main !== undefined ? (
                    <SideChoice label={t('scripts.imageSide')} sides={[own, otherSide]} value={flipped ?? own} words={{ good: t('board.good'), evil: t('board.evil') }}
                      art={(side) => art(sideIcon, side === own ? undefined : side)} onChange={(side) => setFlippedShown(side !== own)} />
                  ) : null}
                  {flipped === undefined && draft.image !== undefined
                    ? <Button label={t(images.flipped ? 'scripts.removeImages' : 'scripts.removeImage')} onPress={() => { setFlippedShown(false); set({ image: undefined }) }} variant="text" surface="paper" />
                    : null}
                  {flipped !== undefined && images.flipped !== undefined
                    ? <Button label={t('scripts.useSameImage')} onPress={() => set({ image: images.main })} variant="text" surface="paper" />
                    : null}
                  {flipped !== undefined && images.flipped === undefined
                    ? <Text style={[type.text.small, styles.centred, { color: palette.inkMuted }]}>{t(tinted ? 'scripts.tintedImageHint' : 'scripts.sameImageHint')}</Text>
                    : null}
                  {imageError ? <Text accessibilityRole="alert" style={[type.text.small, styles.centred, { color: palette.danger }]}>{t('scripts.imageUnreadable')}</Text> : null}
                </div>
                <View style={styles.identity}>
                  <Field label={t('scripts.characterName')} value={draft.name} maxLength={limits.name} onChange={(name) => set({ name })} />
                  <Field label={t('scripts.characterAbility')} value={draft.ability} maxLength={limits.ability} multiline lines={2} onChange={(ability) => set({ ability })} />
                </View>
              </div>
              <TeamChoice label={t('scripts.filterTeam')} value={draft.team} words={teamWords(t)}
                onChange={(team) => setDraft((d) => ({ ...d, team, image: imageForTeam(d.image, d.team, team) }))} />
              <label className="editor-toggle">
                <span style={toggleLabel}>{t('scripts.setupFlag')}</span>
                <input type="checkbox" role="switch" className="editor-switch" checked={draft.setup} onChange={(event) => set({ setup: event.target.checked })} />
              </label>
            </View>

            <Section label={t('scripts.characterReminders')}>
              <ReminderTokens reminders={draft.reminders} art={art} onChange={(list) => set({ reminders: list })}
                words={{
                  add: t('scripts.addReminder'),
                  text: (n) => t('scripts.reminderText', { n }),
                  remove: (name) => t('scripts.removeReminder', { name }),
                  placeholder: t('scripts.reminderPlaceholder'),
                }} />
            </Section>

            <Section label={t('scripts.firstNight')}>
              <NightPlacement label={t('scripts.firstNight')} night="first" steps={first} {...placing} position={draft.firstNight}
                name={draft.name} team={draft.team} token={art(32)} onPosition={(firstNight) => set({ firstNight })}>
                {instruction(draft.firstNightReminder, (firstNightReminder) => set({ firstNightReminder }))}
              </NightPlacement>
            </Section>
            <Section label={t('scripts.otherNights')}>
              <NightPlacement label={t('scripts.otherNights')} night="other" steps={other} {...placing} position={draft.otherNight}
                name={draft.name} team={draft.team} token={art(32)} onPosition={(otherNight) => set({ otherNight })}>
                {instruction(draft.otherNightReminder, (otherNightReminder) => set({ otherNightReminder }))}
              </NightPlacement>
            </Section>
            <Section label={t('scripts.characterJinx')}>
              <JinxChoice label={t('scripts.jinxWith')} none={t('scripts.noJinx')} hint={t('scripts.jinxHint')} teams={teamLabels(t)}
                value={draft.jinxWith} choices={jinxable} onChange={(jinxWith) => set({ jinxWith })} />
              {draft.jinxWith !== undefined
                ? <Field label={t('scripts.jinxReason')} value={draft.jinxReason} maxLength={limits.jinx} multiline lines={2} onChange={(jinxReason) => set({ jinxReason })} />
                : null}
            </Section>
            {onDelete ? <Button label={t('scripts.deleteCharacterConfirm')} icon="trash" onPress={onDelete} variant="dangerText" surface="paper" style={styles.delete} /> : null}
          </div>
        </ScrollView>

        {/* Give Save its own space so a field above the keyboard scrolls clear of the whole button,
            even when the label wraps. Delete stays at the end of the form. */}
        <View style={[styles.bar, { paddingHorizontal: pad }]}>
          {saveFailed ? <Text accessibilityRole="alert" style={[type.text.small, styles.failed, { color: palette.danger }]}>{t('scripts.characterSaveFailed')}</Text> : null}
          <Button label={t('scripts.saveCharacter')} icon="check" onPress={save} variant="primary" surface="paper" disabled={problem !== undefined || saving}
            {...(problem ? { hintOnPress: t(`scripts.${problem}`) } : {})} />
        </View>
      </View>
      <Confirm page
        visible={leaving}
        title={t('scripts.discardTitle')}
        message={t('scripts.discardCharacterMessage')}
        confirmLabel={t('scripts.discardConfirm')}
        cancelLabel={t('scripts.keepEditing')}
        danger
        onCancel={() => setLeaving(false)}
        onConfirm={() => { setLeaving(false); keepCharacter(undefined); onBack() }}
      />
    </Screen>
  )
}

// The token as the board will draw it, using the draft. The pencil marks where to choose its image.
const TokenPreview = ({ name, art, markers, label, disabled, onPress }: {
  readonly name: string
  readonly art: ReactNode
  readonly markers: readonly string[]
  readonly label: string
  readonly disabled: boolean
  readonly onPress: () => void
}) => {
  const focusVisible = useFocusVisible()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={(state) => [{ borderRadius: previewSize / 2 }, focusStyle(palette, isFocused(state) && focusVisible, 'paper'), { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
      <TokenDisc size={previewSize}>
        {tokenArt.character_bg ? <img src={tokenArt.character_bg.uri} alt="" draggable={false} width={previewSize} height={previewSize} style={fillImage} /> : null}
        {markers.map((marker) => <Image key={marker} source={tokenArt[marker]} style={StyleSheet.absoluteFill} resizeMode="contain" accessible={false} />)}
        <View style={[styles.centre, { transform: [{ translateY: -previewSize * 0.035 }] }]}>{art}</View>
        {name.trim() ? <PrintedName name={name.trim()} size={previewSize} color={palette.ink} /> : null}
      </TokenDisc>
      <View style={[styles.badge, { backgroundColor: palette.wine }]}>
        <Icon name="edit" color={palette.text} size={18} />
      </View>
    </Pressable>
  )
}

const ChoiceMark = () => <span className="editor-check"><Icon name="check" color={palette.text} size={16} /></span>

// Each native radio covers its tile so a tap on the icon lands on the radio itself.
// The two good teams stay together, as do the evil ones. Travellers, Fabled and Loric
// share the last row at any width.
const TeamChoice = ({ label, value, words, onChange }: {
  readonly label: string
  readonly value: Team
  readonly words: Readonly<Record<Team, string>>
  readonly onChange: (team: Team) => void
}) => {
  const name = useId()
  return (
    <View style={styles.teamGroup}>
      <Text style={[type.text.small, { color: palette.inkMuted }]}>{label}</Text>
      <div className="editor-teams" role="radiogroup" aria-label={label}>
        {sheetTeams.map((team) => (
          <label key={team} className="editor-team">
            <input type="radio" name={name} value={team} checked={team === value} aria-label={words[team]} onChange={() => onChange(team)} />
            <CharacterIcon id="" team={team} size={teamIcon} />
            <span className="editor-team-name" style={{ color: palette.teamOnPaper[team] }}>{words[team]}</span>
            {team === value ? <ChoiceMark /> : null}
          </label>
        ))}
      </div>
    </View>
  )
}

const teamIcon = 20

// Which side the token preview shows, the team's own first, each tile with that side's art. The
// choice decides which image a tap on the token replaces. Native radios, as for the teams.
const SideChoice = ({ label, sides, value, words, art, onChange }: {
  readonly label: string
  readonly sides: readonly [Alignment, Alignment]
  readonly value: Alignment
  readonly words: Readonly<Record<Alignment, string>>
  readonly art: (side: Alignment) => ReactNode
  readonly onChange: (side: Alignment) => void
}) => {
  const name = useId()
  return (
    <div className="editor-sides" role="radiogroup" aria-label={label}>
      {sides.map((side) => (
        <label key={side} className="editor-side">
          <input type="radio" name={name} value={side} checked={side === value} aria-label={words[side]} onChange={() => onChange(side)} />
          {art(side)}
          <span className="editor-team-name" style={{ color: side === 'good' ? palette.goodOnPaper : palette.evilOnPaper }}>{words[side]}</span>
          {side === value ? <ChoiceMark /> : null}
        </label>
      ))}
    </div>
  )
}

const sideIcon = 24

// The character it is jinxed with, by team as the sheet lists them, beside that character's icon.
// A native select, which a phone opens as its own long-list picker. The section's heading, right
// above it, is the name a reader sees. An id from an imported file
// that the app does not know stays offered under its id, so opening the form never drops it.
const JinxChoice = ({ label, none, hint, teams, value, choices, onChange }: {
  readonly label: string
  readonly none: string
  readonly hint: string
  readonly teams: Readonly<Record<Team, string>>
  readonly value: string | undefined
  readonly choices: readonly Listed[]
  readonly onChange: (id: string | undefined) => void
}) => {
  const chosen = choices.find((c) => c.id === value)
  const groups = sheetTeams.map((team) => ({ team, rows: choices.filter((c) => c.team === team) })).filter((g) => g.rows.length > 0)
  return (
    <View style={styles.jinx}>
      <View style={styles.jinxRow}>
        {value !== undefined ? <CharacterIcon id={value} size={jinxIcon} {...(chosen ? { team: chosen.team } : {})} /> : null}
        <select className="editor-select" aria-label={label} value={value ?? ''} onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)} style={selectStyle}>
          <option value="">{none}</option>
          {value !== undefined && chosen === undefined ? <option value={value}>{value}</option> : null}
          {groups.map((g) => (
            <optgroup key={g.team} label={teams[g.team]}>
              {g.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
      </View>
      <Text style={[type.text.small, { color: palette.inkMuted }]}>{hint}</Text>
    </View>
  )
}

const jinxIcon = 32

// The panel's width decides whether the token fits beside the fields before the first paint.
const EditorStyles = () => <style href="grimoire-character-editor" precedence="default">{`
  .editor-form { position: relative; container: character-editor / inline-size; display: flex; flex-direction: column; gap: ${space.xl}px; min-width: 0; }
  .editor-head { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; gap: ${space.lg}px; }
  .editor-preview { position: relative; display: flex; flex-direction: column; align-items: center; gap: ${space.sm}px; }
  .editor-teams { position: relative; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: ${space.sm}px; }
  .editor-sides { position: relative; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: ${space.sm}px; width: ${previewSize}px; }
  .editor-team, .editor-side {
    position: relative; display: flex; align-items: center; justify-content: center;
    gap: ${space.xxs}px ${space.xs}px; min-height: ${touch}px; box-sizing: border-box; padding: ${space.xs}px; cursor: pointer;
    border: 1px solid ${palette.fieldEdge}; border-radius: ${radius.control}px;
    -webkit-tap-highlight-color: transparent;
    transition: border-color ${motion.duration.mark}ms ${motion.css.ease}, background-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .editor-team { grid-column: span 6; flex-wrap: wrap; align-content: center; }
  .editor-team:nth-child(n+5) { grid-column: span 4; }
  .editor-side { flex-direction: column; }
  .editor-team input, .editor-side input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; opacity: 0; margin: 0; cursor: pointer; }
  .editor-team:hover, .editor-side:hover { background-color: ${hoverWash.paper}; }
  .editor-team:active, .editor-side:active { opacity: ${motion.pressedOpacity}; }
  .editor-team:has(input:focus-visible), .editor-side:has(input:focus-visible) { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  .editor-team:has(input:checked), .editor-side:has(input:checked) {
    border-color: ${palette.wine}; box-shadow: inset 0 0 0 1px ${palette.wine}; background-color: ${palette.paperPressed};
  }
  .editor-check {
    position: absolute; top: -${space.xs}px; right: -${space.xs}px; display: flex; align-items: center; justify-content: center;
    width: 18px; height: 18px; border-radius: 50%; background-color: ${palette.wine}; pointer-events: none;
  }
  .editor-team-name {
    max-width: 100%; text-align: center; overflow-wrap: anywhere; hyphens: auto;
    font: ${type.text.small.fontSize}px/${type.text.small.lineHeight}px ${type.text.strong.fontFamily};
  }
  .editor-toggle {
    position: relative; display: flex; align-items: center; gap: ${space.md}px; min-height: ${touch}px; cursor: pointer;
  }
  .editor-switch {
    appearance: none; -webkit-appearance: none; position: relative; flex: none; width: 46px; height: 28px; margin: 0; cursor: pointer;
    border-radius: 14px; border: ${border}px solid ${palette.inkMuted}; background-color: transparent;
    transition: background-color ${motion.duration.mark}ms ${motion.css.ease}, border-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .editor-switch::before {
    content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 10px; background-color: ${palette.inkMuted};
    transition: transform ${motion.duration.mark}ms ${motion.css.ease}, background-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .editor-switch:checked { background-color: ${palette.wine}; border-color: ${palette.wine}; }
  .editor-switch:checked::before { transform: translateX(18px); background-color: ${palette.parchment}; }
  .editor-select:focus-visible { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  .editor-switch:focus-visible { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  @container character-editor (max-width: 400px) {
    .editor-team:nth-child(n+5) { flex-direction: column; }
  }
  @container character-editor (min-width: 520px) {
    .editor-head { grid-template-columns: ${previewSize}px minmax(0, 1fr); gap: ${space.xl}px; }
    .editor-team { grid-column: span 3; }
  }
  @media (prefers-reduced-motion: reduce) {
    .editor-team, .editor-side, .editor-switch, .editor-switch::before { transition: none; }
  }
`}</style>

const fillImage: CSSProperties = { display: 'block', width: '100%', height: '100%', objectFit: 'cover' }
// A DOM span reads a bare line height as a multiple of the font size, so the measure gets its unit.
const toggleLabel: CSSProperties = {
  flex: 1, minWidth: 0, fontFamily: type.text.body.fontFamily, fontSize: type.text.body.fontSize, lineHeight: `${type.text.body.lineHeight}px`, color: palette.ink,
}

const selectStyle: CSSProperties = {
  position: 'relative', flex: 1, minWidth: 0, minHeight: touch, padding: `0 ${space.md}px`, cursor: 'pointer',
  borderRadius: radius.control, border: `1px solid ${palette.fieldEdge}`, backgroundColor: palette.paperInset, color: palette.ink,
  fontFamily: type.text.body.fontFamily, fontSize: type.text.body.fontSize,
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  identity: { gap: space.lg },
  teamGroup: { gap: space.sm },
  centred: { textAlign: 'center', maxWidth: previewSize + space.xl },
  centre: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  // Above the rim's printed name, which runs along the lower edge.
  badge: { position: 'absolute', right: space.xs, top: space.xs, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bar: { gap: space.xs, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: palette.parchmentShade },
  failed: { textAlign: 'center' },
  delete: { alignSelf: 'flex-start', maxWidth: '100%' },
  jinx: { gap: space.xs },
  jinxRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
})
