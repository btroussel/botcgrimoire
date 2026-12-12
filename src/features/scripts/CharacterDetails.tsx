import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { useStore } from '../../store'
import { AbilityText } from '../../ui/AbilityText'
import { Icon } from '../../ui/icons'
import { ReminderChip } from '../../ui/ReminderChip'
import { palette, space, type } from '../../ui/theme'
import type { CharacterDraft } from './character'
import { teamWords } from './character'

type Detail = 'reminders' | 'first' | 'other' | 'jinx'

// A single star on the first night and a pair on later nights.
const Mark = ({ kind }: { readonly kind: Detail }) => {
  if (kind === 'jinx' || kind === 'reminders') return <Icon name={kind === 'jinx' ? 'link' : 'token'} color={palette.wine} size={22} />
  return (
    <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill={palette.wine} style={{ flexShrink: 0 }}>
      <path d="M12 2.8a9.3 9.3 0 1 0 9.2 12.4C13.4 18.5 6.7 9.8 12 2.8Z" fill="none" stroke={palette.wine} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="m17 1.7 1.1 3.2 3.2 1.2-3.2 1.1-1.1 3.3-1.1-3.3-3.2-1.1 3.2-1.2Z" />
      {kind === 'other' && <path d="m20.6 8.9.8 2.1 2.1.8-2.1.7-.8 2.1-.7-2.1-2.1-.7 2.1-.8Z" />}
    </svg>
  )
}

export const DetailHeading = ({ kind, title }: { readonly kind: Detail; readonly title: string }) => (
  <View style={styles.heading}>
    <Mark kind={kind} />
    <Text style={[type.display.band, styles.title]}>{title}</Text>
  </View>
)

// Keep the controls mounted when folded so an exact night order keeps its filter and place.
export const CharacterDetail = ({ kind, title, summary, children }: {
  readonly kind: Detail
  readonly title: string
  readonly summary: string
  readonly children: ReactNode
}) => {
  const [open, setOpen] = useState(false)
  const id = useId()
  const section = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (open) section.current?.scrollIntoView({ block: 'nearest' })
  }, [open])
  return (
    <div ref={section} className="editor-detail">
      <button type="button" className="editor-line" aria-label={title} aria-expanded={open} aria-controls={id} aria-describedby={id + '-summary'} onClick={() => setOpen(!open)}>
        <div className="editor-line-words">
          <DetailHeading kind={kind} title={title} />
          <span id={id + '-summary'}>{summary}</span>
        </div>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} color={palette.wine} size={18} />
      </button>
      <div id={id} hidden={!open}>
        <View style={styles.fields}>{children}</View>
      </div>
    </div>
  )
}

// Only what will reach the script. In particular a disabled wake may still have an
// instruction in the form, and an empty reminder still has a place to type.
export const CharacterPreview = ({ draft, token, art, first, other, partner }: {
  readonly draft: CharacterDraft
  readonly token: ReactNode
  readonly art: (size: number) => ReactNode
  readonly first: string
  readonly other: string
  readonly partner: string
}) => {
  const { t } = useStore()
  const reminders = draft.reminders.map(r => r.trim()).filter(Boolean)
  const entry = (kind: Detail, title: string, value: string, note: string) => (
    <View style={styles.entry}>
      <DetailHeading kind={kind} title={title} />
      <Text style={[type.text.strong, styles.text]}>{value}</Text>
      {note.trim() ? <Text style={[type.text.body, styles.text]}>{note.trim()}</Text> : null}
    </View>
  )
  return (
    <View role="region" aria-label={t('scripts.preview')} style={styles.preview}>
      {token}
      <View style={styles.intro}>
        <Text style={[type.display.page, styles.centred, { color: palette.teamOnPaper[draft.team] }]}>{draft.name.trim() || t('scripts.newCharacter')}</Text>
        <Text style={[type.text.strong, styles.centred, { color: palette.inkMuted }]}>{teamWords(t)[draft.team]}</Text>
      </View>
      <Text style={[type.text.body, styles.centred]}>
        <AbilityText text={draft.ability.trim() || t('scripts.abilityNeeded')} />
      </Text>
      {draft.setup && <Text style={[type.text.strong, styles.centred]}>{t('scripts.setupFlag')}</Text>}
      {reminders.length > 0 && (
        <View style={styles.chips}>
          {reminders.map((label, i) => <ReminderChip key={i} size={72} label={label} art={art(42)} />)}
        </View>
      )}
      {draft.firstNight !== undefined && entry('first', t('scripts.firstNight'), first, draft.firstNightReminder)}
      {draft.otherNight !== undefined && entry('other', t('scripts.otherNights'), other, draft.otherNightReminder)}
      {draft.jinxWith !== undefined && entry('jinx', t('scripts.characterJinx'), partner, draft.jinxReason)}
    </View>
  )
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', gap: space.md, alignItems: 'center', maxWidth: '100%' },
  title: { color: palette.wine, flexShrink: 1 },
  fields: { gap: space.md, paddingBottom: space.lg },
  preview: { alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  intro: { gap: space.xs },
  centred: { textAlign: 'center', color: palette.ink },
  chips: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: space.sm },
  entry: { alignSelf: 'stretch', gap: space.xs, paddingTop: space.md, borderTopColor: palette.parchmentShade, borderTopWidth: 1 },
  text: { color: palette.ink },
})
