// One numbered step of the Setup window. The step being done wears the filled number, a finished
// one a tick and one still to come a pale number. The number only guides: nothing is locked, so a
// step's buttons work whatever the steps before it say.
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { focusRingProps } from '../../ui/Button'
import type { IconName } from '../../ui/icons'
import { Icon } from '../../ui/icons'
import { hairline, palette, space, touch, type } from '../../ui/theme'

export type StepState = 'done' | 'now' | 'later'

const disc = 32

export const SetupStep = ({ mark, state, title, action, onPress, last = false, children }: {
  readonly mark: number | IconName // a glyph for a step a table can leave out
  readonly state: StepState
  readonly title?: string // left out when the step is a button that says it
  readonly action?: ReactNode // a key at the end of the title's line
  readonly onPress?: () => void // makes the title the step's button
  readonly last?: boolean // no line runs on to a next step
  readonly children?: ReactNode
}) => (
  <View style={styles.step}>
    <View style={styles.rail}>
      {/* Brings the line down to a number that stands level with its button. */}
      {title === undefined ? <View style={[styles.line, styles.besideButton]} /> : null}
      <View style={[styles.mark, state === 'now' && styles.now]}>
        {state === 'done' ? <Icon name="check" size={18} color={palette.wine} />
          : typeof mark === 'string' ? <Icon name={mark} size={18} color={palette.wine} />
          : <Text style={[type.display.title, styles.number, { color: state === 'now' ? palette.text : palette.inkMuted }]}>{mark}</Text>}
      </View>
      {last ? null : <View style={[styles.line, styles.onward]} />}
    </View>
    <View style={[styles.content, title !== undefined && styles.titled, !last && styles.apart]}>
      {title === undefined ? null : onPress ? <Pressable {...focusRingProps('paper')} accessibilityRole="button" onPress={onPress} style={styles.press}>
        <Text style={[type.display.title, styles.title, { color: palette.wine }]}>{title}</Text>
      </Pressable> : <View style={styles.head}>
        <Text accessibilityRole="header" style={[type.display.title, styles.title, styles.grow, { color: state === 'later' ? palette.inkMuted : palette.ink }]}>{title}</Text>
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>}
      {children}
    </View>
  </View>
)

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: space.md },
  rail: { alignItems: 'center', width: disc },
  mark: { width: disc, height: disc, borderRadius: disc / 2, borderWidth: 1, borderColor: palette.fieldEdge, alignItems: 'center', justifyContent: 'center' },
  now: { borderColor: palette.wine, backgroundColor: palette.wine },
  number: { fontSize: 19, lineHeight: 22 },
  line: { width: hairline, backgroundColor: palette.fieldEdge },
  onward: { flex: 1 },
  besideButton: { height: (touch - disc) / 2 },
  content: { flex: 1, minWidth: 0, gap: space.md },
  // The title's first line stands level with the number.
  titled: { paddingTop: space.xxs },
  title: { fontSize: 22 },
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  grow: { flex: 1 },
  // The key is taller than the title's line, which keeps its place.
  action: { marginVertical: -space.sm },
  press: { alignSelf: 'flex-start', marginVertical: -space.sm, paddingVertical: space.sm },
  apart: { paddingBottom: space.lg },
})
