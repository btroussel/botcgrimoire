// The arrangement's line: how to move a seat, or, while a seat is in hand after Move or Swap
// characters, its name and what the next tap does. The turns, Back to the circle and Done are the toolbar's, in its
// corner. The ring holds the line in its middle; a laid-out room may leave no clear middle, and
// then the board docks it at its foot.
import type { StyleProp, ViewStyle } from 'react-native'
import { StyleSheet, Text, View } from 'react-native'

import { Appear } from '../../ui/Appear'
import { hairline, palette, radius, shadows, space, type } from '../../ui/theme'
import type { Size } from '../../ui/theme'

// The room the line takes, two short lines and their margin.
export const hintRoom = 48

export const ArrangeControls = ({ hint, docked, onSize, style }: {
  readonly hint: string
  // At the board's foot, a panel with the line inside it, since below is off the screen and above
  // is seats, as tall as what it covers so nothing peeks out over it.
  readonly docked?: { readonly height: number }
  readonly onSize?: (size: Size) => void // the line's capsule, as measured
  readonly style: StyleProp<ViewStyle>
}) => (
  <View id="ring-turn" style={style} onLayout={event => onSize?.({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
    <Appear style={docked ? [styles.panel, { minHeight: docked.height }] : styles.line}>
      <Text style={[type.text.small, styles.text, docked ? null : styles.onFelt]}>{hint}</Text>
    </Appear>
  </View>
)

const styles = StyleSheet.create({
  // On the velvet the words stand alone, lifted by a shadow, at about a token's width so they
  // never reach the names either side.
  line: { maxWidth: 116 },
  onFelt: { textShadowColor: palette.felt, textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  // Docked, the toolbar's ink capsule across the foot, as tall as what it covers.
  panel: { alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', padding: space.sm, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  text: { color: palette.text, textAlign: 'center' },
})
