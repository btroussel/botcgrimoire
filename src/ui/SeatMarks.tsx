// The states a seat wears on the board, each a small piece laid over a token: the skull of a
// ghost vote a dead seat still holds, the translucent skull of a nominee marked for execution, the
// day's nomination marks, the brass ring around a chosen disc and the cream one around the seat a
// count is asking. Death itself is the greyed token (Token's `dead`), not a
// piece. Each mark arrives with the mark motion so it is seen to happen. One rule: every piece
// here is positioned against the token's box (size x size at the origin) and touches nothing else.
import { memo } from 'react'
import { StyleSheet, View } from 'react-native'

import { Appear } from './Appear'
import { Icon } from './icons'
import { motion, palette, ring, shadows } from './theme'

export interface MarkProps {
  readonly size: number // the token's diameter
}

const blockSvg = { display: 'block' } as const

export const BlockMark = memo(function BlockMark({ size }: MarkProps) {
  const diameter = size * 0.62
  return <View pointerEvents="none" aria-hidden style={{ position: 'absolute',
    left: (size - diameter) / 2, top: (size - diameter) / 2, opacity: 0.65 }}>
    <svg width={diameter} height={diameter} viewBox="0 0 64 64" style={blockSvg}>
      <path d="M32 4C17 4 8 14 8 28c0 10 5 15 13 18v10h22V46c8-3 13-8 13-18C56 14 47 4 32 4Z"
        fill={palette.text} stroke={palette.ink} strokeWidth={3} strokeLinejoin="round" />
      <path d="M15 27c0-8 13-8 13 0s-13 9-13 0Zm21 0c0-8 13-8 13 0s-13 9-13 0ZM32 34l-5 9h10Z" fill={palette.ink} />
      <path d="M28 48v8m8-8v8" stroke={palette.ink} strokeWidth={3} />
    </svg>
  </View>
})

// The ghost vote is the skull a dead seat holds, as a dead player holds the vote token, and gives
// up once the vote is spent. It sits on the top of the rim, clear of the art's centre and of a
// marked nominee's skull, and lands a beat after the token greys when both arrive together.
export const GhostVoteMark = memo(function GhostVoteMark({ size }: MarkProps) {
  const p = palette
  // Large enough to be seen at arm's length on a crowded board, small enough to leave the art.
  const width = Math.max(16, size * 0.3)
  const height = width * 21 / 20
  // A box shadow would draw a rectangle around a skull, so the shadow is cast by its outline.
  const filter = `drop-shadow(${shadows.lifted})`
  return (
    <Appear pointerEvents="none" delay={motion.duration.markStagger}
      style={[styles.ghost, { top: -size * 0.05, left: (size - width) / 2, width, height }, { filter }]}>
      <svg width={width} height={height} viewBox="2 1 20 21" aria-hidden style={blockSvg}>
        <path d="M12 2C6.6 2 3 5.9 3 10.9c0 3.1 1.4 5.3 3.4 6.6V21h11.2v-3.5c2-1.3 3.4-3.5 3.4-6.6C21 5.9 17.4 2 12 2Z"
          fill={p.text} stroke={p.ink} strokeWidth={1.3} strokeLinejoin="round" />
        <ellipse cx={8.3} cy={11.3} rx={2.5} ry={2.8} fill={p.ink} />
        <ellipse cx={15.7} cy={11.3} rx={2.5} ry={2.8} fill={p.ink} />
        <path d="M12 14.1l-1.5 2.7h3Z" fill={p.ink} />
        <path d="M9.6 21v-2.7M12 21v-2.7M14.4 21v-2.7" stroke={p.ink} strokeWidth={1} />
      </svg>
    </Appear>
  )
})

type NominationRole = 'nominator' | 'nominee'

// The same two marks flank the names in the vote, so the heading doubles as a key to the seats.
export const NominationBadge = ({ diameter, role }: { readonly diameter: number; readonly role: NominationRole }) => {
  const pointing = role === 'nominator'
  return <View aria-hidden style={[styles.mark, { width: diameter, height: diameter, borderRadius: diameter / 2,
    backgroundColor: pointing ? palette.accent : palette.text }]}>
    <Icon name={pointing ? 'nominate' : 'nominee'} color={pointing ? palette.onAccent : palette.ink} size={Math.round(diameter * 0.72)} />
  </View>
}

export const NominationMark = memo(function NominationMark({ size, role }: MarkProps & { readonly role: NominationRole }) {
  const diameter = Math.round(Math.max(20, size * 0.28))
  // The centre sits just outside the rim, 25 degrees below the horizontal: a long character name
  // runs nearly that far round, and the night leaves sit at three and nine o'clock.
  const r = size / 2
  const angle = 25 * Math.PI / 180
  const x = r + (role === 'nominator' ? -1 : 1) * 1.1 * r * Math.cos(angle)
  const y = r + 1.1 * r * Math.sin(angle)
  return (
    <Appear pointerEvents="none" style={{ position: 'absolute', left: x - diameter / 2, top: y - diameter / 2,
      boxShadow: `0 0 0 1.5px ${palette.ink}, ${shadows.lifted}`, borderRadius: diameter / 2 }}>
      <NominationBadge diameter={diameter} role={role} />
    </Appear>
  )
})

// A selected disc needs dark ink in a drawer and a bright ring on velvet.
export const SelectedRing = memo(function SelectedRing({ size, paper }: MarkProps & { readonly paper?: boolean }) {
  const p = palette
  const inset = ring.gap + ring.width
  const outer = size + 2 * inset
  // Set with the mark motion: the ring appears as the hand is recorded or the seat picked.
  return (
    <Appear from={1.06} pointerEvents="none" style={[styles.ring, { top: -inset, left: -inset, width: outer, height: outer }]}>
      <View style={[styles.ringLine, { width: outer, height: outer, borderRadius: outer / 2, borderColor: paper ? p.wine : p.accent }]} />
    </Appear>
  )
})

// The cream ring on the seat a count is asking. Cream where a recorded hand is brass, so the one
// seat still to answer stands apart from those that have, with a dark edge to hold it on the felt.
export const AskedRing = memo(function AskedRing({ size }: MarkProps) {
  const inset = ring.gap + ring.width
  const outer = size + 2 * inset
  return (
    <Appear from={1.06} pointerEvents="none" style={[styles.ring, { top: -inset, left: -inset, width: outer, height: outer }]}>
      <View style={[styles.ringLine, styles.asked, { width: outer, height: outer, borderRadius: outer / 2 }]} />
    </Appear>
  )
})

// Available choices use a broken line so they cannot be mistaken for recorded selections.
export const AvailableRing = memo(function AvailableRing({ size }: MarkProps) {
  const inset = ring.gap + ring.width
  const outer = size + 2 * inset
  return <View pointerEvents="none" aria-hidden style={{ position: 'absolute', top: -inset, left: -inset,
    width: outer, height: outer, borderRadius: outer / 2, borderWidth: 2,
    borderStyle: 'dashed', borderColor: palette.accent }} />
})

const styles = StyleSheet.create({
  ghost: { position: 'absolute' },
  mark: { alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0 1px 1px #fff9, inset 0 -2px 2px #4e1b1440' },
  ring: { position: 'absolute' },
  ringLine: { borderWidth: ring.width },
  asked: { borderColor: palette.text, boxShadow: `0 0 0 1px ${palette.ink}, 0 0 10px ${palette.text}66` },
})
