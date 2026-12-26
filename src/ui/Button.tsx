// A control at least the touch target tall. Its fill depends on the surface it
// sits on: cream on felt, burgundy on paper. Disabled takes the
// explanation line its feature supplies, so a control that refuses says why.
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { PressableStateCallbackType, StyleProp, ViewStyle } from 'react-native'

import { Icon } from './icons'
import type { IconName } from './icons'
import { InkTexture } from './InkTexture'
import type { Palette } from './theme'
import { border, focusRing, hoverWash, motion, palette, radius, shadows, space, touch, type } from './theme'

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'danger' | 'dangerText'
export type Surface = 'felt' | 'paper'

export interface ButtonProps {
  readonly label: string
  readonly onPress: () => void

  readonly variant?: ButtonVariant // secondary when omitted
  readonly tone?: 'good' | 'evil' // alignment colour on a primary button
  readonly surface?: Surface // felt when omitted
  readonly disabled?: boolean
  readonly explanation?: string // the line under a disabled control that says why
  readonly hintOnPress?: string // a brief floating reason when a blocked action is attempted
  readonly hintBelow?: boolean // the reason opens under a control at the top of its surface, where above would be cut off
  readonly icon?: IconName // a leading glyph, coloured like the label
  readonly stacked?: boolean // the glyph over the label, for two buttons side by side on a phone
  readonly accessibilityLabel?: string
  readonly style?: StyleProp<ViewStyle>
}

interface Look {
  readonly background: string
  readonly color: string
  readonly borderColor: string
}

const lookOf = (p: Palette, variant: ButtonVariant, surface: Surface, tone?: 'good' | 'evil'): Look => {
  const paper = surface === 'paper'
  switch (variant) {
    case 'primary':
      if (tone) {
        const background = tone === 'good' ? p.goodOnPaper : p.evilOnPaper
        return { background, color: p.text, borderColor: background }
      }
      return paper
        ? { background: p.wine, color: p.text, borderColor: p.wine }
        : { background: p.parchment, color: p.wine, borderColor: p.parchment }
    case 'danger':
      return { background: p.danger, color: p.onDanger, borderColor: p.danger }
    case 'secondary':
      return paper
        ? { background: 'transparent', color: p.wine, borderColor: p.fieldEdge }
        : { background: 'transparent', color: p.text, borderColor: p.muted }
    case 'text':
      return { background: 'transparent', color: paper ? p.wine : p.text, borderColor: 'transparent' }
    case 'dangerText':
      return { background: 'transparent', color: paper ? p.danger : p.evilOnFelt, borderColor: 'transparent' }
  }
}

// react-native-web hands the style callback `focused` beside `pressed`; the React Native types
// stop at `pressed`, so the extra is read off the state without a cast at every control.
export const isFocused = (state: PressableStateCallbackType): boolean =>
  (state as { readonly focused?: boolean }).focused === true

export const isHovered = (state: PressableStateCallbackType): boolean =>
  (state as { readonly hovered?: boolean }).hovered === true

// The outline a keyboard user sees, and nothing under a thumb. Brass is too faint on vellum,
// so paper takes an ink one. Standard focusable controls use native :focus-visible through
// `focusRingProps`; wrapper rings over text inputs still call `focusStyle`.
export const focusStyle = (p: Palette, visible: boolean, surface: Surface = 'felt'): ViewStyle =>
  visible
    ? { outlineStyle: 'solid', outlineWidth: focusRing.width, outlineColor: surface === 'paper' ? p.ink : p.accent, outlineOffset: focusRing.offset }
    : { outlineWidth: 0 }

const feltFocus = { dataSet: { focus: 'felt' } }
const paperFocus = { dataSet: { focus: 'paper' } }
export const focusRingProps = (surface: Surface = 'felt'): object => surface === 'paper' ? paperFocus : feltFocus

export const Button = ({
  label,
  onPress,
  variant = 'secondary',
  tone,
  surface = 'felt',
  disabled,
  explanation,
  hintOnPress,
  hintBelow,
  icon,
  stacked,
  accessibilityLabel,
  style,
}: ButtonProps) => {
  const p = palette
  // A blocked save still explains itself on press. Keep its words legible and leave
  // the button unfilled until there is something that can be saved.
  const blocked = disabled && hintOnPress !== undefined
  const look = blocked
    ? { background: 'transparent', borderColor: surface === 'paper' ? p.fieldEdge : `${p.muted}88`, color: surface === 'paper' ? p.inkMuted : p.muted }
    : lookOf(p, variant, surface, tone)
  const outlined = variant !== 'text' && variant !== 'dangerText'
  const filled = !blocked && (variant === 'primary' || variant === 'danger')
  const [hintAttempt, setHintAttempt] = useState(0)
  useEffect(() => {
    if (!hintAttempt) return
    const timer = setTimeout(() => setHintAttempt(0), 2500)
    return () => clearTimeout(timer)
  }, [hintAttempt])
  return (
    <View style={style}>
      <Pressable
        {...focusRingProps(surface)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={disabled && !hintOnPress}
        aria-disabled={disabled}
        onPress={() => {
          if (disabled) {
            if (hintOnPress) setHintAttempt((attempt) => attempt + 1)
            return
          }
          onPress()
        }}
        style={(state) => [
          styles.base,
          { backgroundColor: look.background, borderColor: look.borderColor },
          outlined && styles.outlined,
          icon && { paddingHorizontal: space.md },
          stacked && styles.stacked,
          filled ? { boxShadow: state.pressed ? shadows.ticketPressed : shadows.ticket } : null,
          isHovered(state) && !disabled ? filled ? { opacity: 0.88 } : { backgroundColor: hoverWash[surface] } : null,
          disabled && !blocked ? { opacity: motion.disabledOpacity } : state.pressed && { opacity: motion.pressedOpacity },
        ]}
      >
        {filled && variant === 'primary' && <InkTexture radius={radius.control - 1} stamp={surface === 'paper' && !tone} />}
        {icon ? <Icon name={icon} color={look.color} size={22} /> : null}
        <Text style={[type.text.strong, { color: look.color, flexShrink: 1, textAlign: 'center' }]}>
          {label}
        </Text>
      </Pressable>
      {hintAttempt > 0 && disabled && hintOnPress ? (
        <View pointerEvents="none" style={[styles.hint, hintBelow ? styles.hintBelow : styles.hintAbove, { backgroundColor: p.ink }]}>
          <Text accessibilityRole="alert" style={[type.text.small, { color: p.parchment }]}>{hintOnPress}</Text>
        </View>
      ) : null}
      {disabled && explanation ? (
        <Text style={[type.text.small, styles.explanation, { color: surface === 'paper' ? p.inkMuted : p.muted }]}>{explanation}</Text>
      ) : null}
    </View>
  )
}

export interface IconButtonProps {
  readonly icon: IconName
  readonly label: string // what a screen reader says; the glyph has no text of its own
  readonly onPress: () => void

  readonly surface?: Surface
  readonly quiet?: boolean // muted ink and a smaller glyph on paper, for a control repeated down every row of a list
  readonly disabled?: boolean
  readonly style?: StyleProp<ViewStyle>
}

// A 44 square with a 24 glyph, for the board's edge, the corners and every sheet header. The
// label is also the mouse's tooltip. react-native-web drops `title` from a Pressable, so it sits
// on a wrapper that takes no box.
export const IconButton = ({ icon, label, onPress, surface = 'felt', quiet, disabled, style }: IconButtonProps) => {
  const p = palette
  const color = surface === 'paper' ? (quiet ? p.inkMuted : p.wine) : p.text
  return (
    <div title={label} style={{ display: 'contents' }}>
      <Pressable
        {...focusRingProps(surface)}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={onPress}
        style={(state) => [
          styles.icon,
          isHovered(state) && !disabled ? { backgroundColor: hoverWash[surface] } : null,
          { opacity: disabled ? motion.disabledOpacity : state.pressed ? motion.pressedOpacity : 1 },
          style,
        ]}
      >
        <Icon name={icon} color={color} {...(quiet && surface === 'paper' ? { size: quietGlyph } : {})} />
      </Pressable>
    </div>
  )
}

// A quiet glyph steps back from the rows it repeats down; the hit area stays the touch target.
const quietGlyph = 18

const styles = StyleSheet.create({
  outlined: { borderWidth: 1 },
  base: {
    minHeight: touch,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.control,
    borderWidth: border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  // It grows, so two side by side stand equally tall whatever their labels wrap to.
  stacked: { flexGrow: 1, flexDirection: 'column', gap: space.xs, paddingHorizontal: space.sm },
  explanation: { marginTop: space.xs, textAlign: 'center' },
  hint: { position: 'absolute', right: 0, minWidth: 200, maxWidth: 280, padding: space.sm, borderRadius: radius.control, zIndex: 10 },
  hintAbove: { bottom: '100%', marginBottom: space.sm },
  hintBelow: { top: '100%', marginTop: space.sm },
  icon: {
    width: touch,
    height: touch,
    borderRadius: radius.control,
    borderWidth: border,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
