// One numbered step of the Setup window. The step being done wears the filled number, a finished
// one a tick and one still to come a pale number. The number only guides: nothing is locked, so a
// step's buttons work whatever the steps before it say.
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { Icon } from '../../ui/icons'
import { hairline, palette, space, touch, type } from '../../ui/theme'

export type StepState = 'done' | 'now' | 'later'

const mark = 32

export const SetupStep = ({ number, state, title, last = false, children }: {
  readonly number: number
  readonly state: StepState
  readonly title?: string // left out when the step is a button that says it
  readonly last?: boolean // no line runs on to a next step
  readonly children?: ReactNode
}) => (
  <View style={styles.step}>
    <View style={styles.rail}>
      {/* Brings the line down to a number that stands level with its button. */}
      {title === undefined ? <View style={[styles.line, styles.besideButton]} /> : null}
      <View style={[styles.mark, state === 'now' && styles.now]}>
        {state === 'done' ? <Icon name="check" size={18} color={palette.wine} />
          : <Text style={[type.display.title, styles.number, { color: state === 'now' ? palette.text : palette.inkMuted }]}>{number}</Text>}
      </View>
      {last ? null : <View style={[styles.line, styles.onward]} />}
    </View>
    <View style={[styles.content, title !== undefined && styles.titled, !last && styles.apart]}>
      {title !== undefined ? <Text accessibilityRole="header" style={[type.display.title, styles.title, { color: state === 'later' ? palette.inkMuted : palette.ink }]}>{title}</Text> : null}
      {children}
    </View>
  </View>
)

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: space.md },
  rail: { alignItems: 'center', width: mark },
  mark: { width: mark, height: mark, borderRadius: mark / 2, borderWidth: 1, borderColor: palette.fieldEdge, alignItems: 'center', justifyContent: 'center' },
  now: { borderColor: palette.wine, backgroundColor: palette.wine },
  number: { fontSize: 19, lineHeight: 22 },
  line: { width: hairline, backgroundColor: palette.fieldEdge },
  onward: { flex: 1 },
  besideButton: { height: (touch - mark) / 2 },
  content: { flex: 1, minWidth: 0, gap: space.md },
  // The title's first line stands level with the number.
  titled: { paddingTop: space.xxs },
  title: { fontSize: 22 },
  apart: { paddingBottom: space.lg },
})
