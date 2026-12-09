// The tokens' size while the seats are arranged: one key in the arrangement's corner opens a slider
// under it, from the smallest token to the largest that fits, between a small and a large disc.
// The far right is the size the board picks by itself. Closed, it takes nothing but that key, so
// the board keeps its foot for the bluffs and the plaque.
import type { ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { StyleSheet, View } from 'react-native'

import { Appear } from '../../ui/Appear'
import { EdgeButton } from '../../ui/EdgeButton'
import { hairline, palette, radius, shadows, space } from '../../ui/theme'

// The smallest token the slider offers: the board's own floor for a crowded table.
export const tokenSizeFloor = 44

// The slider between its two discs, then Auto, which gives the size back to the board, the same as
// the far right but in one tap. Its word is a tooltip, as no heading names it.
export const TokenSizeSlider = ({ label, resetLabel, chosen, value, largest, onChange, onCommit }: {
  readonly label: string
  readonly resetLabel: string
  readonly chosen: boolean // the person set a size the board now draws, so Auto has work to do
  readonly value: number // the token drawn now
  readonly largest: number // the largest that fits, where the slider ends
  readonly onChange: (size: number) => void // while the thumb moves
  readonly onCommit: (size: number | undefined) => void // let go: undefined at the far right
}) => {
  const top = Math.floor(largest)
  const commit = (size: number) => onCommit(size >= top ? undefined : size)
  return (
    <View style={styles.row}>
      <View aria-hidden style={[styles.disc, styles.small]} />
      <input type="range" min={tokenSizeFloor} max={top} step={1} value={Math.min(top, Math.max(tokenSizeFloor, Math.round(value)))}
        disabled={top <= tokenSizeFloor} aria-label={label} title={label}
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

// Under the arrangement's corner, in its ink, while its key is lit.
export const TokenSize = ({ slider, style }: {
  readonly slider: ReactNode
  readonly style: StyleProp<ViewStyle>
}) => (
  <Appear style={[styles.panel, style]}>
    <View id="token-size">{slider}</View>
  </Appear>
)

const styles = StyleSheet.create({
  // The toolbar's ink capsule, so the panel reads as the board's own.
  panel: { justifyContent: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.sm },
  disc: { borderRadius: 999, borderWidth: 2, borderColor: palette.text },
  small: { width: 12, height: 12 },
  large: { width: 26, height: 26 },
})
