// Under the row being read on the Storyteller's sheets, one quiet link opens the character's card:
// its token, team and edition, its ability, its own reminders, each naming the seats it lies on
// and ready to put on a seat, and, when online, the official wiki's summary, examples and how to
// run it, with names in their team's colour, then a link to the page. The row itself stays as it
// was. A reminder's tap closes the card, puts the paper away and lets the ring take the tap that says where it goes,
// then brings the paper back to the same row. It only places a token, as the seat menu does.
import { memo, useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { CharacterId, Locale, Team, Translate, UiKey } from '../../content'
import { character, gameText } from '../../content'
import type { Grimoire } from '../../engine'
import { AbilityText } from '../../ui/AbilityText'
import { focusRingProps } from '../../ui/Button'
import { ReminderChip } from '../../ui/ReminderChip'
import { Sheet } from '../../ui/Sheet'
import { TextLink } from '../../ui/TextLink'
import { Token } from '../../ui/Token'
import { font, palette, space, type } from '../../ui/theme'
import { readWiki, wikiPage } from './wikiPage'
import type { WikiLine, WikiSection } from './wikiPage'

const chipSize = 52

const sectionTitle = { summary: 'board.wikiSummary', howToRun: 'board.wikiHowToRun', examples: 'board.wikiExamples' } as const
const teamTitle: Record<Team, UiKey> = {
  townsfolk: 'scripts.townsfolk', outsider: 'scripts.outsiders', minion: 'scripts.minions', demon: 'scripts.demon',
  traveller: 'scripts.travellers', fabled: 'scripts.fabled', loric: 'scripts.loric',
}

const Line = ({ line }: { readonly line: WikiLine }) => {
  const words = <Text style={[type.text.body, styles.ink, styles.grow]}>
    {line.runs.map((run, at) => run.team ? <Text key={at} style={{ color: palette.teamOnPaper[run.team] }}>{run.text}</Text> : run.text)}
  </Text>
  return line.bullet ? <View style={styles.bullet}><Text style={[type.text.body, styles.ink]}>{'•'}</Text>{words}</View> : words
}

// The wiki's sections for the character on the card, once read; none while reading or offline.
const useWiki = (id: CharacterId | null): readonly WikiSection[] => {
  const [read, setRead] = useState<{ readonly id: CharacterId; readonly sections: readonly WikiSection[] } | null>(null)
  useEffect(() => {
    if (!id || !wikiPage(id) || (typeof navigator !== 'undefined' && !navigator.onLine)) return
    let current = true
    readWiki(id).then(sections => { if (current) setRead({ id, sections }) }, () => undefined)
    return () => { current = false }
  }, [id])
  return read && read.id === id ? read.sections : []
}

export const CharacterCardLink = memo(function CharacterCardLink({ id, t, width, onOpen }: {
  readonly id: CharacterId
  readonly t: Translate
  readonly width: number
  readonly onOpen: (id: CharacterId) => void
}) {
  if (!character(id).reminders.length && !wikiPage(id)) return null
  return <View style={[styles.link, { width }]}>
    <Text style={[type.text.small, styles.ink]}>
      <TextLink surface="paper" onPress={() => onOpen(id)}>{`${t('board.remindersAndWiki')} ›`}</TextLink>
    </Text>
  </View>
})

export const CharacterCard = memo(function CharacterCard({ id, board, locale, t, disabled, onClose, onPlace }: {
  readonly id: CharacterId | null
  readonly board: Grimoire
  readonly locale: Locale
  readonly t: Translate
  readonly disabled: boolean
  readonly onClose: () => void
  readonly onPlace: (id: CharacterId, reminder: string, label: string) => void
}) {
  const text = useMemo(() => gameText(locale), [locale])
  const shown = id ? character(id) : undefined
  const wiki = id ? wikiPage(id) : undefined
  const role = id ? text.role(id) : undefined
  const sections = useWiki(id)
  // The wiki says at length, and in English, what the ability says in a line, so it waits folded.
  const [unfolded, setUnfolded] = useState<CharacterId | null>(null)
  const detailed = id !== null && unfolded === id
  return <Sheet visible={id !== null} title={role?.name ?? ''} onClose={onClose} closeLabel={t('common.close')} width={400}>
    {id && shown && role ? <View style={styles.card}>
      <View style={styles.head}>
        <Token size={112} character={id} name={role.name} printName />
        <View style={styles.grow}>
          <Text style={[type.text.label, styles.kind, { color: palette.teamOnPaper[shown.team] }]}>
            {`${t(teamTitle[shown.team])} · ${text.edition(shown.edition).name}`}
          </Text>
          <Text style={[type.text.body, styles.ink, styles.ability]}><AbilityText text={role.ability} /></Text>
        </View>
      </View>
      {shown.reminders.length ? <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{t('board.characterReminders')}</Text>
        <View style={styles.chips}>
          {shown.reminders.map(reminder => {
            const label = text.reminder(reminder.name)
            const on = board.seats.filter(seat => seat.tokens.some(token => token.def[0] === id && token.def[1] === reminder.name)).map(seat => seat.name)
            return <View key={reminder.name} style={styles.chip}>
              <View style={on.length ? styles.placed : undefined}>
                <ReminderChip size={chipSize} label={label} character={id} disabled={disabled}
                  accessibilityLabel={on.length ? `${label}, ${on.join(', ')}` : label}
                  onPress={() => onPlace(id, reminder.name, label)} />
              </View>
              <Text numberOfLines={2} style={[type.text.small, styles.ink, styles.centred]}>{on.length ? on.join(', ') : '\u00a0'}</Text>
            </View>
          })}
        </View>
      </View> : null}
      {sections.length ? <View style={styles.more}>
        <Pressable {...focusRingProps('paper')} accessibilityRole="button" accessibilityState={{ expanded: detailed }}
          onPress={() => setUnfolded(detailed ? null : id)} style={styles.fold}>
          <Text style={[type.text.strong, styles.wine, styles.grow]}>{t('board.wikiSource')}</Text>
          <Text style={[type.text.strong, styles.wine]}>{detailed ? '▾' : '›'}</Text>
        </Pressable>
        {detailed ? sections.map(section => <View key={section.key} style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>{t(sectionTitle[section.key])}</Text>
          {section.lines.map((line, at) => <Line key={at} line={line} />)}
        </View>) : null}
      </View> : null}
      {wiki && (detailed || !sections.length) ? <Text style={[type.text.small, styles.muted]}>
        <TextLink surface="paper" href={wiki} external>{t('board.officialWiki')}</TextLink>
      </Text> : null}
    </View> : null}
  </Sheet>
})

const styles = StyleSheet.create({
  link: { paddingBottom: space.sm },
  card: { gap: space.lg, paddingBottom: space.md },
  head: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  grow: { flex: 1 },
  kind: { textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: space.xs },
  ability: { fontStyle: 'italic' },
  section: { gap: space.sm },
  heading: { fontFamily: font.display.semibold, fontSize: 22, lineHeight: 26, color: palette.wine },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { alignItems: 'center', width: 72, gap: space.xxs },
  placed: { opacity: 0.4 },
  bullet: { flexDirection: 'row', gap: space.sm, paddingLeft: space.xs },
  more: { gap: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.inkMuted },
  fold: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: space.sm },
  wine: { color: palette.wine },
  ink: { color: palette.ink },
  muted: { color: palette.inkMuted },
  centred: { textAlign: 'center' },
})
