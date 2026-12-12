// A homebrew character's reminder tokens as the board will show them: each a reminder disc with
// the character's art and its words on the rim. A field beside it leaves room to edit a long
// label. The plus adds one and puts the cursor in it, until the schema's twenty; a token
// left blank is dropped when the character is saved.
import { useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'

import { IconButton } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { ReminderChip } from '../../ui/ReminderChip'
import { palette, radius, space, touch, type } from '../../ui/theme'
import { canAddReminder, limits } from './character'
import { DetailHeading } from './CharacterDetails'

const disc = 56

export interface ReminderTokensProps {
  readonly title: string
  readonly reminders: readonly string[]
  readonly art: (size: number) => ReactNode // the character's art at the given size
  readonly words: {
    readonly add: string
    readonly text: (n: number) => string // the field's accessible name
    readonly remove: (text: string) => string
    readonly placeholder: string
  }
  readonly onChange: (reminders: readonly string[]) => void
}

export const ReminderTokens = ({ title, reminders, art, words, onChange }: ReminderTokensProps) => {
  // Only a token just added takes the cursor; the ones already written wait for a tap.
  const [added, setAdded] = useState<number>()
  const [focused, setFocused] = useState<number>()
  const edit = (at: number, text: string) => onChange(reminders.map((r, i) => (i === at ? text : r)))
  return (
    <div className="editor-detail">
      {canAddReminder(reminders) ? (
        <button type="button" className="editor-line" aria-label={words.add} onClick={() => { setAdded(reminders.length); onChange([...reminders, '']) }}>
          <DetailHeading kind="reminders" title={title} />
          <Icon name="add" size={22} color={palette.wine} />
        </button>
      ) : <View style={styles.limit}><DetailHeading kind="reminders" title={title} /></View>}
      {reminders.length > 0 && (
        <View style={styles.row}>
          {reminders.map((text, i) => (
            <View key={i} style={styles.item}>
              <ReminderChip size={disc} label={text.trim() || words.placeholder} art={art(disc * 0.58)} />
              <TextInput value={text} onChangeText={(value) => edit(i, value)} maxLength={limits.reminder} autoFocus={i === added}
                placeholder={words.placeholder} placeholderTextColor={palette.inkMuted} accessibilityLabel={words.text(i + 1)}
                onFocus={() => setFocused(i)} onBlur={() => setFocused(undefined)}
                style={[type.text.body, styles.input, { borderColor: focused === i ? palette.ink : palette.fieldEdge }]} />
              <IconButton icon="close" label={words.remove(text.trim() || words.text(i + 1))} surface="paper" quiet
                onPress={() => { setAdded(undefined); onChange(reminders.filter((_, at) => at !== i)) }} />
            </View>
          ))}
        </View>
      )}
    </div>
  )
}

const styles = StyleSheet.create({
  limit: { paddingVertical: space.md },
  row: { paddingBottom: space.md, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  item: { flexDirection: 'row', flexBasis: 280, flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: space.sm },
  input: {
    flex: 1, minWidth: 0, minHeight: touch, paddingHorizontal: space.md, color: palette.ink, outlineStyle: 'solid', outlineWidth: 0,
    borderRadius: radius.control, borderWidth: 1, backgroundColor: palette.paperInset,
  },
})
