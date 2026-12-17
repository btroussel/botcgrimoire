// Under the row being read on the Storyteller's sheets: the character's own reminders, each
// naming the seats it lies on, ready to put on a seat, and a link to its page on the official
// wiki. A reminder's tap puts the paper away and lets the ring take the tap that says where it
// goes, then brings the paper back to the same row. It only places a token, as the seat menu does.
import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { CharacterId, Translate } from '../../content'
import { character, characters, gameText } from '../../content'
import type { Grimoire } from '../../engine'
import { ReminderChip } from '../../ui/ReminderChip'
import { TextLink } from '../../ui/TextLink'
import { palette, space, type } from '../../ui/theme'

const chipSize = 44

// Bundled characters only: a homebrew one has no page there.
export const wikiPage = (id: CharacterId): string | undefined => characters.has(id)
  ? `https://wiki.bloodontheclocktower.com/${encodeURIComponent(character(id).name.replace(/ /g, '_'))}`
  : undefined

export const CharacterDetails = memo(function CharacterDetails({ id, board, text, t, width, disabled, onPlace }: {
  readonly id: CharacterId
  readonly board: Grimoire
  readonly text: ReturnType<typeof gameText>
  readonly t: Translate
  readonly width: number
  readonly disabled: boolean
  readonly onPlace: (id: CharacterId, reminder: string, label: string) => void
}) {
  const reminders = character(id).reminders
  const wiki = wikiPage(id)
  if (!reminders.length && !wiki) return null
  return <View style={[styles.root, { width }]}>
    {reminders.length ? <View style={styles.chips}>
      {reminders.map(reminder => {
        const label = text.reminder(reminder.name)
        const on = board.seats.filter(seat => seat.tokens.some(token => token.def[0] === id && token.def[1] === reminder.name)).map(seat => seat.name)
        return <View key={reminder.name} style={styles.chip}>
          <ReminderChip size={chipSize} label={label} character={id} disabled={disabled}
            accessibilityLabel={on.length ? `${label}, ${on.join(', ')}` : label}
            onPress={() => onPlace(id, reminder.name, label)} />
          {on.length ? <Text numberOfLines={2} style={[type.text.small, styles.on]}>{on.join(', ')}</Text> : null}
        </View>
      })}
    </View> : null}
    {wiki ? <Text style={[type.text.small, styles.link]}>
      <TextLink surface="paper" href={wiki} external>{t('board.officialWiki')}</TextLink>
    </Text> : null}
  </View>
})

const styles = StyleSheet.create({
  root: { gap: space.sm, paddingBottom: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { alignItems: 'center', width: 64, gap: space.xxs },
  on: { color: palette.ink, textAlign: 'center' },
  link: { color: palette.ink },
})
