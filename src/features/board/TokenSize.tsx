// The tokens' size while the seats are arranged: a slider from the smallest token to the largest
// that fits, between a small and a large disc. The far right is the size the board picks by itself.
// An upright board holds it at its foot, in thumb reach under a heading, with the line naming a
// seat in hand above it when a laid-out room has no clear middle for that line. A board on its
// side has seats along its foot, so the slider joins the turns in the toolbar's corner.
import type { ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { StyleSheet, Text, View } from 'react-native'

import { Appear } from '../../ui/Appear'
import { EdgeButton } from '../../ui/EdgeButton'
import { hairline, palette, radius, shadows, space, type } from '../../ui/theme'

// The smallest token the slider offers: the board's own floor for a crowded table.
export const tokenSizeFloor = 44

// The slider between its two discs, then Auto: in the panel at the foot, or beside the turns in
// the toolbar's corner on a board on its side, where the foot holds seats. There its word is a
// tooltip. Auto gives the size back to the board, the same as the far right, but in one tap.
export const TokenSizeSlider = ({ label, resetLabel, chosen, value, largest, onChange, onCommit, width, titled = false }: {
  readonly label: string
  readonly resetLabel: string
  readonly chosen: boolean // the person set a size the board now draws, so Auto has work to do
  readonly value: number // the token drawn now
  readonly largest: number // the largest that fits, where the slider ends
  readonly onChange: (size: number) => void // while the thumb moves
  readonly onCommit: (size: number | undefined) => void // let go: undefined at the far right
  readonly width?: number // fixed in the capsule; the panel's fills its row
  readonly titled?: boolean // a tooltip names it where no heading does
}) => {
  const top = Math.floor(largest)
  const commit = (size: number) => onCommit(size >= top ? undefined : size)
  return (
    <View style={[styles.row, width !== undefined ? { width } : styles.fill]}>
      <View aria-hidden style={[styles.disc, styles.small]} />
      <input type="range" min={tokenSizeFloor} max={top} step={1} value={Math.min(top, Math.max(tokenSizeFloor, Math.round(value)))}
        disabled={top <= tokenSizeFloor} aria-label={label} title={titled ? label : undefined}
        onChange={event => onChange(Number(event.currentTarget.value))}
        onPointerUp={event => commit(Number(event.currentTarget.value))}
        onKeyUp={event => commit(Number(event.currentTarget.value))}
        onBlur={event => commit(Number(event.currentTarget.value))}
        style={{ flex: 1, minWidth: 0, height: 44, margin: 0, background: 'transparent', accentColor: palette.accent, cursor: 'pointer' }} />
      <View aria-hidden style={[styles.disc, styles.large]} />
      {/* A word, not the timer's circling arrow, which would read as a third turn in the corner. */}
      <EdgeButton label={resetLabel} disabled={!chosen} onPress={() => onCommit(undefined)} />
    </View>
  )
}

export const TokenSize = ({ slider, label, hint, style }: {
  readonly slider: ReactNode
  readonly label: string
  readonly hint?: string | undefined
  readonly style: StyleProp<ViewStyle>
}) => (
  <Appear style={[styles.panel, style]}>
    {/* The heading over the slider, and no taller than those two lines. */}
    <View id="token-size" style={styles.stack}>
      {hint ? <Text style={[type.text.small, styles.hint]}>{hint}</Text> : null}
      <Text style={[type.display.title, styles.title]} numberOfLines={1}>{label}</Text>
      {slider}
    </View>
  </Appear>
)

const styles = StyleSheet.create({
  // The toolbar's ink capsule, so the panel reads as the board's own.
  panel: { justifyContent: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  stack: { paddingHorizontal: space.md, paddingTop: space.sm },
  hint: { color: palette.text, textAlign: 'center' },
  title: { color: palette.text, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.xs },
  fill: { alignSelf: 'stretch' },
  disc: { borderRadius: 999, borderWidth: 2, borderColor: palette.text },
  small: { width: 12, height: 12 },
  large: { width: 26, height: 26 },
})
