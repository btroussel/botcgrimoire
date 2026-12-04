// A view rises a little as it replaces the last one, so moving forward reads as a step rather
// than a cut. Reduced motion keeps only the fade. Nothing waits on it: the view is interactive
// from its first frame. CSS keyframes with `backwards` fill mode run on the compositor and drop
// the transform once settled, so it never becomes a containing block for printing.
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'

import { motion, space } from './theme'

const enterCss = `
[data-enter] { animation: grimoire-enter ${motion.duration.sheetIn}ms ${motion.css.ease} backwards; }
@keyframes grimoire-enter {
  from { opacity: 0; transform: translate3d(0, ${space.lg}px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@media (prefers-reduced-motion: reduce) {
  [data-enter] { animation-name: grimoire-enter-fade; animation-duration: ${motion.duration.fade}ms; }
}
@keyframes grimoire-enter-fade { from { opacity: 0; } to { opacity: 1; } }
@media print { [data-enter] { animation: none; } }
`

const enterProps = { dataSet: { enter: '' } } as object

export const Enter = ({ children, style }: { readonly children: ReactNode; readonly style?: StyleProp<ViewStyle> }) => (
  <>
    <style href="grimoire-enter" precedence="default">{enterCss}</style>
    <View {...enterProps} style={[styles.fill, style]}>{children}</View>
  </>
)

const styles = StyleSheet.create({ fill: { flex: 1, minHeight: 0 } })
