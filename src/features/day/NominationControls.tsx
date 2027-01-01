import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Translate } from '../../content'
import { focusRingProps, isHovered } from '../../ui/Button'
import { layerAbove } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { Enter } from '../../ui/Enter'
import { InkTexture } from '../../ui/InkTexture'
import { motion, palette, radius, shadows, space, tabular, touch, type, voteDock } from '../../ui/theme'

// What the dock offers under its heading. While the count runs, the two answers for the seat being
// asked, and a button that ends the vote where it stands. Once it has closed, the result: the
// nominee on the block, with a way to take the skull back off, the question whether to put them
// there by hand when the count stopped short, or nothing more to say.
export type VoteKeys =
  | { readonly kind: 'count'; readonly asked: string; readonly onAnswer: (up: boolean) => void; readonly onEnd: () => void }
  | { readonly kind: 'block'; readonly onKeep: () => void; readonly onCancel: () => void }
  | { readonly kind: 'ask'; readonly onNo: () => void; readonly onBlock: () => void }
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
  // The card in the ring can be too narrow for the count between the keys.
  const [width, setWidth] = useState<number>(voteDock.rowFrom)
  const wide = width >= voteDock.rowFrom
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
  // The number turns brass once the hands reach the count that executes, so the table reads the
  // result before the skull lands.
  const reached = count >= thresholds.execute
  const threshold = exile ? t('day.votesToExile', { count: thresholds.execute })
    : thresholds.tie === undefined ? t('day.votesToExecute', { count: thresholds.execute })
    : t('day.votesToTieExecute', { count: thresholds.tie, execute: thresholds.execute })
  const counting = keys.kind === 'count'
  const between = wide && counting
  const voter = counting ? <Text numberOfLines={1} aria-hidden style={styles.voter}>{keys.asked}</Text> : null
  const tie = between && thresholds.tie !== undefined
  // Atomic, so a new count is announced with what it is counted against, not as a bare number.
  // The words under or beside the number are read as the one sentence they stand for.
  const tally = <View accessibilityLiveRegion="polite" aria-atomic style={between ? styles.between : styles.beside}>
    <Text style={[styles.count, between && styles.countBetween, tie && styles.countTie, reached && styles.countReached]}>{count}</Text>
    <View role="img" accessibilityLabel={threshold} style={between && styles.neededBetween}>
      <Text numberOfLines={1} style={[type.text.small, tabular, styles.needed, tie && styles.tie]}>{t('day.outOf', { count: thresholds.execute })}</Text>
      {thresholds.tie === undefined ? null
        : <Text numberOfLines={1} style={[type.text.small, tabular, styles.needed, tie && styles.tie]}>{t('day.tieAt', { count: thresholds.tie })}</Text>}
    </View>
  </View>
  return <Enter from="vote" role="region" accessibilityLabel={title}
    onLayout={event => setWidth(event.nativeEvent.layout.width)}
    style={styles.card}>
    <InkTexture radius={radius.dialog - 1} />
    <View style={styles.headingRow}>
      {between ? <View style={styles.endRoom} /> : null}
      <View style={[styles.heading, !wide && styles.stackedHeading]}>
        {exile ? <Text numberOfLines={wide ? 1 : 2} style={styles.who}>{title}</Text>
          : <NominationNames by={by} of={of} template={t(keys.kind === 'ask' ? 'day.blockQuestion' : 'day.nominationArrow')} wide={wide} />}
        {between ? null : counting ? <View style={styles.voterLine}>{voter}{tally}</View> : tally}
      </View>
      {keys.kind === 'count' ? <View style={[between && styles.endRoom, styles.endCorner]}>
        <Pressable {...focusRingProps()} accessibilityRole="button" accessibilityLabel={t('day.endVote')} onPress={keys.onEnd}
          style={state => [styles.end, { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
          <Icon name="endVote" size={20} color={palette.muted} />
        </Pressable>
      </View> : null}
    </View>
    <View style={styles.actions}>
      {keys.kind === 'count' ? <>
        <VoteButton label={t('day.noHand')} spoken={`${t('day.noHand')}. ${keys.asked}`} icon="noHand" onPress={() => keys.onAnswer(false)} />
        {between ? <View style={styles.middle}>{voter}{tally}</View> : null}
        <VoteButton label={t('day.handUp')} spoken={`${t('day.handUp')}. ${keys.asked}`} icon="hand" primary onPress={() => keys.onAnswer(true)} />
      </> : <Result keys={keys} of={of} t={t} />}
    </View>
  </Enter>
}

// Keep the verb where the language puts it. Only the names shorten, each able to take the
// space the other leaves. Splitting the template also works when a player nominates themselves.
// The question about the block names its one player as {name}, the nominee. Its words are most of
// the sentence, so they take the room they need and fold only once the name has none left to give.
const NominationNames = ({ by, of, template, wide }: {
  readonly by: string; readonly of: string; readonly template: string; readonly wide: boolean
}) => {
  const parts = template.split(/(\{by\}|\{of\}|\{name\})/).filter(Boolean).map(part => ({
    name: part === '{by}' || part === '{of}' || part === '{name}',
    // French sets a space before its question mark, which must not go to a line of its own.
    text: part === '{by}' ? by : part === '{of}' || part === '{name}' ? of : part.trim().replace(/ ([?!:;])/g, '\u00a0$1'),
  }))
  const words = template.includes('{name}') ? 'auto' : 'fit-content(40%)'
  const columns = parts.map(part => part.name ? 'minmax(0, max-content)' : words)
  return <div style={{ display: 'grid', alignItems: 'center', minWidth: 0, maxWidth: '100%', gap: wide ? space.sm : space.xs,
    gridTemplateColumns: columns.join(' ') }}>
    {parts.map(({ name, text }, i) => <Text key={i} numberOfLines={name && wide ? 1 : 2}
      style={name ? styles.who : styles.verb}>{text}</Text>)}
  </div>
}

// The result takes the place of the two keys the moment the last seat answers, so its own keys
// wait half a second: a tap meant for the count, still on its way, must not take the skull back off.
const Result = ({ keys, of, t }: { readonly keys: Exclude<VoteKeys, { kind: 'count' }>; readonly of: string; readonly t: Translate }) => {
  const [waiting, setWaiting] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setWaiting(false), 500)
    return () => clearTimeout(timer)
  }, [])
  if (keys.kind === 'done') return <VoteButton label={t('common.done')} icon="check" waiting={waiting} onPress={keys.onDone} />
  if (keys.kind === 'ask') return <>
    <VoteButton label={t('day.blockNo')} icon="close" waiting={waiting} onPress={keys.onNo} />
    <VoteButton label={t('board.onBlock')} icon="skull" primary waiting={waiting} onPress={keys.onBlock} />
  </>
  return <>
    <VoteButton label={t('day.undoBlock')} waiting={waiting} onPress={keys.onCancel} />
    <VoteButton label={t('history.onBlock', { name: of })} icon="skull" primary wide waiting={waiting} onPress={keys.onKeep} />
  </>
}

// Cream marks the key that records a hand or keeps the skull; the rest share the dark fitting.
// Each key is a tall half of the dock, its icon above its word, so a thumb finds it without a look.
const VoteButton = ({ label, spoken, icon, primary, wide, waiting, onPress }: {
  readonly label: string
  readonly spoken?: string // the label with the player it answers for
  readonly icon?: IconName
  readonly primary?: boolean
  readonly wide?: boolean // a sentence rather than a word: extra room, the icon beside it and a second line
  readonly waiting?: boolean // drawn as ready, but not yet taking a tap
  readonly onPress: () => void
}) => {
  const ink = primary ? palette.wine : palette.text
  return <Pressable {...focusRingProps()} accessibilityRole="button" {...(spoken ? { accessibilityLabel: spoken } : {})} disabled={waiting} onPress={onPress}
    style={state => [styles.key, primary && styles.primary, wide && styles.wide,
      isHovered(state) && { opacity: 0.88 }, state.pressed && { opacity: motion.pressedOpacity, boxShadow: shadows.ticketPressed }]}>
    <InkTexture radius={radius.tile} />
    {icon ? <Icon name={icon} size={wide ? 22 : 30} color={ink} /> : null}
    <Text numberOfLines={!icon ? 3 : wide ? 2 : 1} style={[type.text.strong, styles.keyLabel, !icon && styles.undo, { color: ink }]}>{label}</Text>
  </Pressable>
}

// The keys' height: half again a touch target, which the status band leaves room for.
const keyHeight = 64
// Ending the count takes a full touch target in the heading's corner.
const endSize = 32

const styles = StyleSheet.create({
  card: { width: '100%', padding: space.xs, gap: space.xs, backgroundColor: voteDock.surface,
    borderColor: voteDock.edge, borderWidth: 1, borderRadius: radius.dialog, boxShadow: shadows.lifted },
  // The dock keeps its height when the result comes up.
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: endSize },
  heading: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: space.sm },
  stackedHeading: { flexDirection: 'column', rowGap: space.xxs },
  who: { ...type.text.strong, color: palette.text, textAlign: 'center', flexShrink: 1, minWidth: 0 },
  verb: { ...type.text.detail, color: palette.accent, textAlign: 'center', lineHeight: endSize / 2 },
  // A fixed share keeps both keys still as the count passes from a short name to a long one.
  middle: { width: '26%', alignItems: 'center', justifyContent: 'center' },
  voterLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '100%' },
  voter: { ...type.text.strong, color: palette.text, fontSize: 14, lineHeight: 16, flexShrink: 1, maxWidth: '100%' },
  between: { alignItems: 'center', maxWidth: '100%' },
  beside: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  count: { ...type.text.tally, fontSize: 24, lineHeight: 26, color: palette.text },
  countBetween: { fontSize: 32, lineHeight: 32 },
  countTie: { fontSize: 24, lineHeight: 24 },
  tie: { fontSize: 12, lineHeight: 12 },
  countReached: { color: palette.accent },
  neededBetween: { alignItems: 'center', maxWidth: '100%' },
  needed: { color: palette.muted, lineHeight: 15 },
  // Matching space on the left centres short names and gives way to long ones.
  endRoom: { flexBasis: 0, flexGrow: 1 },
  endCorner: { minWidth: touch - space.xs, alignItems: 'flex-end' },
  end: { width: touch, height: touch, marginTop: -space.sm, marginBottom: -space.xs, marginRight: -space.xs,
    borderRadius: touch / 2, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: space.xs },
  // The words are centred, so a key needs no room at its sides: on the narrowest phone the longest
  // language's words and a two-figure tie under the count then all stay whole.
  key: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: keyHeight, paddingHorizontal: 0, paddingVertical: space.xs, flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: space.xxs, borderRadius: radius.tile, backgroundColor: voteDock.fitting,
    boxShadow: 'inset 0 0 0 1px #ffddbd50, inset 0 -3px 4px #1e091255' },
  primary: { backgroundColor: palette.parchment, boxShadow: 'inset 0 1px 1px #fffd, inset 0 -3px 4px #692b193d' },
  undo: { fontSize: 14, lineHeight: 17, paddingHorizontal: space.xs },
  wide: { flexGrow: 1.4, flexDirection: 'row', gap: space.xs, paddingHorizontal: space.xs },
  keyLabel: { color: palette.text, fontSize: 15, lineHeight: 18, textAlign: 'center', minWidth: 0, flexShrink: 1 },
})
