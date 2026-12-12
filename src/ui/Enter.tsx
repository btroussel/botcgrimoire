// A view rises a little as it replaces the last one, so moving forward reads as a step rather
// than a cut. Reduced motion keeps only the fade. Nothing waits on it: the view is interactive
// from its first frame. CSS keyframes with `backwards` fill mode run on the compositor and drop
// the transform once settled, so it never becomes a containing block for printing.
import { StyleSheet, View } from 'react-native'
import type { ViewProps } from 'react-native'

import { motion, space } from './theme'

const enterCss = `
[data-enter] { animation: grimoire-enter ${motion.duration.sheetIn}ms ${motion.css.ease} backwards; }
[data-enter="page"] { --start: translateY(${space.sm}px); }
[data-enter="right"] { --start: translateX(${space.xl}px); }
[data-enter="bottom"] { --start: translateY(${space.xl}px); }
[data-enter="vote"] { --start: translateY(${space.xs}px); }
[data-enter="reveal"] {
  --start: translateY(${space.lg}px) scale(.86);
  animation-duration: ${motion.duration.reveal}ms;
  animation-timing-function: ${motion.css.travel};
}
@keyframes grimoire-enter {
  from { opacity: 0; transform: var(--start); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  [data-enter] { animation-name: grimoire-enter-fade; animation-duration: ${motion.duration.fade}ms; }
}
@keyframes grimoire-enter-fade { from { opacity: 0; } to { opacity: 1; } }
@media print { [data-enter] { animation: none; } }
`

type Entry = 'page' | 'right' | 'bottom' | 'vote' | 'reveal'

export const Enter = ({ from = 'page', style, ...props }: ViewProps & { readonly from?: Entry }) => (
  <>
    <style href="grimoire-enter" precedence="default">{enterCss}</style>
    <View {...props} {...({ dataSet: { enter: from } } as object)} style={[from === 'page' && styles.fill, style]} />
  </>
)

const styles = StyleSheet.create({ fill: { flex: 1, minHeight: 0 } })
