// What the first night wants out before anyone wakes, at the foot of the Setup window: the Demon's
// bluffs, from seven players, and the reminders the first night points at (the Washerwoman's
// Townsfolk and Wrong, the Fortune Teller's red herring). A reminder's tap puts the window aside
// and lets the Storyteller tap the seat it goes on; a reminder already out moves instead. Each
// one names the seats it lies on. Nothing is chosen for the Storyteller and nothing waits on it:
// Start the first night stays open whatever is left.
import { memo, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { CharacterId, Locale, Translate } from '../../content'
import { character, gameText } from '../../content'
import type { Grimoire, Payload } from '../../engine'
import { evilLearnsTeam, firstNightTokens } from '../../store/firstNight'
import { useBoardInteraction } from '../../ui/BoardInteraction'
import { Button, focusRingProps } from '../../ui/Button'
import { CharacterIcon } from '../../ui/CharacterIcon'
import { ReminderChip } from '../../ui/ReminderChip'
import { palette, space, type } from '../../ui/theme'

const chipSize = 52

export const FirstNightTokens = memo(function FirstNightTokens({ board, bluffs, locale, live, t, append, appendAll, onBluffs }: {
  readonly board: Grimoire
  readonly bluffs: readonly CharacterId[]
  readonly locale: Locale
  readonly live: boolean
  readonly t: Translate
  readonly append: (payload: Payload) => void
  readonly appendAll: (payloads: readonly Payload[]) => void
  readonly onBluffs: (() => void) | undefined
}) {
  const interaction = useBoardInteraction()
  const text = useMemo(() => gameText(locale), [locale])
  const wanted = useMemo(() => firstNightTokens(board), [board])
  const showBluffs = evilLearnsTeam(board) && onBluffs !== undefined
  if (!showBluffs && wanted.length === 0) return null
  const placedOn = (id: CharacterId, reminder: string) => board.seats.flatMap(seat => seat.tokens
    .filter(token => token.def[0] === id && token.def[1] === reminder)
    .map(token => ({ seat, placedBy: token.placedBy })))
  const place = (id: CharacterId, reminder: string, label: string) => {
    const out = placedOn(id, reminder)
    const copies = character(id).reminders.find(r => r.name === reminder)?.count ?? 1
    interaction.requestSeats({
      allowed: board.seats.map(seat => seat.id),
      label: (_, name) => t('board.placeReminderOn', { reminder: label, name }),
      onDone: chosen => {
        const seat = board.seats.find(s => s.id === chosen)
        if (!seat) return
        const put: Payload = { kind: 'placeToken', token: [id, reminder], seat: seat.id }
        // Every copy is out, so the oldest moves: one undo puts it back.
        if (out.length >= copies) appendAll([{ kind: 'removeToken', placedBy: out[0]!.placedBy }, put])
        else append(put)
      },
    })
  }
  return <View style={styles.root}>
    {showBluffs ? <View style={styles.section}>
      <Text accessibilityRole="header" style={[type.text.label, styles.heading]}>{t('board.bluffsTitle')}</Text>
      {bluffs.length ? <Pressable {...focusRingProps('paper')} accessibilityRole="button" disabled={!live}
        accessibilityLabel={`${t('board.bluffsTitle')}: ${bluffs.map(id => text.role(id).name).join(', ')}`}
        onPress={onBluffs} style={styles.bluffs}>
        {bluffs.map(id => <View key={id} style={styles.bluff}>
          <CharacterIcon id={id} size={40} />
          <Text numberOfLines={2} style={[type.text.small, styles.ink, styles.centred]}>{text.role(id).name}</Text>
        </View>)}
      </Pressable> : <Button surface="paper" icon="character" label={t('board.setBluffs')} disabled={!live} onPress={() => onBluffs?.()} />}
    </View> : null}
    {wanted.length ? <View style={styles.section}>
      <Text accessibilityRole="header" style={[type.text.label, styles.heading]}>{t('setup.firstNightTokens')}</Text>
      {wanted.map(entry => <View key={entry.character} style={styles.row}>
        <View style={styles.who}>
          <CharacterIcon id={entry.character} size={32} />
          <Text style={[type.text.strong, { color: palette.teamOnPaper[character(entry.character).team] }]}>{text.role(entry.character).name}</Text>
        </View>
        <View style={styles.chips}>
          {entry.reminders.map(reminder => {
            const label = text.reminder(reminder)
            const on = placedOn(entry.character, reminder).map(placed => placed.seat.name)
            return <View key={reminder} style={styles.chip}>
              <ReminderChip size={chipSize} label={label} character={entry.character} disabled={!live}
                accessibilityLabel={on.length ? `${label}, ${on.join(', ')}` : label}
                onPress={() => place(entry.character, reminder, label)} />
              <Text numberOfLines={2} style={[type.text.small, on.length ? styles.ink : styles.muted, styles.centred]}>{on.length ? on.join(', ') : '\u00a0'}</Text>
            </View>
          })}
        </View>
      </View>)}
    </View> : null}
  </View>
})

const styles = StyleSheet.create({
  root: { gap: space.md, marginTop: space.xs },
  section: { gap: space.sm },
  heading: { color: palette.inkMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  bluffs: { flexDirection: 'row', gap: space.sm, borderRadius: 8 },
  bluff: { flex: 1, alignItems: 'center', gap: space.xxs },
  row: { gap: space.xs },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingLeft: 32 + space.sm },
  chip: { alignItems: 'center', width: 76, gap: space.xxs },
  ink: { color: palette.ink },
  muted: { color: palette.inkMuted },
  centred: { textAlign: 'center' },
})
