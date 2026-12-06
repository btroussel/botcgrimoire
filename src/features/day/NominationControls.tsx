import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import type { Translate } from '../../content'
import { focusStyle, isFocused } from '../../ui/Button'
import { layerAbove, useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { freeKey } from '../../ui/keys'
import type { IconName } from '../../ui/icons'
import { usePresence } from '../../ui/motion'
import { motion, palette, radius, space, tabular, type, voteDock } from '../../ui/theme'

// What the dock offers under its heading. While the count runs, the two answers for the seat being
// asked, and a cross that ends the vote where it stands. Once it has closed, the result: the
// nominee on the block, with a way to take the skull back off, or nothing more to say.
export type VoteKeys =
  | { readonly kind: 'count'; readonly asked: string; readonly onAnswer: (up: boolean) => void; readonly onEnd: () => void }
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
  const focusVisible = useFocusVisible()
  // Docked across a board, the count stands between the two keys. In the ring's centre the card
  // is too narrow for that, and the count takes a line of its own under the names.
  const [wide, setWide] = useState(true)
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
  // While the count runs, the left arrow answers no hand and the right arrow a hand up, the keys'
  // own places. Heard before the ring's arrows, which would otherwise move between seats.
  const answer = useRef<((up: boolean) => void) | undefined>(undefined)
  useLayoutEffect(() => { answer.current = keys.kind === 'count' ? keys.onAnswer : undefined })
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const up = event.key === 'ArrowRight' ? true : event.key === 'ArrowLeft' ? false : undefined
      if (up === undefined || !answer.current || event.shiftKey || !freeKey(event)) return
      event.preventDefault()
      answer.current(up)
    }
    document.addEventListener('keydown', press, true)
    return () => document.removeEventListener('keydown', press, true)
  }, [])
  // The number turns brass once the hands reach the count that executes, so the table reads the
  // result before the skull lands.
  const reached = count >= thresholds.execute
  const threshold = exile ? t('day.votesToExile', { count: thresholds.execute })
    : thresholds.tie === undefined ? t('day.votesToExecute', { count: thresholds.execute })
    : t('day.votesToTieExecute', { count: thresholds.tie, execute: thresholds.execute })
  const counting = keys.kind === 'count'
  const between = wide && counting
  // Atomic, so a new count is announced with what it is counted against, not as a bare number.
  // The words under or beside the number are read as the one sentence they stand for.
  const tally = <View accessibilityLiveRegion="polite" aria-atomic style={between ? styles.between : styles.beside}>
    <Text style={[styles.count, between && styles.countBetween, reached && styles.countReached]}>{count}</Text>
    <View role="img" accessibilityLabel={threshold} style={between ? styles.neededBetween : styles.neededBeside}>
      <Text numberOfLines={1} style={[type.text.small, tabular, styles.needed]}>{t('day.outOf', { count: thresholds.execute })}</Text>
      {thresholds.tie === undefined ? null
        : <Text numberOfLines={1} style={[type.text.small, tabular, styles.needed]}>{t('day.tieAt', { count: thresholds.tie })}</Text>}
    </View>
  </View>
  return <Animated.View role="region" accessibilityLabel={title}
    onLayout={event => setWide(event.nativeEvent.layout.width >= 300)}
    style={[styles.card, { opacity, transform: [{ scale }] }]}>
    {/* The heading is the nomination alone while the count runs, so two long names keep to its
        one line. The cross that ends the vote keeps to its corner, and a gap as wide on the
        other side holds the names in the middle. */}
    <View style={styles.headingRow}>
      {counting ? <View style={styles.endRoom} /> : null}
      <View style={[styles.heading, !wide && styles.stackedHeading]}>
        <Text numberOfLines={wide ? 1 : 2} style={[type.text.strong, styles.who]}>
          {exile ? t('day.exileOf', { of }) : <>{by}<Text style={styles.arrow}>{' → '}</Text>{of}</>}
        </Text>
        {between ? null : tally}
      </View>
      {keys.kind === 'count' ? <Pressable accessibilityRole="button" accessibilityLabel={t('day.endVote')} hitSlop={space.sm} onPress={keys.onEnd}
        style={state => [styles.end, { opacity: state.pressed ? motion.pressedOpacity : 1 }, focusStyle(palette, focusVisible && isFocused(state))]}>
        <Icon name="close" size={16} color={palette.text} />
      </Pressable> : null}
    </View>
    <View style={styles.actions}>
      {keys.kind === 'count' ? <>
        <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" onPress={() => keys.onAnswer(false)} />
        {between ? tally : null}
        <VoteButton label={t('day.handUp')} spoken={`${t('day.handUp')}. ${keys.asked}`} icon="hand" brass onPress={() => keys.onAnswer(true)} />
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
// Each key is a tall half of the dock, its icon above its word, so a thumb finds it without a look.
const VoteButton = ({ label, spoken, icon, brass, wide, waiting, onPress }: {
  readonly label: string
  readonly spoken?: string // the label with the player it answers for
  readonly icon?: IconName
  readonly brass?: boolean
  readonly wide?: boolean // a sentence rather than a word: twice the room, the icon beside it and a second line
  readonly waiting?: boolean // drawn as ready, but not yet taking a tap
  readonly onPress: () => void
}) => {
  const focusVisible = useFocusVisible()
  const ink = brass ? palette.onAccent : palette.text
  return <Pressable accessibilityRole="button" {...(spoken ? { accessibilityLabel: spoken } : {})} disabled={waiting} onPress={onPress}
    style={state => [styles.key, wide && styles.wide, { backgroundColor: brass ? palette.accent : voteDock.fitting,
      opacity: state.pressed ? motion.pressedOpacity : 1 },
      focusStyle(palette, focusVisible && isFocused(state))]}>
    {icon ? <View style={styles.icon}><Icon name={icon} size={wide ? 20 : 24} color={ink} /></View> : null}
    <Text numberOfLines={wide ? 2 : 1} style={[type.text.strong, styles.keyLabel, { color: ink }]}>{label}</Text>
  </Pressable>
}

// The keys' height: half again a touch target, which the status band leaves room for.
const keyHeight = 64
// The cross that ends a vote: small, as it is not a key for the count, in the heading's corner.
const endSize = 32

const styles = StyleSheet.create({
  card: { width: '100%', padding: space.xs, gap: space.xs, backgroundColor: voteDock.surface,
    borderColor: voteDock.edge, borderWidth: 1, borderRadius: radius.control },
  // As tall as the cross with or without it, so the dock keeps its height when the result comes up.
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: endSize },
  heading: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: space.md },
  stackedHeading: { flexDirection: 'column', rowGap: space.xxs },
  who: { color: palette.text, textAlign: 'center', flexShrink: 1, minWidth: 0 },
  arrow: { color: palette.accent },
  // The tally is the number the table watches, so it is the largest thing in the dock, and
  // between the keys it stands where the eye already is. Its column is as wide as its words,
  // and the keys share what is left.
  between: { flexShrink: 0, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  beside: { flexShrink: 0, flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  count: { ...type.text.tally, fontSize: 24, lineHeight: 26, color: palette.text },
  countBetween: { fontSize: 34, lineHeight: 34 },
  countReached: { color: palette.accent },
  neededBetween: { alignItems: 'center' },
  neededBeside: { flexDirection: 'row', gap: space.sm },
  needed: { color: palette.muted, lineHeight: 15 },
  endRoom: { width: endSize },
  end: { width: endSize, height: endSize, borderRadius: endSize / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: voteDock.fitting },
  actions: { flexDirection: 'row', gap: space.xs },
  // The words are centred, so a key needs no room at its sides: on the narrowest phone the longest
  // language's words and a two-figure tie under the count then all stay whole.
  key: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: keyHeight, paddingHorizontal: 0, paddingVertical: space.xs, flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.control, boxShadow: 'inset 0 1px 0 #ffffff30, inset 0 -2px 3px #00000055' },
  wide: { flexGrow: 2, flexDirection: 'row', gap: space.xs, paddingHorizontal: space.xs },
  icon: { flexShrink: 0 },
  keyLabel: { color: palette.text, fontSize: 15, lineHeight: 18, textAlign: 'center', minWidth: 0, flexShrink: 1 },
})
