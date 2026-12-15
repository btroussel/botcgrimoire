// The circle of seats. The board fits the oval around its controls and supplies the band,
// token size and positions, so rendering and overlap checks use the same geometry. A
// tap opens the seat's nearby menu, or, while a panel has asked the ring for a seat, picks it; the
// interaction context decides which, so the ring knows nothing about votes or what a pick is
// for. By day a seat's menu nominates: it asks the ring for the nominee, marking the nominator, who
// may nominate themselves with a tap on their own seat. A Traveller's menu also calls for their exile. The deal
// is the ring's motion: a seat that goes from empty to dealt leaves the centre at corner size and
// lands on its place, one after another. A ring opened just after the deal counts every seat as empty before it, so a
// new game opens with the deal. A placed reminder can be dragged to another seat; the hook beside
// this file reads the gesture and the ring says which seat is under it. While the seats are being
// arranged a seat moves the same way, onto another seat to swap the two, into a gap to take
// that place or onto the velvet to stay where it was let go, so the tokens can be laid out as the
// players sit in the room; or by a tap on it and then a tap on where it goes. On touch, a long
// press on a token opens its reminders, as the menu's Reminder does, wherever a tap would open the menu.
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import type { Translate } from '../../content'
import { asCharacterId, character } from '../../content'
import type { EventId, SeatId } from '../../engine'
import { Appear } from '../../ui/Appear'
import { Token } from '../../ui/Token'
import { useBoardInteraction } from '../../ui/BoardInteraction'
import { useReducedMotion } from '../../ui/motion'
import { ReminderChip } from '../../ui/ReminderChip'
import { motion, palette, shadows, space, touch } from '../../ui/theme'
import type { Size } from '../../ui/theme'
import type { SeatView } from './board'
import { centrePanelWidth } from './boardGeometry'
import { ArrangeControls } from './ArrangeControls'
import type { Point } from './freeLayout'
import { countStartBetween, countStartOnRing, stackAngle } from './ring'
import type { BoardControlBounds, RingGeometry } from './ringLayout'
import { SeatContextMenu } from './SeatContextMenu'
import { believed } from './show'
import { useOpenSeatCard } from './useCards'
import { placeSeatMenu } from './seatMenu'
import type { SeatMenuRoom } from './seatMenu'
import { SeatActionDialog } from './SeatActionDialog'
import type { SeatDialogAction } from './SeatActionDialog'
import { CountStart } from './CountStart'
import { edits } from './seat'
import { useEdits } from './useEdits'
import { RingSeat, seatLiftScale, type SeatHandlers } from './RingSeat'
import { useSeatDrag } from './useSeatDrag'

interface Tracked {
  readonly empty: ReadonlyMap<string, boolean> // by seat id, as of the last change
  readonly ranks: ReadonlyMap<string, number> // the seats dealt at that change, in ring order
  readonly arrived: ReadonlySet<string> // the seats added at that change
}

interface Turns {
  readonly down: ReadonlySet<string> // the seats face down as of the last change
  readonly ranks: ReadonlyMap<string, number> // the seats turned up at that change, in ring order
}

export interface SeatRingProps {

  readonly seats: readonly SeatView[]
  readonly band: Size // the ring's band, inside the flank insets
  readonly geometry: RingGeometry // its positions are where the seats are drawn, laid out or on the circle
  readonly free?: boolean // some seat is laid out off the circle
  readonly obstacles?: readonly BoardControlBounds[] // the corner controls a laid-out seat keeps clear of
  readonly readOnly?: boolean
  readonly lit?: readonly SeatId[] // replay: the seats the step on show changed
  readonly t: Translate
  readonly onAddReminder?: (seat: SeatId) => void
  readonly onRemoveReminder?: (placedBy: EventId) => void
  readonly onMoveReminder?: (placedBy: EventId, to: SeatId) => void
  readonly onEditNote?: (placedBy: EventId) => void
  readonly onGap?: (at: number, spot: Point) => void // the gap's index, and where a seat added there would sit clear
  readonly onArrangeDone?: () => void // set while the seats are arranged; Done itself is the toolbar's
  readonly turnAt?: Point // where the arrangement's line sits on a laid-out board, the ring's middle otherwise
  readonly turnDocked?: boolean // the board docks it at its foot, as a laid-out room leaves no clear middle
  readonly onTurnSize?: (size: Size) => void
  // Onto another seat, or into the gap before that index, with the spot clear between its new neighbours.
  readonly onMoveSeat?: (seat: SeatId, to: SeatId | number, spot?: Point) => void
  readonly onPlaceSeat?: (seat: SeatId, at: Point) => void // let go over the velvet, at a spot clear of the rest
  readonly chosenSeat?: SeatId // arranging: the seat a tap picked up, which the next tap moves
  readonly trading?: boolean // the seat picked up swaps its character with the next seat tapped, and stays put
  readonly onTrade?: (seat: SeatId) => void // pick a seat up to swap its character
  readonly ringed?: SeatId // the seat a drawer is changing, which keeps the brass ring meanwhile
  readonly onChooseSeat?: (seat: SeatId | undefined) => void
  readonly panelAt?: Point // where the centre panel sits if the board has room for it between seats
  readonly deal?: boolean // the game was dealt just before the ring opened
  readonly showCards?: boolean // a seat's menu offers Show a card: a game still running
  readonly hands?: readonly SeatId[] // the spectator view: the hands raised, in the count's order
  readonly unrevealed?: readonly SeatId[] // after the ending, the seats the spectators have not seen: a tap shows one
  readonly onReveal?: (seat: SeatId) => void
  // A player's own grimoire of a shared town: the seats and their deaths are the Storyteller's, so
  // the menu cannot remove a seat, kill or revive one, or spend a ghost vote.
  readonly seatsFixed?: boolean
}

// A lifted reminder is drawn a little larger, raised off the board. A lifted seat is drawn a
// little smaller, so the brass ring and badge of the seat it is over still show around it.
const liftScale = 1.15
const noObstacles: readonly BoardControlBounds[] = []
const noSeats: readonly SeatId[] = []

export const SeatRing = memo(function SeatRing(props: SeatRingProps) {
  const { seats, band: viewport, geometry, free = false, obstacles = noObstacles, t, onAddReminder, onRemoveReminder,
    onEditNote, onGap, onArrangeDone, turnAt, turnDocked = false, onTurnSize, onMoveSeat, onChooseSeat, trading = false, onTrade, ringed,
    readOnly = false, lit = noSeats, panelAt, deal = false, showCards = false, hands, unrevealed = noSeats, onReveal, seatsFixed = false } = props
  const interaction = useBoardInteraction()
  const e = useEdits()
  const openSeat = useOpenSeatCard()
  const [expandedSeat, setExpandedSeat] = useState<string | undefined>(undefined)
  const [contextSeat, setContextSeat] = useState<string | undefined>(undefined)
  // The last seat dialog stays mounted after it closes, so it can leave like every other window.
  const [dialog, setDialog] = useState<SeatDialogAction>()
  const [dialogOpen, setDialogOpen] = useState(false)
  const pick = readOnly ? undefined : interaction.pick
  const action = readOnly || pick ? undefined : interaction.seatAction
  const { size, band, positions } = geometry
  const reduced = useReducedMotion()
  const closeContext = () => setContextSeat(undefined)
  const { lifted, root, ghost, dragHandlers, bandView, landing, chipSize, canDrag, arranging, liftedSeat,
    gapPoints, opensGap, gapSpot, mover, moverIndex, aimedGap, partingOf } =
    useSeatDrag(props, !readOnly && !pick && !action, closeContext)
  // Two characters just swapped by a tap, waiting for the board that shows them: the first seat
  // and the character it held.
  const swapped = useRef<{ readonly seats: readonly [SeatId, SeatId]; readonly was: string } | undefined>(undefined)
  const liftedChip = lifted?.grab.chip !== undefined && seats.find(s => s.id === lifted.grab.seat)?.chips.find(c => c.key === lifted.grab.chip)
  const ghostSize = Math.round(chipSize * liftScale)
  const ghostSlot = { width: ghostSize + 2 * space.xs, height: Math.max(touch, ghostSize + 2 * space.xs) }
  // Lifting a reminder closes the seat menu, as any other change of mode does.
  const contextScope = `${e.board?.clock.phase}:${e.board?.clock.night}:${dialogOpen}:${!!interaction.card}:${!!pick}:${!!action}:${!!onGap}:${!!onArrangeDone}:${!!lifted}`
  const [previousScope, setPreviousScope] = useState(contextScope)
  if (previousScope !== contextScope) {
    setPreviousScope(contextScope)
    setContextSeat(undefined)
  }

  // Which seats were empty at the last change: a seat that was and is not now has just been
  // dealt, and its rank among those dealt together sets its place in the stagger. Kept as state
  // derived from the seats, so the ranks stand until the next change and a re-render mid-flight
  // leaves the motion alone.
  // A face-down token is already dealt, so turning it up flips it in place rather than dealing it.
  const emptyNow = new Map(seats.map((s) => [s.id, s.character === '' && !s.faceDown]))
  const [tracked, setTracked] = useState<Tracked>(() => ({
    empty: deal ? new Map(seats.map((s) => [s.id, true])) : emptyNow, ranks: new Map(), arrived: new Set() }))
  const changed = seats.length !== tracked.empty.size || seats.some((s) => tracked.empty.get(s.id) !== emptyNow.get(s.id))
  if (changed) {
    const ranks = new Map<string, number>()
    for (const s of seats) if (tracked.empty.get(s.id) === true && emptyNow.get(s.id) === false) ranks.set(s.id, ranks.size)
    setTracked({ empty: emptyNow, ranks, arrived: new Set(seats.filter((s) => !tracked.empty.has(s.id)).map((s) => s.id)) })
  }
  // A big table shares a fixed spread, so twenty seats land about as soon as twelve.
  const stagger = Math.min(motion.duration.dealStagger, motion.duration.dealSpread / Math.max(1, tracked.ranks.size - 1))
  // Which tokens lay face down at the last change: those turned up together flip one after
  // another round the ring, and one turned up alone flips at once.
  const downNow = seats.filter((s) => s.faceDown).map((s) => s.id)
  const [turns, setTurns] = useState<Turns>(() => ({ down: new Set(downNow), ranks: new Map() }))
  if (downNow.length !== turns.down.size || downNow.some((id) => !turns.down.has(id))) {
    const down = new Set(downNow)
    const ranks = new Map<string, number>()
    for (const s of seats) if (turns.down.has(s.id) && !down.has(s.id)) ranks.set(s.id, ranks.size)
    setTurns({ down, ranks })
  }

  const turnStagger = Math.min(motion.duration.flipStagger, motion.duration.flipSpread / Math.max(1, turns.ranks.size - 1))
  const centre = { x: band.width / 2, y: band.height / 2 }
  // While the seats are arranged a tap opens the seat's arrangement menu, until a seat is picked up.
  const contextIndex = !pick && !action && (onArrangeDone ? !mover : !onGap) ? seats.findIndex(seat => seat.id === contextSeat) : -1
  const contextPlayer = seats[contextIndex]
  // The seat whose character or reminder a drawer is choosing.
  const drawerSeat = dialogOpen && dialog?.kind === 'character' ? dialog.seatId : ringed
  const contextAt = positions[contextIndex]
  const openSeatAction = (section: 'character' | 'remove') => {
    if (!contextPlayer) return
    closeContext()
    setDialog({ seatId: contextPlayer.id, kind: section })
    setDialogOpen(true)
  }
  // What both seat menus share: where the menu stands, and the seat's name to rename.
  const menuFrameOf = (seat: SeatView, at: Point) => ({
    seatId: seat.id, name: seat.name, width: contextWidth, t, alignment: seat.alignment, dead: seat.dead, ghostVote: seat.ghostVote, anchor: at,
    place: (menu: Size, room: SeatMenuRoom) => placeSeatMenu({ at, size, centre, room, menu, controls: obstacles, others: positions.filter((_, i) => i !== contextIndex && i < seats.length) }),
    onClose: closeContext,
    onRename: (name: string) => e.append(edits.renameSeat(seat.id, name)),
  })
  const tapSeat = (seatId: SeatId, allowed: boolean) => {
    if (onArrangeDone && !mover) setContextSeat(contextSeat === seatId ? undefined : seatId)
    else if (arranging && mover) {
      // A seat picked up from its menu: a tap on it puts it down, one on another seat swaps the two
      // seats, or only their characters.
      if (mover.id !== seatId) {
        if (!trading) onMoveSeat?.(mover.id, seatId)
        else if (e.board) {
          swapped.current = { seats: [mover.id, seatId], was: mover.character }
          e.appendAll(edits.swapCharacters(e.board, mover.id, seatId))
        }
      }
      onChooseSeat?.(undefined)
    } else if (pick) { closeContext(); interaction.pickSeat(seatId) }
    else if (action) { closeContext(); if (allowed) action.onTap(seatId) }
    else if (onReveal && unrevealed.includes(seatId)) { closeContext(); onReveal(seatId) }
    else setContextSeat(contextSeat === seatId ? undefined : seatId)
  }
  // The swapped tokens fly across to each other's seat while the players stay where they sit: each
  // disc starts over the other seat, rises a little halfway and settles on its own. They pass over
  // the board's controls, and under reduced motion they are simply there.
  useLayoutEffect(() => {
    const pending = swapped.current
    if (!pending) return
    const [a, b] = pending.seats
    if (seats.find(seat => seat.id === a)?.character === pending.was) return
    swapped.current = undefined
    const at = (id: SeatId) => positions[seats.findIndex(seat => seat.id === id)]
    const pa = at(a)
    const pb = at(b)
    if (reduced || !pa || !pb) return
    for (const [id, from, to] of [[a, pb, pa], [b, pa, pb]] as const) {
      const seat = document.querySelector<HTMLElement>(`[data-seat-context-target="${id}"]`)
      const disc = seat?.querySelector<HTMLElement>('[data-seat-disc] [data-token-face]')
      const place = seat?.parentElement
      if (!disc || !place || typeof disc.animate !== 'function') continue
      const dx = from.x - to.x
      const dy = from.y - to.y
      // Bend to the same side of each direction of travel so the discs pass one
      // another. Short exchanges need less room, especially near the board's edge.
      const bend = Math.min(0.38, size * 0.56 / Math.hypot(dx, dy))
      const path = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8
        const rise = 4 * t * (1 - t)
        const x = dx * (1 - t) - dy * bend * rise
        const y = dy * (1 - t) + dx * bend * rise
        return { transform: `translate(${x}px, ${y}px) scale(${1 + 0.06 * rise})` }
      })
      place.animate([{ zIndex: 20 }, { zIndex: 20 }], motion.duration.swap)
      disc.animate(path, { duration: motion.duration.swap, easing: motion.css.exchange })
    }
  }, [seats, positions, reduced, size])
  // Each seat is handed the same functions on every render, reading the ring's latest state
  // when called, so a seat whose own values are unchanged is left alone.
  const nominate = interaction.nominate
  const latest = useRef({ tapSeat, onAddReminder, onRemoveReminder, onEditNote, nominate })
  useLayoutEffect(() => { latest.current = { tapSeat, onAddReminder, onRemoveReminder, onEditNote, nominate } })
  // The nominee is picked on the ring. The nomination is recorded through the day's latest
  // handler, since an undo during the pick changes the log it numbers the vote from.
  const startNomination = (by: SeatId) => {
    closeContext()
    interaction.requestSeats({
      allowed: seats.map(seat => seat.id),
      chosen: by,
      label: (seat, name) => seat === by ? t('board.nominateSelf') : t('board.nominatePlayer', { name }),
      onDone: of => latest.current.nominate?.(by, of),
    })
  }
  const handlers = useMemo<SeatHandlers>(() => ({
    tap: (seatId, allowed) => latest.current.tapSeat(seatId, allowed),
    openMenu: seatId => setContextSeat(seatId),
    addReminder: seatId => latest.current.onAddReminder?.(seatId),
    removeReminder: placedBy => latest.current.onRemoveReminder?.(placedBy),
    editNote: placedBy => latest.current.onEditNote?.(placedBy),
    expand: (seatId, open) => setExpandedSeat(open ? seatId : undefined),
    landing: seatId => {
      const at = landing.current
      if (at?.seat !== seatId) return undefined
      landing.current = undefined
      return at
    },
  }), [landing])
  const contextWidth = Math.min(168, band.width - 16)
  const vote = interaction.countStart
  const tapGap = (position: number) => {
    const spot = gapSpot(position, mover?.id)
    if (!mover) { if (spot) onGap?.(position, spot); return }
    onMoveSeat?.(mover.id, position, spot)
    onChooseSeat?.(undefined)
  }
  const nomineeIndex = vote ? seats.findIndex(seat => seat.id === vote.nominee) : -1
  const nextSeat = positions[(nomineeIndex + 1) % seats.length]
  const countStart = nomineeIndex < 0 ? undefined : free
    ? seats.length > 1 && positions[nomineeIndex] && nextSeat ? countStartBetween(positions[nomineeIndex], nextSeat) : undefined
    : countStartOnRing(band, geometry.rx, geometry.ry, seats.length, nomineeIndex)
  const ghostSeat = Math.round(size * seatLiftScale)

  const reminderAngles = useMemo(() => positions.map((at) =>
    free ? at.angle : stackAngle(at, { x: band.width / 2, y: band.height / 2 }, geometry.rx, geometry.ry, { size, chip: chipSize })),
  [free, positions, band.width, band.height, geometry.rx, geometry.ry, size, chipSize])

  return (
    <div ref={root} {...dragHandlers} style={{ width: viewport.width, height: viewport.height, overflow: band.height > viewport.height || band.width > viewport.width ? 'auto' : 'visible',
      ...(lifted && !lifted.touch ? { cursor: 'grabbing' } : {}) }}>
      <View ref={bandView} style={[styles.band, { width: band.width, height: band.height }]}>
        {vote && countStart ? <CountStart geometry={geometry} at={countStart} label={vote.label} /> : null}
        {seats.map((seat, i) => {
          const at = positions[i]
          if (!at) return null
          // A laid-out seat's reminders face the middle of the room, which its angle points away from.
          const reminderAngle = reminderAngles[i] ?? at.angle
          const inPick = pick !== undefined || action !== undefined
          const allowed = pick ? pick.allowed.includes(seat.id) : action?.allowed.includes(seat.id) ?? false
          const place = ((action ? action.marked : hands)?.indexOf(seat.id) ?? -1) + 1
          const chosen = place > 0 || pick?.chosen === seat.id
          // While a seat is picked up every other seat is a place it can go.
          const swapTarget = !!mover && mover.id !== seat.id
          // The ring of a seat to tap next: this token is still to be shown to the spectators.
          const toReveal = !!onReveal && !inPick && !arranging && unrevealed.includes(seat.id)
          const editable = !readOnly && !inPick && !arranging
          return <RingSeat key={seat.id} seat={seat} size={size} x={at.x} y={at.y} cx={centre.x} cy={centre.y}
            angle={reminderAngle} raised={expandedSeat === seat.id} rank={tracked.ranks.get(seat.id)}
            stagger={tracked.ranks.has(seat.id) ? stagger : 0} arrived={tracked.arrived.has(seat.id)} seatCount={seats.length} index={i} turnDelay={(turns.ranks.get(seat.id) ?? 0) * turnStagger}
            placed={seat.place ? `${seat.place.x},${seat.place.y}` : ''}
            selected={inPick ? chosen : arranging ? (liftedSeat === undefined && mover?.id === seat.id) || contextPlayer?.id === seat.id : contextPlayer?.id === seat.id || drawerSeat === seat.id || place > 0 || undefined}
            pickable={inPick ? allowed : swapTarget || toReveal || undefined} allowed={allowed}
            quietPick={!!vote && !pick} readOnly={readOnly} editChips={editable}
            canRemove={!!onRemoveReminder && editable} canAdd={!!onAddReminder && editable}
            canDrag={canDrag} lifted={lifted?.grab.seat === seat.id ? lifted.grab.chip : undefined}
            seatLifted={liftedSeat === seat.id} parted={partingOf(i)}
            dropTarget={lifted?.target === seat.id || lit.includes(seat.id)} swapping={liftedSeat !== undefined && lifted?.target === seat.id}
            swapLabel={swapTarget ? t(trading ? 'board.swapCharactersWith' : 'board.swapWith', { name: mover.name }) : undefined}
            pickLabel={pick?.label && allowed ? pick.label(seat.id, seat.name) : toReveal ? t('board.revealSeat', { name: seat.name }) : undefined}
            marked={place > 0 ? place : undefined} markedLabel={place > 0 ? action ? action.markedLabel(place) : t('day.voteNumber', { n: place }) : undefined}
            askedLabel={action?.current === seat.id ? action.currentLabel : undefined}
            t={t} handlers={handlers} />
        })}
        {liftedChip ? <div ref={ghost} aria-hidden style={{ position: 'absolute', left: 0, top: 0, zIndex: 20, pointerEvents: 'none', willChange: 'transform' }}>
          <Appear from={1 / liftScale} style={{ position: 'absolute', left: -ghostSlot.width / 2, top: -ghostSlot.height / 2, filter: `drop-shadow(${shadows.lifted})` }}>
            <ReminderChip size={ghostSize} label={liftedChip.label} {...(liftedChip.character !== undefined ? { character: liftedChip.character } : {})}
              {...(liftedChip.alignment ? { alignment: liftedChip.alignment } : {})} />
          </Appear>
        </div> : null}
        {liftedSeat !== undefined && mover ? <div ref={ghost} aria-hidden style={{ position: 'absolute', left: 0, top: 0, zIndex: 20, pointerEvents: 'none', willChange: 'transform' }}>
          {/* The disc alone: its name would print over the name of the seat it is over. */}
          <Appear from={1 / seatLiftScale} style={{ position: 'absolute', left: -ghostSeat / 2, top: -ghostSeat / 2, filter: `drop-shadow(${shadows.lifted})` }}>
            <Token size={ghostSeat} printName dead={mover.dead}
              {...(mover.character === '' ? {} : { character: mover.character, name: mover.characterName, alignment: mover.alignment })} />
          </Appear>
        </div> : null}
        {/* With a seat picked up the gaps are the places it can go; otherwise, below a full ring, they add a seat. */}
        {gapPoints.map(({ at, position, size: marker }) => {
          if (mover) {
            if (trading || !opensGap(mover.id, position)) return null
            const aimed = aimedGap?.position === position
            // The aimed slot gives way to the dragged disc over it; the seats stepping apart mark the place.
            return <View key={`gap-${position}`} id={`seat-insertion-${position}`} style={[styles.place, { left: at.x - marker / 2, top: at.y - marker / 2, opacity: aimed ? 0 : 1 }]}>
              <Appear>
                <Token size={marker} emptyStyle={styles.slot} onPress={() => tapGap(position)}
                  accessibilityLabel={t('board.moveSeatTo', { name: mover.name, n: (moverIndex < position ? position - 1 : position) + 1 })} />
              </Appear>
            </View>
          }
          if (!onGap) return null
          return <View key={`gap-${position}`} id={`seat-insertion-${position}`} style={[styles.place, { left: at.x - marker / 2, top: at.y - marker / 2 }]}>
            <Token size={marker} add onPress={() => tapGap(position)} accessibilityLabel={t('board.addSeatAt', { n: position + 1 })} />
          </View>
        })}
        {onArrangeDone && !readOnly && !turnDocked && onMoveSeat && liftedSeat === undefined && mover ? <ArrangeControls
          hint={t(trading ? 'board.arrangeTrading' : 'board.arrangeChosen', { name: mover.name })}
          {...(onTurnSize ? { onSize: onTurnSize } : {})}
          style={[styles.centerPanel, styles.turnPanel, { left: (turnAt ?? centre).x, top: (turnAt ?? centre).y }]} /> : null}
        {interaction.centerPanel && !readOnly && panelAt ? <View pointerEvents="box-none" style={[styles.centerPanel, {
          left: panelAt.x, top: panelAt.y, width: centrePanelWidth(band.width, size),
        }]}>{interaction.centerPanel}</View> : null}
        {contextPlayer && contextAt && !readOnly && onArrangeDone ? <SeatContextMenu key={contextPlayer.id} {...menuFrameOf(contextPlayer, contextAt)}
          {...(arranging ? {
            onSwapCharacters: () => { closeContext(); onTrade?.(contextPlayer.id) },
            onMove: () => { closeContext(); onChooseSeat?.(contextPlayer.id) },
          } : {})}
          {...(seatsFixed ? {} : { onRemove: () => openSeatAction('remove') })} /> : null}
        {contextPlayer && contextAt && !readOnly && !onArrangeDone ? <SeatContextMenu key={contextPlayer.id} {...menuFrameOf(contextPlayer, contextAt)}
          onCharacter={() => openSeatAction('character')}
          {...(showCards && e.board && believed(e.board, contextPlayer.id) !== undefined
            ? { onShowCard: kind => { closeContext(); openSeat(kind, contextPlayer.id) } } : {})}
          {...(onAddReminder ? { onReminder: () => { closeContext(); onAddReminder(contextPlayer.id) } } : {})}
          {...(seatsFixed ? {} : {
            onLife: () => e.append(contextPlayer.dead ? edits.revive(contextPlayer.id) : edits.kill(contextPlayer.id)),
            onGhostVote: () => { if (contextPlayer.dead) e.append(edits.setGhostVote(contextPlayer.id, !contextPlayer.ghostVote)) },
          })}
          onAlignment={() => e.append(edits.setAlignment(contextPlayer.id, contextPlayer.alignment === 'good' ? 'evil' : 'good'))}
          {...(interaction.nominate ? { onNominate: () => startNomination(contextPlayer.id) } : {})}
          {...(interaction.exile && character(asCharacterId(contextPlayer.character)).team === 'traveller'
            ? { onCallExile: () => { interaction.exile?.(contextPlayer.id); closeContext() } } : {})}
          {...(!seatsFixed && e.board?.clock.phase === 'day' && character(asCharacterId(contextPlayer.character)).team !== 'traveller' ? {
            blocked: contextPlayer.onBlock === true,
            onBlock: () => { e.append(edits.markForExecution(contextPlayer.onBlock ? null : contextPlayer.id)); closeContext() },
          } : {})} /> : null}
      </View>
    {dialog && !readOnly ? <SeatActionDialog action={dialog} visible={dialogOpen} onClose={() => setDialogOpen(false)} /> : null}
    </div>
  )
})

const styles = StyleSheet.create({
  // Chips and names hang outside every seat's box, so nothing here clips.
  band: { overflow: 'visible' },
  place: { position: 'absolute' },
  centerPanel: { position: 'absolute', zIndex: 15, transform: [{ translateX: '-50%' }, { translateY: '-50%' }] },
  turnPanel: { alignItems: 'center' },
  // A gap a picked-up seat can go into: the dashed brass of a place on offer, and nothing in it.
  slot: { borderColor: palette.accent, borderStyle: 'dashed' },
})
