import { memo, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { ViewInstance } from 'react-native'

import type { Translate } from '../../content'
import type { EventId, SeatId } from '../../engine'
import { Appear } from '../../ui/Appear'
import { domElement } from '../../ui/focus'
import { durationFor, useReducedMotion } from '../../ui/motion'
import { Seat } from '../../ui/Seat'
import type { SeatChip } from '../../ui/Seat'
import { motion, palette, tabular, tokenSize, type } from '../../ui/theme'
import { Icon } from '../../ui/icons'
import type { SeatView } from './board'
import { sameSeat } from './board'
import { voteBadgeSize } from './ringLayout'
import type { Landing } from './useSeatDrag'

export const seatLiftScale = 0.9

export interface SeatHandlers {
  readonly tap: (seatId: SeatId, allowed: boolean) => void
  readonly openMenu: (seatId: SeatId) => void
  readonly addReminder: (seatId: SeatId) => void
  readonly removeReminder: (placedBy: EventId) => void
  readonly editNote: (placedBy: EventId) => void
  readonly expand: (seatId: SeatId, open: boolean) => void
  readonly landing: (seatId: SeatId) => Landing | undefined // where a dropped seat was let go, once
}

interface RingSeatProps {
  readonly seat: SeatView
  readonly size: number
  readonly x: number // the token's centre
  readonly y: number
  readonly cx: number // the ring's centre, where a dealt token starts
  readonly cy: number
  readonly angle: number // the reminders' outward direction
  readonly raised: boolean // its reminder stack is open over its neighbours
  readonly rank: number | undefined
  readonly stagger: number
  readonly arrived: boolean
  readonly seatCount: number
  readonly index: number // its place round the ring
  readonly turnDelay: number // stagger a group turned face up together
  readonly placed: string // where it was laid out, '' on the circle, so a new place glides
  readonly selected: boolean | undefined // a toggle only while the ring answers a pick or a vote
  readonly pickable: boolean | undefined // set while a panel asks the ring for seats
  readonly allowed: boolean
  readonly quietPick: boolean
  readonly readOnly: boolean
  readonly editChips: boolean // identity chips open the seat menu
  readonly canRemove: boolean // placed reminders come off on a tap, and placed notes open for editing
  readonly canDrag: boolean // placed reminders and notes can be dragged to another seat
  readonly lifted: string | undefined // the key of this seat's chip being dragged
  readonly dropTarget: boolean // a dragged reminder or seat would land here
  readonly seatLifted: boolean // this seat is being dragged: it stays in its place, faded, until it lands
  readonly parted: string | undefined // a transform stepping it aside from the gap a dragged seat is over
  readonly swapping: boolean // a dragged seat would trade places with this one
  readonly swapLabel: string | undefined // set while a picked-up seat could swap with this one
  readonly canAdd: boolean
  readonly pickLabel: string | undefined // what a tap on this seat does during a pick that says so
  readonly marked: number | undefined // a recorded hand's place in the count, shown on its badge
  readonly markedLabel: string | undefined // and read with the seat's own name
  readonly askedLabel: string | undefined // set on the seat a count is asking, which wears the cream ring
  readonly t: Translate
  readonly handlers: SeatHandlers
}

// The board view is rebuilt on every edit, so a seat compares its view by value: one seat's
// edit leaves the other tokens, their art and their printed names alone.
const sameRingSeat = (a: RingSeatProps, b: RingSeatProps) =>
  (Object.keys(a) as (keyof RingSeatProps)[]).every(key => key === 'seat' ? sameSeat(a.seat, b.seat) : a[key] === b[key])

export const RingSeat = memo(function RingSeat({ seat, size, x, y, cx, cy, angle, raised, rank, stagger, arrived, seatCount, index, turnDelay, placed, selected, pickable, allowed,
  quietPick, readOnly, editChips, canRemove, canDrag, lifted, dropTarget, seatLifted, parted, swapping, swapLabel, canAdd, pickLabel, marked, markedLabel, askedLabel, t, handlers }: RingSeatProps) {
  const reduced = useReducedMotion()
  const empty = seat.character === ''
  const chips: readonly SeatChip[] = seat.chips.map((c) => ({
    key: c.key,
    label: c.label,
    ...(c.character !== undefined ? { character: c.character } : {}),
    ...(c.alignment ? { alignment: c.alignment } : {}),
    ...(canDrag && c.placedBy !== undefined ? { draggable: true } : {}),
    ...(lifted === c.key ? { lifted: true } : {}),
    ...(c.placedBy !== undefined
      ? canRemove ? c.character === undefined ? {
          onPress: () => handlers.editNote(c.placedBy!),
          accessibilityLabel: t('board.editNote', { note: c.label }),
        } : {
          onPress: () => handlers.removeReminder(c.placedBy!),
          accessibilityLabel: t('board.removeChip', { label: c.label }),
        } : {}
      : editChips ? { onPress: () => handlers.openMenu(seat.id) } : {}),
  }))
  // A face-down token has no character to tell, so it reads as its name and life.
  const label = seat.faceDown
    ? seat.dead ? `${seat.name}, ${t('board.dead')}` : seat.name
    : empty
    ? t('board.seatEmpty', { name: seat.name })
    : seat.dead
      ? t(seat.ghostVote ? 'board.seatA11yDeadUnspent' : 'board.seatA11yDeadSpent', { name: seat.name, character: seat.characterName })
      : t('board.seatA11y', {
          name: seat.name,
          character: seat.characterName,
        })
  return (
    <Dealt raised={raised} size={size} x={x} y={y} cx={cx} cy={cy} {...(rank !== undefined ? { rank } : {})}
      stagger={stagger} arrived={arrived} seatCount={seatCount} index={index} placed={placed} landing={() => handlers.landing(seat.id)}>
      <div data-seat-context-target={seat.id} title={pickLabel} style={{ opacity: seatLifted ? motion.dimOpacity : 1, transform: parted ?? 'none',
        transition: `transform ${durationFor(motion.duration.mark, reduced)}ms ${motion.css.ease}, opacity ${durationFor(motion.duration.mark, reduced, true)}ms` }}>
      <Seat

        size={size}
        name={seat.name}
        {...(empty ? {} : { character: seat.character, characterName: seat.characterName, ...(seat.veiled ? {} : { alignment: seat.alignment }) })}
        dead={seat.dead}
        veiled={seat.veiled === true}
        faceDown={seat.faceDown === true}
        turnDelay={turnDelay}
        onBlock={seat.onBlock === true}
        ghostVote={seat.ghostVote}
        nominator={seat.nominator === true}
        nominee={seat.nominee === true}
        selected={selected}
        asked={askedLabel !== undefined}
        dropTarget={dropTarget}
        {...(pickable !== undefined ? { pickable } : {})}
        quietPick={quietPick}
        chips={chips}
        remindersLabel={t('board.inspectReminders', { name: seat.name, count: chips.length })}
        onRemindersExpanded={(open) => handlers.expand(seat.id, open)}
        {...(canAdd ? { onAddReminder: () => handlers.addReminder(seat.id), addReminderLabel: t('board.addSeatReminder', { name: seat.name }) } : {})}
        angle={angle}
        {...(!readOnly ? { onPress: () => handlers.tap(seat.id, allowed) } : {})}
        accessibilityLabel={[label, seat.onBlock ? t('board.onBlock') : undefined, seat.nominator ? t('board.nominatorToday') : undefined,
          seat.nominee ? t('board.nomineeToday') : undefined, pickLabel, swapLabel, markedLabel, askedLabel].filter(Boolean).join('. ')}
      />
      </div>
      {swapping ? <Appear pointerEvents="none" style={styles.swapBadge}>
        <View aria-hidden style={styles.swapDisc}><Icon name="swap" size={18} color={palette.onAccent} /></View>
      </Appear> : null}
      {marked !== undefined ? <Appear pointerEvents="none" style={styles.votedBadge}>
        <View aria-hidden style={styles.votedDisc}><Text style={[type.text.strong, tabular, styles.votedNumber]}>{marked}</Text></View>
      </Appear> : null}
    </Dealt>
  )
}, sameRingSeat)

interface DealtProps {
  readonly raised: boolean
  readonly size: number
  readonly x: number // the token's centre
  readonly y: number
  readonly cx: number // the ring's centre, where a dealt token starts
  readonly cy: number
  readonly rank?: number // set on the render where this seat was dealt: its place in the stagger
  readonly stagger: number // ms between one dealt token and the next
  readonly arrived: boolean // added to a ring already on screen
  readonly seatCount: number
  readonly index: number
  readonly placed: string
  readonly landing: () => Landing | undefined // a dropped seat glides in from where it was let go
  readonly children: ReactNode
}

// A seat's place on the band, and its motion. Dealt, it flies from the centre at corner size to
// its place at full size, after its rank's share of the stagger. Added, it grows in; and when a
// seat is added, removed, laid out or put back on the circle, or the ring turns, the seats glide
// from where they were to their new places. A resize or a measured control moves the seats at
// once, so only a change of seat count, of a seat's place in the order or of where it was laid out
// glides, and a token still in the deal has its start moved to the new centre.
// Each run is WAAPI on the compositor, started before the first paint, and a re-render
// mid-flight leaves it alone. Under reduced motion the token is simply there.
const Dealt = ({ size, x, y, cx, cy, rank, stagger, arrived, seatCount, index, placed, landing, children, raised }: DealtProps) => {
  const reduced = useReducedMotion()
  const place = useRef<ViewInstance>(null)
  const dealing = useRef<Animation | undefined>(undefined)
  const element = () => {
    const node = domElement(place.current)
    return !reduced && typeof node?.animate === 'function' ? node : undefined
  }
  const fromCentre = () => [
    { opacity: 0, transform: `translate(${cx - x}px, ${cy - y}px) scale(${tokenSize.corner / size})` },
    { opacity: 1, offset: 0.24 },
    { opacity: 1, transform: 'none' },
  ]
  useLayoutEffect(() => {
    if (rank === undefined) return
    // The name and the hit target stay at the seat while its art crosses the board.
    dealing.current = element()?.querySelector<HTMLElement>('[data-seat-disc] [data-token-face]')?.animate(fromCentre(),
      { duration: motion.duration.deal, delay: rank * stagger, easing: motion.css.travel, fill: 'backwards' })
    return () => dealing.current?.cancel()
    // Only a new deal starts a run: the ring re-fits while tokens are in flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rank])
  useLayoutEffect(() => {
    if (arrived) element()?.animate([{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: 'none' }],
      { duration: motion.duration.mark, easing: motion.css.ease })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const moving = useRef<Animation | undefined>(undefined)
  const last = useRef({ x, y, size, seatCount, index, placed })
  useLayoutEffect(() => {
    const before = last.current
    last.current = { x, y, size, seatCount, index, placed }
    const deal = dealing.current
    // Under a point, as recording a layout's share can shift a token by a fraction of one.
    const moved = Math.hypot(before.x - x, before.y - y) >= 1 || before.size !== size
    if (deal?.playState === 'running' && deal.effect instanceof KeyframeEffect) deal.effect.setKeyframes(fromCentre())
    if ((before.seatCount !== seatCount || before.index !== index || before.placed !== placed) && moved) {
      // Moving a seat takes over from any deal still in flight.
      deal?.cancel()
      const dropped = landing()
      const node = element()
      if (!node) return
      const from = dropped ? { x: dropped.x, y: dropped.y, scale: seatLiftScale } : { x: before.x, y: before.y, scale: before.size / size }
      // A second turn can arrive before the first lands. Continue from the visible
      // position, not the previous destination. A drop already has the finger's position.
      if (moving.current?.playState === 'running') {
        if (!dropped) {
          const offset = new DOMMatrixReadOnly(getComputedStyle(node).transform)
          from.x += offset.e
          from.y += offset.f
          from.scale *= offset.a
        }
        moving.current.cancel()
      }
      moving.current = node.animate([{ transform: `translate(${from.x - x}px, ${from.y - y}px) scale(${from.scale})` }, { transform: 'none' }],
        { duration: motion.duration.move, easing: motion.css.ease })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y, cx, cy, size, seatCount, index, placed])
  return (
    <View ref={place} style={[styles.place, { zIndex: raised ? 2 : 0, left: x - size / 2, top: y - size / 2, width: size, height: size }]}>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  swapBadge: { position: 'absolute', top: 0, right: 0 },
  swapDisc: { width: 28, height: 28, borderRadius: 14,
    backgroundColor: palette.accent, borderWidth: 2, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
  votedBadge: { position: 'absolute', top: 0, right: 0 },
  // An ink edge like the swap badge, so the number reads against parchment art and the brass ring.
  votedDisc: { minWidth: voteBadgeSize, height: voteBadgeSize, borderRadius: voteBadgeSize / 2, paddingHorizontal: 3,
    backgroundColor: palette.accent, borderWidth: 2, borderColor: palette.ink,
    alignItems: 'center', justifyContent: 'center' },
  votedNumber: { fontSize: 14, lineHeight: 18, color: palette.onAccent, textAlign: 'center' },
  place: { position: 'absolute' },
})
