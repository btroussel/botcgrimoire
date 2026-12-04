import { useEffect, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import type { Translate } from '../../content'
import { focusStyle, isFocused } from '../../ui/Button'
import { layerAbove, useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { usePresence } from '../../ui/motion'
import { motion, palette, radius, space, tabular, touch, type, voteDock } from '../../ui/theme'

// What the dock offers beside the tally. While the count runs, the two answers for the seat being
// asked. Once it has closed, the result: the nominee on the block, with a way to take the skull
// back off, or nothing more to say.
export type VoteKeys =
  | { readonly kind: 'count'; readonly asked: string; readonly onAnswer: (up: boolean) => void }
  | { readonly kind: 'block'; readonly onKeep: () => void; readonly onCancel: () => void }
  | { readonly kind: 'done'; readonly onDone: () => void }

export const NominationControls = ({ title, by, of, exile, count, thresholds, keys, onEscape, t }: {
  readonly title: string // the sentence a screen reader names the vote by
  readonly by: string
  readonly of: string
  readonly exile: boolean
  readonly count: number
  readonly thresholds: { readonly execute: number; readonly tie?: number }
  readonly keys: VoteKeys
  readonly onEscape: () => void
  readonly t: Translate
}) => {
  const { opacity, scale } = usePresence(true)
  // The tally and its keys share one row when docked across a board; in the ring's centre, where
  // the card is narrower, the tally takes a row of its own above them.
  const [oneRow, setOneRow] = useState(false)
  useEffect(() => {
    const leave = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !layerAbove()) {
        event.preventDefault()
        onEscape()
      }
    }
    document.addEventListener('keydown', leave)
    return () => document.removeEventListener('keydown', leave)
  }, [onEscape])
  // The number turns brass once the hands reach the count that executes, as the pips beside it
  // fill, so the table reads the result before the skull lands.
  const reached = count >= thresholds.execute
  const threshold = exile ? t('day.votesToExile', { count: thresholds.execute })
    : thresholds.tie === undefined ? t('day.votesToExecute', { count: thresholds.execute })
    : t('day.votesToTieExecute', { count: thresholds.tie, execute: thresholds.execute })
  // One pip per hand the threshold needs, filled as hands are recorded, so the distance left
  // reads at a glance; hands past it add pips. The last needed one is ringed, the tie's in grey.
  const pips = Array.from({ length: Math.max(thresholds.execute, count) }, (_, i) => i + 1)
  return <Animated.View role="region" accessibilityLabel={title}
    onLayout={event => setOneRow(event.nativeEvent.layout.width >= 300)}
    style={[styles.card, { opacity, transform: [{ scale }] }]}>
    {/* Docked, the names and the pips share a line so the card stays inside the status band. */}
    <View style={[styles.heading, !oneRow && styles.stackedHeading]}>
      <Text style={[type.text.strong, styles.who]}>
        {exile ? t('day.exileOf', { of }) : <>{by}<Text style={styles.arrow}>{' → '}</Text>{of}</>}
      </Text>
      <View role="img" accessibilityLabel={threshold} style={styles.pips}>
        {pips.map(pip => <View key={pip} style={[styles.pip, pip <= count && styles.pipOn,
          pip === thresholds.tie && styles.pipTie, pip === thresholds.execute && styles.pipGoal]} />)}
        {thresholds.tie === undefined ? null : <Text style={[type.text.small, tabular, styles.tie]}>{t('day.tieAt', { count: thresholds.tie })}</Text>}
      </View>
    </View>
    <View style={styles.actions}>
      {/* Atomic, so a new count is announced with its threshold, "3 of 5", not as a bare number. */}
      <View accessibilityLiveRegion="polite" aria-atomic style={[styles.tally, oneRow && styles.tallyBeside]}>
        {/* One text, so the count and its word read as one phrase. */}
        <Text style={styles.tallyText}>
          <Text style={[styles.count, reached && styles.countReached]}>{count}</Text>
          {'\n'}
          <Text style={[type.text.small, tabular, styles.stackedLabel, styles.countLabel]}>{t('day.outOf', { count: thresholds.execute })}</Text>
        </Text>
      </View>
      {keys.kind === 'count' ? <>
        <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" stacked={oneRow} onPress={() => keys.onAnswer(false)} />
        <VoteButton label={t('day.handUp')} spoken={`${t('day.handUp')}. ${keys.asked}`} icon="hand" brass stacked={oneRow} onPress={() => keys.onAnswer(true)} />
      </> : <Result keys={keys} of={of} t={t} />}
    </View>
  </Animated.View>
}

// The result takes the place of the two keys the moment the last seat answers, so its own keys
// wait half a second: a tap meant for the count, still on its way, must not land on Cancel.
const Result = ({ keys, of, t }: { readonly keys: Exclude<VoteKeys, { kind: 'count' }>; readonly of: string; readonly t: Translate }) => {
  const [waiting, setWaiting] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setWaiting(false), 500)
    return () => clearTimeout(timer)
  }, [])
  if (keys.kind === 'done') return <VoteButton label={t('common.done')} icon="check" waiting={waiting} onPress={keys.onDone} />
  return <>
    <VoteButton label={t('common.cancel')} waiting={waiting} onPress={keys.onCancel} />
    <VoteButton label={t('history.onBlock', { name: of })} icon="skull" brass wide waiting={waiting} onPress={keys.onKeep} />
  </>
}

// Brass marks the key that records a hand or keeps the skull; the rest share the dark fitting.
const VoteButton = ({ label, spoken, icon, brass, stacked, wide, waiting, onPress }: {
  readonly label: string
  readonly spoken?: string // the label with the player it answers for
  readonly icon?: IconName
  readonly brass?: boolean
  readonly stacked?: boolean // the icon above the word, where three share a phone's width
  readonly wide?: boolean // a sentence rather than a word: twice the room and a second line
  readonly waiting?: boolean // drawn as ready, but not yet taking a tap
  readonly onPress: () => void
}) => {
  const focusVisible = useFocusVisible()
  const ink = brass ? palette.onAccent : palette.text
  return <Pressable accessibilityRole="button" {...(spoken ? { accessibilityLabel: spoken } : {})} disabled={waiting} onPress={onPress}
    style={state => [styles.key, wide && styles.wide, stacked && styles.stacked, { backgroundColor: brass ? palette.accent : voteDock.fitting,
      opacity: state.pressed ? motion.pressedOpacity : 1 },
      focusStyle(palette, focusVisible && isFocused(state))]}>
    {icon ? <View style={styles.icon}><Icon name={icon} size={18} color={ink} /></View> : null}
    <Text numberOfLines={wide ? 2 : 1} style={[type.text.strong, styles.keyLabel, { color: ink }, (stacked || wide) && styles.stackedLabel]}>{label}</Text>
  </Pressable>
}

const styles = StyleSheet.create({
  card: { width: '100%', padding: space.xs, gap: space.xs, backgroundColor: voteDock.surface,
    borderColor: voteDock.edge, borderWidth: 1, borderRadius: radius.control },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: space.sm, rowGap: space.xxs },
  stackedHeading: { flexDirection: 'column', alignItems: 'center' },
  who: { color: palette.text, textAlign: 'center', paddingTop: 2 },
  arrow: { color: palette.accent },
  pips: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, flexShrink: 1, minWidth: 0, paddingBottom: 2 },
  // A twentieth hand still fits a 320-point phone: pips narrow before the row wraps.
  pip: { width: 14, flexShrink: 1, minWidth: 4, height: 6, borderRadius: 3, backgroundColor: voteDock.fitting },
  pipOn: { backgroundColor: palette.accent },
  pipGoal: { outlineWidth: 1.5, outlineStyle: 'solid', outlineColor: palette.accent, outlineOffset: 1 },
  pipTie: { outlineWidth: 1.5, outlineStyle: 'solid', outlineColor: palette.muted, outlineOffset: 1 },
  tie: { color: palette.muted, marginLeft: space.xxs },
  // The tally is the number the table watches, so it is the largest thing in the dock. Its 26
  // point line and the label's 16 fill the docked row's 44 without growing it; the outer text
  // takes the label's line too, or the browser's default line would add its own height.
  count: { ...type.text.tally, fontSize: 24, lineHeight: 26, color: palette.text, textAlign: 'center' },
  countReached: { color: palette.accent },
  countLabel: { color: palette.muted },
  tallyText: { textAlign: 'center', fontSize: 13, lineHeight: 16 },
  tally: { flexBasis: '100%', minHeight: touch, justifyContent: 'center' },
  // Beside its keys the tally keeps the width of its own words and the keys share the rest.
  tallyBeside: { flexBasis: 'auto', minWidth: 64 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  key: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: touch, paddingHorizontal: space.xs, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: space.xs, borderRadius: radius.control, boxShadow: 'inset 0 1px 0 #ffffff30, inset 0 -2px 3px #00000055' },
  wide: { flexGrow: 2 },
  icon: { flexShrink: 0 },
  keyLabel: { color: palette.text, fontSize: 14, minWidth: 0, flexShrink: 1 },
  // Three across a 320-point phone leave a label under 90 points, so the icon sits above it and
  // a longer language keeps one line. 4 + 18 + 2 + 16 + 4 keeps the 44-point row.
  stacked: { flexDirection: 'column', gap: 2, paddingVertical: space.xs },
  stackedLabel: { fontSize: 13, lineHeight: 16, textAlign: 'center' },
})
