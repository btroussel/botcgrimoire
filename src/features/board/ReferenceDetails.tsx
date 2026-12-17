// Under the row being read on the Storyteller's sheets, one quiet link opens the character's card:
// its ability, its own reminders, each naming the seats it lies on and ready to put on a seat,
// the official wiki's summary, how to run it and a few examples when online, and a link to the
// page. The row itself stays as it was. A reminder's tap
// closes the card, puts the paper away and lets the ring take the tap that says where it goes,
// then brings the paper back to the same row. It only places a token, as the seat menu does.
import { memo, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { CharacterId, Translate } from '../../content'
import { character, gameText } from '../../content'
import type { Grimoire } from '../../engine'
import { AbilityText } from '../../ui/AbilityText'
import { CharacterIcon } from '../../ui/CharacterIcon'
import { ReminderChip } from '../../ui/ReminderChip'
import { Sheet } from '../../ui/Sheet'
import { focusRingProps } from '../../ui/Button'
import { TextLink } from '../../ui/TextLink'
import { palette, space, type } from '../../ui/theme'
import { readWiki, wikiPage } from './wikiPage'
import type { WikiSection } from './wikiPage'

const chipSize = 52

const sectionTitle = { summary: 'board.wikiSummary', howToRun: 'board.wikiHowToRun', examples: 'board.wikiExamples' } as const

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

export const CharacterCard = memo(function CharacterCard({ id, board, text, t, disabled, onClose, onPlace }: {
  readonly id: CharacterId | null
  readonly board: Grimoire
  readonly text: ReturnType<typeof gameText>
  readonly t: Translate
  readonly disabled: boolean
  readonly onClose: () => void
  readonly onPlace: (id: CharacterId, reminder: string, label: string) => void
}) {
  const shown = id ? character(id) : undefined
  const wiki = id ? wikiPage(id) : undefined
  const role = id ? text.role(id) : undefined
  const sections = useWiki(id)
  // The wiki's parts stay folded to one line each, and one opens at a time.
  const [unfolded, setUnfolded] = useState<{ readonly id: CharacterId | null; readonly key: WikiSection['key'] } | null>(null)
  const open = unfolded?.id === id ? unfolded.key : null
  return <Sheet visible={id !== null} title={role?.name ?? ''} onClose={onClose} closeLabel={t('common.close')} width={400}>
    {id && shown && role ? <View style={styles.card}>
      <View style={styles.head}>
        <CharacterIcon id={id} size={56} />
        <Text style={[type.text.body, styles.ink, styles.ability]}><AbilityText text={role.ability} /></Text>
      </View>
      {shown.reminders.length ? <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.text.label, styles.heading]}>{t('board.characterReminders')}</Text>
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
      {sections.length ? <View style={styles.folds}>
        {sections.map(section => {
          const unfold = open === section.key
          return <View key={section.key} style={styles.fold}>
            <Pressable {...focusRingProps('paper')} accessibilityRole="button" accessibilityState={{ expanded: unfold }}
              onPress={() => setUnfolded(unfold ? null : { id, key: section.key })} style={styles.foldHead}>
              <Text style={[type.text.label, styles.heading]}>{t(sectionTitle[section.key])}</Text>
              <Text style={[type.text.label, styles.heading]}>{unfold ? '▾' : '›'}</Text>
            </Pressable>
            {unfold ? section.lines.map((line, at) => <Text key={at} style={[type.text.small, styles.ink, line.bullet && styles.bullet]}>
              {line.bullet ? `• ${line.text}` : line.text}
            </Text>) : null}
          </View>
        })}
      </View> : null}
      {wiki ? <Text style={[type.text.body, styles.ink]}>
        {sections.length ? <Text style={[type.text.small, styles.muted]}>{`${t('board.wikiSource')} · `}</Text> : null}
        <TextLink surface="paper" href={wiki} external>{t('board.officialWiki')}</TextLink>
      </Text> : null}
    </View> : null}
  </Sheet>
})

const styles = StyleSheet.create({
  link: { paddingBottom: space.sm },
  card: { gap: space.md, paddingBottom: space.md },
  head: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  ability: { flex: 1 },
  section: { gap: space.sm },
  heading: { color: palette.inkMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { alignItems: 'center', width: 72, gap: space.xxs },
  placed: { opacity: 0.4 },
  ink: { color: palette.ink },
  muted: { color: palette.inkMuted },
  bullet: { paddingLeft: space.sm },
  folds: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.inkMuted },
  fold: { gap: space.xs, paddingBottom: space.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.inkMuted },
  foldHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 },
  centred: { textAlign: 'center' },
})
