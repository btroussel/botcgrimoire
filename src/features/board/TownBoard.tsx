// The town as the table may see it, drawn from a `TownView` (town.ts) and nothing else: the
// velvet, the ring in the Storyteller's layout, the count while one is open, the result, the
// bluffs face down and the plaque. The spectator window draws it from its own device's store, and a screen following a
// shared town from what the relay sent (docs/app.md, The spectator view), so the two look the same
// and neither can draw a fact the view left out. Each screen adds the Storyteller's reference
// sheet, the whole script with nothing marked in play, and its own controls in the top right
// corner. A player's screen draws its own grimoire of the town on the ring instead, kept on that
// device from the same view.
import { useKeepAwake } from 'expo-keep-awake'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { CharacterId, Script, Translate } from '../../content'
import { gameText } from '../../content'
import type { EventId, SeatId } from '../../engine'
import { useStore } from '../../store'
import { BoardInteractionProvider, useBoardInteraction } from '../../ui/BoardInteraction'
import { PageEnter } from '../../ui/Screen'
import { palette, radius, seatMetrics, space, tabular, type, voteDock } from '../../ui/theme'
import { BoardBackground } from '../../ui/BoardBackground'
import { PageVelvet } from '../../ui/Velvet'
import { useLayoutViewport } from '../../ui/Viewport'
import type { SeatView } from './board'
import { BluffTray } from './BoardBluffs'
import { PlayerCard } from './BoardCard'
import { boardGeometry, centrePanelWidth, toolbarHeight } from './boardGeometry'
import { referenceTabWidth } from './boardLayout'
import { Clock } from './Clock'
import { centreSpot, isFree, layoutPositions } from './freeLayout'
import { ReferenceDrawer } from './ReferenceRail'
import type { ReferenceTab } from './ReferenceRail'
import { centreBoxes } from './ringLayout'
import { SeatRing } from './SeatRing'
import type { PublicVote } from './spectator'
import type { TownView } from './town'
import { VictoryAnnouncement } from './VictoryAnnouncement'
import { Tour } from '../../ui/Tour'
import { drawerTour, townTour } from '../../ui/tourSteps'
import { useTour } from '../../ui/useTour'

// The Storyteller's corners hold controls; the spectator window has none but the plaque.
const noControl = { width: 0, height: 0 }
const noSeats: readonly SeatId[] = []
// As on the Storyteller's board.
const resultWidth = 560
const voteHeight = 150

// A player's own grimoire of the town on the ring, edited as the Storyteller edits theirs: its
// seats as the board draws them, and the board's handlers for reminders and notes. The seats are
// the Storyteller's, so none is added, moved or removed here.
export interface TownGrimoireRing {
  readonly seats: readonly SeatView[]
  readonly ringed?: SeatId | undefined // the seat a picker is changing, which keeps the brass ring meanwhile
  readonly onAddReminder: (seat: SeatId) => void
  readonly onRemoveReminder: (placedBy: EventId) => void
  readonly onMoveReminder: (placedBy: EventId, to: SeatId) => void
  readonly onEditNote: (placedBy: EventId) => void
}

export interface TownBoardProps {
  readonly view: TownView
  readonly t: Translate
  // How long the game has run: from a start that keeps ticking, or a reading that stays.
  readonly clock: { readonly startedAt: number } | { readonly elapsedMs: number }
  readonly timer?: ReactNode // the day's discussion timer, under the plaque
  readonly lit?: readonly SeatId[] // a player's own seat wears the ring
  readonly grimoire?: TownGrimoireRing | undefined // a player's screen: their own grimoire of the town
  readonly toolbar?: ReactNode // a player's screen: its controls, in the Storyteller's top right corner
  // A player's screen: the script for the Storyteller's reference sheet, and the seats whose
  // characters it may name beside their rows, the ones turned up to this screen.
  readonly reference?: { readonly script: Script; readonly seats: readonly SeatView[] } | undefined
  // A player's screen with a seat and nothing of its own open: the tour of the player's grimoire
  // may show once the board here is quiet too.
  readonly tourReady?: boolean
}

export const TownBoard = (props: TownBoardProps) => (
  <BoardInteractionProvider>
    <Town {...props} />
  </BoardInteractionProvider>
)

const Town = ({ view, t, clock, timer, lit = noSeats, grimoire, toolbar, reference, tourReady = false }: TownBoardProps) => {
  const insets = useSafeAreaInsets()
  const window = useLayoutViewport()
  const { card } = useBoardInteraction()
  const [clockHeight, setClockHeight] = useState(68)
  const [toolbarSize, setToolbarSize] = useState({ width: 100, height: 52 })
  const [bluffsSize, setBluffsSize] = useState({ width: 190, height: 76 })
  // The bluffs' names in this screen's language, as its seats have them.
  const store = useStore()
  const locale = store.settings.locale
  const text = useMemo(() => gameText(locale), [locale])
  const roleName = useCallback((id: CharacterId) => text.role(id).name, [text])
  // A screen the table watches should not go dark mid-day.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true })

  // The reference opens on the sheet it last showed, as the Storyteller's does.
  const [tab, setTab] = useState<ReferenceTab | null>(null)
  const lastTab = useRef<ReferenceTab>('characters')
  useEffect(() => { if (tab) lastTab.current = tab }, [tab])
  const openReference = useCallback(() => setTab(lastTab.current), [])
  const closeReference = useCallback(() => setTab(null), [])
  const [reservedWidth, setReservedWidth] = useState(referenceTabWidth)
  const tableView = useRef<ViewInstance>(null)
  const tour = useTour({ store, ...(tab === null ? { quiet: tourReady && !!grimoire && !card && !view.vote, tour: townTour }
    : { quiet: tourReady && !!grimoire && !card, tour: drawerTour }) })

  const { seats, vote, winner, status, bluffs } = view
  const hasBluffs = bluffs !== undefined
  const width = window.width - insets.left - insets.right
  const height = Math.max(0, window.height - insets.top - insets.bottom)
  const landscape = window.width > window.height
  const reserved = reference ? reservedWidth : 0
  const controls = toolbar ? toolbarSize : noControl
  const geometry = useMemo(() => boardGeometry({ width, height, landscape, live: false, reserved, toolbar: controls,
    bluffs: hasBluffs ? bluffsSize : noControl, clockHeight, seats: seats.length, strip: 0 }),
  [width, height, landscape, reserved, controls, hasBluffs, bluffsSize, clockHeight, seats.length])
  const placesKey = seats.map(seat => (seat.place ? `${seat.place.x},${seat.place.y}` : '')).join(';')
  const places = useMemo(() => seats.map(seat => seat.place),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placesKey])
  const free = isFree(places)
  const ring = useMemo(() => free ? { ...geometry.ring, positions: layoutPositions(geometry.ring, places, seatMetrics) } : geometry.ring,
    [free, geometry.ring, places])

  const left = (geometry.columnWidth - geometry.band.width) / 2
  const top = geometry.topBandHeight
  const name = (seat: SeatId | 'storyteller') => seat === 'storyteller' ? t('board.storyteller') : seats.find(s => s.id === seat)?.name ?? ''
  // The count goes in the middle of the ring, or where a laid-out room leaves space, or at the foot.
  const voteWidth = centrePanelWidth(ring.band.width, ring.size)
  const voteAt = useMemo(() => vote ? free ? centreSpot(centreBoxes(ring, seatMetrics, voteWidth), voteWidth, voteHeight)
    : { x: ring.band.width / 2, y: ring.band.height / 2 } : undefined, [vote, free, ring, voteWidth])
  const resultBoxes = useMemo(() => winner ? centreBoxes(ring, seatMetrics, resultWidth) : undefined, [winner, ring])
  const alive = seats.filter(seat => !seat.dead).length
  const seatsRight = free ? Math.max(-Infinity, ...ring.positions.map(at => at.x + ring.size / 2)) : geometry.seatsRight
  const sheet = useMemo(() => (reference ? { ...reference, moment: `${view.night}:${status}` } : undefined), [reference, view.night, status])
  const statusLabel = status === 'over' ? t('board.over') : status === 'setup' ? t('board.setup')
    : t(status === 'day' ? 'board.day' : 'board.night', { n: view.night })

  return (
    <PageEnter>
      <View style={[styles.root, { backgroundColor: palette.felt }]} accessibilityLabel={view.name}>
        <BoardBackground colour={view.colour}
          paused={!!vote || !!card || tab !== null || status === 'over' || tour.steps.length > 0}
          centreX={insets.left + geometry.columnWidth / 2} />
        <View ref={tableView} style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
          <View style={{ width: geometry.columnWidth, height }}>
            <View style={{ height: top }} />
            <View style={styles.ring}>
              <SeatRing seats={grimoire ? grimoire.seats : seats} band={geometry.band} geometry={ring} free={free} obstacles={geometry.obstacles} t={t} lit={lit}
                {...(grimoire ? { seatsFixed: true, onAddReminder: grimoire.onAddReminder, onRemoveReminder: grimoire.onRemoveReminder,
                  onMoveReminder: grimoire.onMoveReminder, onEditNote: grimoire.onEditNote, ...(grimoire.ringed ? { ringed: grimoire.ringed } : {}) }
                  : { readOnly: true })}
                {...(vote ? { hands: vote.hands } : {})} />
            </View>
            {winner && resultBoxes ? <VictoryAnnouncement winner={winner} label={t(winner === 'good' ? 'board.goodWins' : 'board.evilWins')}
              boxes={resultBoxes} band={ring.band} left={left} top={top} /> : null}
            {vote ? <VoteCount vote={vote} name={name} width={voteWidth} t={t}
              style={voteAt ? { left: left + voteAt.x - voteWidth / 2, top: top + voteAt.y - voteHeight / 2 }
                : { left: (geometry.columnWidth - voteWidth) / 2, bottom: space.md }} /> : null}
          </View>
        </View>
        {bluffs ? <View onLayout={event => {
          const { width: across, height: down } = event.nativeEvent.layout
          setBluffsSize(before => (before.width === across && before.height === down ? before : { width: across, height: down }))
        }} style={[styles.bluffs, { left: insets.left + space.md, bottom: insets.bottom + space.md }]}>
          <BluffTray bluffs={bluffs} boardWidth={geometry.columnWidth} clockWidth={geometry.clockWidth} titled t={t} name={roleName} />
        </View> : null}
        {toolbar ? <View onLayout={event => {
          const { width: across, height: down } = event.nativeEvent.layout
          setToolbarSize(before => (before.width === across && before.height === down ? before : { width: across, height: down }))
        }} style={[styles.toolbar, { top: insets.top + space.md, right: insets.right + space.md }]}>{toolbar}</View> : null}
        {sheet ? <ReferenceDrawer shown tab={tab} viewport={width} upright={!landscape} seatsRight={seatsRight} board={tableView} seatTapsAct
          top={insets.top + toolbarHeight} right={insets.right} bottom={insets.bottom + space.sm}
          height={window.height - insets.top - insets.bottom - toolbarHeight - space.sm} bottomClearance={clockHeight + space.md}
          onTabChange={setTab} onOpen={openReference} onClose={closeReference} onReserve={setReservedWidth} town={sheet} /> : null}
        <View onLayout={event => setClockHeight(event.nativeEvent.layout.height)}
          style={[styles.clock, { right: insets.right + space.md, bottom: insets.bottom + space.md }]}>
          <Clock width={geometry.clockWidth} phase={statusLabel}
            phaseIcon={status === 'day' ? 'sun' : status === 'night' ? 'order' : 'setup'}
            aliveLabel={t('board.aliveCount', { alive, total: seats.length })}
            {...clock}
            timer={status === 'day' && !winner ? timer : null} />
        </View>
        {/* Only a player's screen has the eye that brings one up. */}
        {card ? <PlayerCard spec={card} colour={view.colour} /> : null}
        {grimoire ? <Tour steps={tour.steps} t={t} firstGameAt={tour.firstGameAt} onSeen={tour.onSeen} /> : null}
      </View>
    </PageEnter>
  )
}

// The nomination and its count, as the Storyteller's screen has it: a total recorded, never one
// worked out here, and the number the vote needs.
const VoteCount = ({ vote, name, width, t, style }: {
  readonly vote: PublicVote
  readonly name: (seat: SeatId | 'storyteller') => string
  readonly width: number
  readonly t: Translate
  readonly style: { readonly left: number; readonly top?: number; readonly bottom?: number }
}) => (
  <View role="status" aria-live="polite" style={[styles.vote, { width, minHeight: voteHeight }, style]}>
    <Text style={[type.text.strong, styles.voteTitle]} numberOfLines={2}>
      {vote.exile ? t('day.exileOf', { of: name(vote.of) }) : t('day.nominationArrow', { by: name(vote.by), of: name(vote.of) })}
    </Text>
    <View style={styles.countRow}>
      <Text style={[type.display.title, tabular, styles.count]}>{vote.count}</Text>
      <Text style={[type.text.body, styles.countLabel]}>{t('day.votesLabel', { count: vote.count })}</Text>
    </View>
    <Text style={[type.text.small, styles.needed]}>
      {t(vote.exile ? 'day.votesToExile' : 'day.votesToExecute', { count: vote.needed })}
    </Text>
  </View>
)

const styles = StyleSheet.create({
  root: { flex: 1 },
  ring: { alignItems: 'center' },
  // The plaque and the controls stay above an open reference, as on the Storyteller's board.
  clock: { position: 'absolute', zIndex: 6 },
  toolbar: { position: 'absolute', zIndex: 6 },
  bluffs: { position: 'absolute', zIndex: 1 },
  vote: { position: 'absolute', zIndex: 2, alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.md,
    backgroundColor: voteDock.surface, borderColor: voteDock.edge, borderWidth: 1, borderRadius: radius.control },
  voteTitle: { color: palette.text, textAlign: 'center' },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  count: { color: palette.accent, fontSize: 44, lineHeight: 48 },
  countLabel: { color: palette.text },
  needed: { color: palette.muted, textAlign: 'center' },
})

// A message on the velvet, where the board will be. It is a page of its own, so it marks the
// page live as the board would.
export const TownMessage = ({ children }: { readonly children: ReactNode }) => (
  <PageEnter>
    {/* On the fabric every page stands on, so a screen that waits or is told its code is wrong
        has not left the app. */}
    <View style={[styles.root, messageStyles.message, { backgroundColor: palette.felt }]}>
      <PageVelvet />
      {children}
    </View>
  </PageEnter>
)

const messageStyles = StyleSheet.create({
  message: { alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.md },
})

export const townMessageText = [type.text.body, { color: palette.muted, textAlign: 'center' as const }]
