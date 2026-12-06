import { useEffect, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import type { Translate } from '../../content'
import { focusStyle, isFocused } from '../../ui/Button'
import { layerAbove, useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { usePresence } from '../../ui/motion'
import { motion, palette, radius, space, tabular, type, voteDock } from '../../ui/theme'

// MOCKUP ONLY: which layout of the dock to draw, read once from localStorage ('vote-variant').
// '0' is the dock as PR #98 draws it; 'A' to 'D' are the proposals.
const variant = (() => { try { return localStorage.getItem('vote-variant') ?? '0' } catch { return '0' } })()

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
  // The names, the pips and the tally share one line when docked across a board; in the ring's
  // centre, where the card is narrower, the names take a line of their own above the other two.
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
  const who = exile ? t('day.exileOf', { of }) : <>{by}<Text style={styles.arrow}>{' → '}</Text>{of}</>
  const end = (size: number) => keys.kind === 'count' ? <Pressable accessibilityRole="button" accessibilityLabel={t('day.endVote')} hitSlop={space.sm} onPress={keys.onEnd}
    style={state => [styles.end, { width: size, height: size, borderRadius: size / 2, opacity: state.pressed ? motion.pressedOpacity : 1 }, focusStyle(palette, focusVisible && isFocused(state))]}>
    <Icon name="close" size={16} color={palette.text} />
  </Pressable> : <View style={{ width: size }} />
  const answers = keys.kind === 'count' ? <>
    <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" onPress={() => keys.onAnswer(false)} />
    <VoteButton label={t('day.handUp')} spoken={`${t('day.handUp')}. ${keys.asked}`} icon="hand" brass onPress={() => keys.onAnswer(true)} />
  </> : <Result keys={keys} of={of} t={t} />
  const tally = (size: number) => <View accessibilityLiveRegion="polite" aria-atomic style={styles.tally}>
    <Text style={[styles.tallyText, { lineHeight: size + 2 }]}>
      <Text style={[styles.count, { fontSize: size, lineHeight: size + 2 }, reached && styles.countReached]}>{count}</Text>
      {' '}
      <Text style={[type.text.small, tabular, styles.countLabel]}>{t('day.outOf', { count: thresholds.execute })}</Text>
    </Text>
  </View>
  const shell = (children: React.ReactNode) => <Animated.View role="region" accessibilityLabel={title}
    style={[styles.card, { opacity, transform: [{ scale }] }]}>{children}</Animated.View>

  // A. The count sits between the two keys, where the thumbs already are; the heading is only the names.
  if (variant === 'A') return shell(<>
    <View style={styles.headingRow}>
      <View style={{ width: 32 }} />
      <Text numberOfLines={1} style={[type.text.strong, styles.who, styles.fill]}>{who}</Text>
      {end(32)}
    </View>
    <View style={styles.actions}>
      {keys.kind === 'count' ? <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" tall onPress={() => keys.onAnswer(false)} /> : null}
      <View accessibilityLiveRegion="polite" aria-atomic style={styles.centre}>
        <Text style={[styles.count, styles.centreCount, reached && styles.countReached]}>{count}</Text>
        <Text style={[type.text.small, tabular, styles.centreLabel]}>{t('day.outOf', { count: thresholds.execute })}</Text>
        {thresholds.tie === undefined ? null : <Text style={[type.text.small, tabular, styles.centreLabel]}>{t('day.tieAt', { count: thresholds.tie })}</Text>}
      </View>
      {keys.kind === 'count' ? <VoteButton label={t('day.handUp')} spoken={`${t('day.handUp')}. ${keys.asked}`} icon="hand" brass tall onPress={() => keys.onAnswer(true)} />
        : <Result keys={keys} of={of} t={t} />}
    </View>
  </>)

  // B. The bars get a line of their own, the dock's whole width, and end on the number they fill
  // toward. The bar that executes carries the skull, the one that ties an equals sign.
  if (variant === 'B') {
    const bars = Array.from({ length: thresholds.execute }, (_, i) => i + 1)
    return shell(<>
      <View style={styles.headingRow}>
        <View style={{ width: 28 }} />
        <Text numberOfLines={1} style={[type.text.strong, styles.who, styles.fill]}>{who}</Text>
        {end(28)}
      </View>
      <View style={styles.gaugeRow}>
        <View role="img" accessibilityLabel={threshold} style={styles.gauge}>
          {bars.map(bar => <View key={bar} style={[styles.bar, bar <= count && styles.pipOn, bar === thresholds.tie && bar > count && styles.barTie, bar === thresholds.execute && bar > count && styles.barGoal]}>
            {bar === thresholds.execute ? <Icon name="skull" size={14} color={bar <= count ? palette.onAccent : palette.accent} />
              : bar === thresholds.tie ? <Text style={[styles.equals, { color: bar <= count ? palette.onAccent : palette.muted }]}>=</Text> : null}
          </View>)}
        </View>
        {tally(24)}
      </View>
      <View style={styles.actions}>{answers}</View>
    </>)
  }

  // C. The dock's title is the player the keys answer for; the nomination steps back to a small
  // line above it, and the cross becomes a word.
  if (variant === 'C') return shell(<>
    <View style={[styles.headingRow, styles.spread]}>
      <Text numberOfLines={1} style={[type.text.small, styles.nomination]}>{who}</Text>
      {keys.kind === 'count' ? <Pressable accessibilityRole="button" hitSlop={space.sm} onPress={keys.onEnd}
        style={state => [styles.endWord, { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
        <Text style={[type.text.label, styles.endWordText]}>{MOCK.end}</Text>
        <Icon name="close" size={12} color={palette.text} />
      </Pressable> : null}
    </View>
    <View style={[styles.headingRow, styles.spread, styles.askedRow]}>
      <View style={styles.askedName}>
        <Text numberOfLines={1} style={[type.display.title, styles.asked]}>{keys.kind === 'count' ? MOCK.ask(keys.asked) : of}</Text>
      </View>
      <View style={styles.measure}>
        {thresholds.tie === undefined ? null : <Text style={[type.text.small, tabular, styles.tie]}>{t('day.tieAt', { count: thresholds.tie })}</Text>}
        {tally(28)}
      </View>
    </View>
    <View style={styles.actions}>{answers}</View>
  </>)

  // D. The threshold is said in words, and ending the vote is a key with its name, between the
  // two answers where neither thumb rests.
  if (variant === 'D') return shell(<>
    <Text numberOfLines={1} style={[type.text.strong, styles.who]}>{who}</Text>
    <View accessibilityLiveRegion="polite" aria-atomic style={styles.sentence}>
      <Text style={[styles.count, reached && styles.countReached]}>{count}</Text>
      <Text style={[type.text.strong, tabular, styles.sentenceText]}>
        {thresholds.tie === undefined ? MOCK.toExecute(thresholds.execute, exile) : MOCK.toTie(thresholds.tie, thresholds.execute)}
      </Text>
    </View>
    <View style={styles.actions}>
      {keys.kind === 'count' ? <>
        <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" onPress={() => keys.onAnswer(false)} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('day.endVote')} onPress={keys.onEnd}
          style={state => [styles.key, styles.endKey, { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
          <Icon name="flag" size={20} color={palette.muted} />
          <Text style={[type.text.label, styles.endKeyText]}>{MOCK.end}</Text>
        </Pressable>
        <VoteButton label={t('day.handUp')} spoken={`${t('day.handUp')}. ${keys.asked}`} icon="hand" brass onPress={() => keys.onAnswer(true)} />
      </> : <Result keys={keys} of={of} t={t} />}
    </View>
  </>)

  return <Animated.View role="region" accessibilityLabel={title}
    onLayout={event => setOneRow(event.nativeEvent.layout.width >= 300)}
    style={[styles.card, { opacity, transform: [{ scale }] }]}>
    {/* The keys take the whole width under the heading, so the tally sits up here by the pips
        it fills, and the cross that ends the vote keeps to the heading's corner. */}
    <View style={styles.headingRow}>
      <View style={[styles.heading, !oneRow && styles.stackedHeading]}>
        <Text style={[type.text.strong, styles.who]}>
          {exile ? t('day.exileOf', { of }) : <>{by}<Text style={styles.arrow}>{' → '}</Text>{of}</>}
        </Text>
        <View style={styles.measure}>
          <View role="img" accessibilityLabel={threshold} style={styles.pips}>
            {pips.map(pip => <View key={pip} style={[styles.pip, pip <= count && styles.pipOn,
              pip === thresholds.tie && styles.pipTie, pip === thresholds.execute && styles.pipGoal]} />)}
            {thresholds.tie === undefined ? null : <Text style={[type.text.small, tabular, styles.tie]}>{t('day.tieAt', { count: thresholds.tie })}</Text>}
          </View>
          {/* Atomic, so a new count is announced with its threshold, "3 of 5", not as a bare number. */}
          <View accessibilityLiveRegion="polite" aria-atomic style={styles.tally}>
            {/* One text, so the count and its word read as one phrase. */}
            <Text style={styles.tallyText}>
              <Text style={[styles.count, reached && styles.countReached]}>{count}</Text>
              {' '}
              <Text style={[type.text.small, tabular, styles.countLabel]}>{t('day.outOf', { count: thresholds.execute })}</Text>
            </Text>
          </View>
        </View>
      </View>
      {keys.kind === 'count' ? <Pressable accessibilityRole="button" accessibilityLabel={t('day.endVote')} hitSlop={space.sm} onPress={keys.onEnd}
        style={state => [styles.end, { opacity: state.pressed ? motion.pressedOpacity : 1 }, focusStyle(palette, focusVisible && isFocused(state))]}>
        <Icon name="close" size={16} color={palette.text} />
      </Pressable> : null}
    </View>
    <View style={styles.actions}>
      {keys.kind === 'count' ? <>
        <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" onPress={() => keys.onAnswer(false)} />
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
const VoteButton = ({ label, spoken, icon, brass, wide, tall, waiting, onPress }: {
  readonly tall?: boolean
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
    style={state => [styles.key, wide && styles.wide, tall && styles.tall, { backgroundColor: brass ? palette.accent : voteDock.fitting,
      opacity: state.pressed ? motion.pressedOpacity : 1 },
      focusStyle(palette, focusVisible && isFocused(state))]}>
    {icon ? <View style={styles.icon}><Icon name={icon} size={wide ? 20 : 24} color={ink} /></View> : null}
    <Text numberOfLines={wide ? 2 : 1} style={[type.text.strong, styles.keyLabel, { color: ink }]}>{label}</Text>
  </Pressable>
}

// MOCKUP ONLY: French words the proposals need and the locales do not have yet.
const MOCK = {
  end: 'Terminer',
  ask: (name: string) => `${name} ?`,
  toExecute: (n: number, exile: boolean) => `sur ${n} pour ${exile ? 'exiler' : 'exécuter'}`,
  toTie: (tie: number, execute: number) => `sur ${execute} pour exécuter · ${tie} égalise`,
}

// The keys' height: half again a touch target, which the status band leaves room for.
const keyHeight = 60
// The cross that ends a vote: small, as it is not a key for the count, in the heading's corner.
const endSize = 28

const styles = StyleSheet.create({
  card: { width: '100%', padding: space.xs, gap: space.xs, backgroundColor: voteDock.surface,
    borderColor: voteDock.edge, borderWidth: 1, borderRadius: radius.control },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  // The heading centres in the room the cross leaves, so a 320-point phone keeps it on one line.
  heading: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center',
    columnGap: space.sm, rowGap: space.xxs },
  stackedHeading: { flexDirection: 'column' },
  who: { color: palette.text, textAlign: 'center' },
  arrow: { color: palette.accent },
  measure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, flexShrink: 1, minWidth: 0 },
  pips: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, flexShrink: 1, minWidth: 0 },
  // A twentieth hand still fits a 320-point phone: pips narrow before the row wraps.
  pip: { width: 14, flexShrink: 1, minWidth: 4, height: 6, borderRadius: 3, backgroundColor: voteDock.fitting },
  pipOn: { backgroundColor: palette.accent },
  pipGoal: { outlineWidth: 1.5, outlineStyle: 'solid', outlineColor: palette.accent, outlineOffset: 1 },
  pipTie: { outlineWidth: 1.5, outlineStyle: 'solid', outlineColor: palette.muted, outlineOffset: 1 },
  tie: { color: palette.muted, marginLeft: space.xxs },
  // The tally is the number the table watches, so it is the largest thing in the dock. The outer
  // text takes the count's line, or the browser's default line would add its own height.
  count: { ...type.text.tally, fontSize: 24, lineHeight: 26, color: palette.text },
  countReached: { color: palette.accent },
  countLabel: { color: palette.muted },
  tallyText: { fontSize: 13, lineHeight: 26 },
  tally: { flexShrink: 0 },
  end: { width: endSize, height: endSize, borderRadius: endSize / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: voteDock.fitting },
  actions: { flexDirection: 'row', gap: space.xs },
  fill: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  spread: { justifyContent: 'space-between' },
  tall: { minHeight: 64 },
  centre: { width: 76, alignItems: 'center', justifyContent: 'center' },
  centreCount: { fontSize: 34, lineHeight: 34 },
  centreLabel: { color: palette.muted, lineHeight: 15 },
  gaugeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  gauge: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 3 },
  bar: { flexGrow: 1, flexBasis: 0, minWidth: 0, height: 16, borderRadius: 5, backgroundColor: voteDock.fitting, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  barGoal: { boxShadow: `inset 0 0 0 1.5px ${palette.accent}` },
  barTie: { boxShadow: `inset 0 0 0 1.5px ${palette.muted}` },
  equals: { fontFamily: type.text.strong.fontFamily, fontSize: 14, lineHeight: 16 },
  nomination: { color: palette.text, flexShrink: 1, minWidth: 0, paddingLeft: space.xs },
  endWord: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 24, paddingHorizontal: space.sm, borderRadius: 12, backgroundColor: voteDock.fitting, flexShrink: 0 },
  endWordText: { color: palette.text },
  askedRow: { paddingHorizontal: space.xs },
  askedName: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1, minWidth: 0 },
  askedRing: { width: 16, height: 16, borderRadius: 8, borderWidth: 2.5, borderColor: palette.text, flexShrink: 0 },
  asked: { color: palette.text, flexShrink: 1, minWidth: 0 },
  sentence: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: space.xs },
  sentenceText: { color: palette.text, fontSize: 15, lineHeight: 26 },
  endKey: { flexGrow: 0, flexBasis: 68, backgroundColor: voteDock.surface, borderWidth: 1, borderColor: voteDock.fitting, boxShadow: 'none' },
  endKeyText: { color: palette.muted },
  key: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: keyHeight, paddingHorizontal: space.xs, paddingVertical: space.xs, flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.control, boxShadow: 'inset 0 1px 0 #ffffff30, inset 0 -2px 3px #00000055' },
  wide: { flexGrow: 2, flexDirection: 'row', gap: space.xs },
  icon: { flexShrink: 0 },
  keyLabel: { color: palette.text, fontSize: 15, lineHeight: 18, textAlign: 'center', minWidth: 0, flexShrink: 1 },
})
