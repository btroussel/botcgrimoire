import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'

import { focusStyle } from './Button'
import { fieldCount } from './fieldCount'
import { useFocusVisible } from './focus'
import { font, palette, radius, space, tabular, touch, type } from './theme'

export interface FieldProps {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly multiline?: boolean
  readonly lines?: number // a multiline field's starting height; it grows with its text where the browser can
  readonly maxLength?: number
  readonly autoFocus?: boolean
  readonly onSubmit?: () => void // Enter on a single line, as a form's button would
}

export const Field = ({ label, value, onChange, multiline, lines, maxLength, autoFocus, onSubmit }: FieldProps) => {
  const focusVisible = useFocusVisible()
  const [focused, setFocused] = useState(false)
  const count = maxLength !== undefined ? fieldCount(value.length, maxLength) : 'hidden'
  return <View style={styles.wrap}>
    <View style={styles.labelRow}>
      <Text style={[type.text.small, styles.label, { color: palette.inkMuted }]}>{label}</Text>
      {/* Plain text, not a live region: a screen reader finds it when it reads the form, rather
          than hearing a number after every keystroke. */}
      {count !== 'hidden'
        ? <Text style={[type.text.small, tabular, { color: count === 'full' ? palette.danger : palette.inkMuted }]}>{`${value.length}/${maxLength}`}</Text>
        : null}
    </View>
    <View style={[styles.field, multiline ? styles.tall : null, focusStyle(palette, focused && focusVisible, 'paper')]}>
      <TextInput value={value} onChangeText={onChange} accessibilityLabel={label}
        multiline={multiline} autoFocus={autoFocus}
        {...(maxLength !== undefined ? { maxLength } : {})}
        {...(onSubmit ? { onSubmitEditing: onSubmit } : {})}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[type.text.body, styles.input, multiline ? (lines ? [styles.inputSized, { minHeight: lines * lineHeight }] : styles.inputTall) : null]} />
    </View>
  </View>
}

// A town's code, typed as large as the Storyteller's screen shows it. The dots say how many
// characters it has, so the field needs no label above it.
export const CodeField = ({ label, value, onChange, length, onSubmit, autoFocus, surface = 'paper' }: {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly length: number
  readonly onSubmit?: () => void
  readonly autoFocus?: boolean
  readonly surface?: 'paper' | 'felt'
}) => {
  const focusVisible = useFocusVisible()
  const [focused, setFocused] = useState(false)
  const felt = surface === 'felt'
  return <View style={[styles.field, codeStyles.field, felt ? codeStyles.felt : null, focusStyle(palette, focused && focusVisible, surface)]}>
    {/* No maximum on the input: a code pasted with spaces or a dash is cut by the caller, once cleaned. */}
    <TextInput value={value} onChangeText={onChange} accessibilityLabel={label} autoFocus={autoFocus}
      placeholder={'·'.repeat(length)} placeholderTextColor={felt ? palette.muted : palette.inkMuted}
      {...(onSubmit ? { onSubmitEditing: onSubmit } : {})} autoCapitalize="characters" autoCorrect={false}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={[styles.input, codeStyles.input, tabular, { color: felt ? palette.text : palette.ink }]} />
  </View>
}

const codeStyles = StyleSheet.create({
  field: { minHeight: 72, paddingHorizontal: space.sm },
  felt: { backgroundColor: palette.feltRaised, borderColor: palette.muted },
  // The spacing after the last letter is matched on the left, so the code sits in the middle.
  input: { fontFamily: font.body.bold, fontSize: 36, lineHeight: 44, letterSpacing: 8, paddingLeft: 8, textAlign: 'center', minHeight: 72 },
})

const lineHeight = type.text.body.lineHeight ?? 22

const styles = StyleSheet.create({
  wrap: { gap: space.xs, minWidth: 0 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  label: { flex: 1, minWidth: 0 },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch, paddingHorizontal: space.md, borderRadius: radius.control, backgroundColor: palette.paperInset, borderWidth: 1, borderColor: palette.fieldEdge },
  tall: { alignItems: 'flex-start', paddingVertical: space.sm },
  // The browser's own ring on a focused input has style auto, which ignores a zero width, so the
  // style is set too and only the field's ring shows.
  input: { flex: 1, minWidth: 0, minHeight: touch, paddingVertical: 0, outlineStyle: 'solid', outlineWidth: 0, color: palette.ink },
  inputTall: { minHeight: touch * 2 },
  // Sized to the text by the browser where it can; elsewhere the starting height scrolls.
  inputSized: { minHeight: 0, fieldSizing: 'content' } as object,
})
