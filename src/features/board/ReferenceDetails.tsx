// Under the row being read on the Storyteller's sheets, one quiet link opens the character's card:
// its ability, its own reminders, each naming the seats it lies on and ready to put on a seat,
// and a link to its page on the official wiki. The row itself stays as it was. A reminder's tap
// closes the card, puts the paper away and lets the ring take the tap that says where it goes,
// then brings the paper back to the same row. It only places a token, as the seat menu does.
import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { CharacterId, Translate } from '../../content'
import { character, characters, gameText } from '../../content'
import type { Grimoire } from '../../engine'
import { AbilityText } from '../../ui/AbilityText'
import { CharacterIcon } from '../../ui/CharacterIcon'
import { ReminderChip } from '../../ui/ReminderChip'
import { Sheet } from '../../ui/Sheet'
import { TextLink } from '../../ui/TextLink'
import { palette, space, type } from '../../ui/theme'

const chipSize = 52

// Bundled characters only: a homebrew one has no page there.
export const wikiPage = (id: CharacterId): string | undefined => characters.has(id)
  ? `https://wiki.bloodontheclocktower.com/${encodeURIComponent(character(id).name.replace(/ /g, '_'))}`
  : undefined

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
      {wiki ? <Text style={[type.text.body, styles.ink]}>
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
  centred: { textAlign: 'center' },
})
