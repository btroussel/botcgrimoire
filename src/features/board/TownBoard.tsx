// The town as the table may see it, drawn from a `TownView` (town.ts) and nothing else: the
// velvet, the ring in the Storyteller's layout, the count while one is open, the result and the
// plaque. The spectator window draws it from its own device's store, and a screen following a
// shared town from what the relay sent (docs/model.md), so the two look the same and neither can
// draw a fact the view left out.
import { useKeepAwake } from 'expo-keep-awake'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Translate } from '../../content'
import type { SeatId } from '../../engine'
import { BoardInteractionProvider } from '../../ui/BoardInteraction'
import { PageEnter } from '../../ui/Screen'
import { palette, radius, seatMetrics, space, tabular, type, voteDock } from '../../ui/theme'
import { Velvet } from '../../ui/Velvet'
import { useLayoutViewport } from '../../ui/Viewport'
import { boardGeometry, centrePanelWidth } from './boardGeometry'
import { Clock } from './Clock'
import { centreSpot, isFree, layoutPositions } from './freeLayout'
import { centreBoxes } from './ringLayout'
import { SeatRing } from './SeatRing'
import type { PublicVote } from './spectator'
import type { TownView } from './town'
import { VictoryAnnouncement } from './VictoryAnnouncement'

// The Storyteller's corners hold controls; this view has none but the plaque.
const noControl = { width: 0, height: 0 }
const noSeats: readonly SeatId[] = []
const noOrnaments = [] as const
// As on the Storyteller's board.
const resultWidth = 560
const voteHeight = 150

export interface TownBoardProps {
  readonly view: TownView
  readonly t: Translate
  // How long the game has run: from a start that keeps ticking, or a reading that stays.
  readonly clock: { readonly startedAt: number } | { readonly elapsedMs: number }
  readonly timer?: ReactNode // the day's discussion timer, under the plaque
  readonly lit?: readonly SeatId[] // a player's own seat wears the ring
  readonly onTapSeat?: (seat: SeatId) => void // a player's screen: a tap opens their notes on that seat
  readonly foot?: number // room kept at the foot, for a player's tabs
}

export const TownBoard = (props: TownBoardProps) => (
  <BoardInteractionProvider>
    <Town {...props} />
  </BoardInteractionProvider>
)

const Town = ({ view, t, clock, timer, lit = noSeats, onTapSeat, foot = 0 }: TownBoardProps) => {
  const insets = useSafeAreaInsets()
  const window = useLayoutViewport()
  const [clockHeight, setClockHeight] = useState(68)
  // A screen the table watches should not go dark mid-day.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true })

  const { seats, vote, winner, status } = view
  const width = window.width - insets.left - insets.right
  const height = Math.max(0, window.height - insets.top - insets.bottom - foot)
  const landscape = window.width > window.height
  const geometry = useMemo(() => boardGeometry({ width, height, landscape, live: false, reserved: 0, toolbar: noControl,
    bluffs: noControl, clockHeight, seats: seats.length, strip: 0 }), [width, height, landscape, clockHeight, seats.length])
  const places = useMemo(() => seats.map(seat => seat.place), [seats])
  const free = isFree(places)
  const ring = useMemo(() => free ? { ...geometry.ring, positions: layoutPositions(geometry.ring, places, seatMetrics) } : geometry.ring,
    [free, geometry.ring, places])

  const left = (geometry.columnWidth - geometry.band.width) / 2
  const top = geometry.topBandHeight
  const name = (seat: SeatId | 'storyteller') => seat === 'storyteller' ? t('board.storyteller') : seats.find(s => s.id === seat)?.name ?? ''
  // The count goes in the middle of the ring, or where a laid-out room leaves space, or at the foot.
  const voteWidth = centrePanelWidth(ring.band.width, ring.size)
  const voteAt = vote ? free ? centreSpot(centreBoxes(ring, seatMetrics, voteWidth), voteWidth, voteHeight)
    : { x: ring.band.width / 2, y: ring.band.height / 2 } : undefined
  const alive = seats.filter(seat => !seat.dead).length
  const statusLabel = status === 'over' ? t('board.over') : status === 'setup' ? t('board.setup')
    : t(status === 'day' ? 'board.day' : 'board.night', { n: view.night })

  return (
    <PageEnter>
      <View style={[styles.root, { backgroundColor: palette.felt }]} accessibilityLabel={view.name}>
        <Velvet colour={view.colour} ornaments={noOrnaments} />
        <View style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom + foot }]}>
          <View style={{ width: geometry.columnWidth, height }}>
            <View style={{ height: top }} />
            <View style={styles.ring}>
              <SeatRing seats={seats} band={geometry.band} geometry={ring} free={free} obstacles={geometry.obstacles} t={t} readOnly lit={lit}
                {...(onTapSeat ? { onLook: onTapSeat } : {})}
                {...(vote ? { hands: vote.hands } : {})} />
            </View>
            {winner ? <VictoryAnnouncement winner={winner} label={t(winner === 'good' ? 'board.goodWins' : 'board.evilWins')}
              boxes={centreBoxes(ring, seatMetrics, resultWidth)} band={ring.band} left={left} top={top} /> : null}
            {vote ? <VoteCount vote={vote} name={name} width={voteWidth} t={t}
              style={voteAt ? { left: left + voteAt.x - voteWidth / 2, top: top + voteAt.y - voteHeight / 2 }
                : { left: (geometry.columnWidth - voteWidth) / 2, bottom: space.md }} /> : null}
          </View>
        </View>
        <View onLayout={event => setClockHeight(event.nativeEvent.layout.height)}
          style={[styles.clock, { right: insets.right + space.md, bottom: insets.bottom + foot + space.md }]}>
          <Clock width={geometry.clockWidth} phase={statusLabel}
            phaseIcon={status === 'day' ? 'sun' : status === 'night' ? 'order' : 'setup'}
            aliveLabel={t('board.aliveCount', { alive, total: seats.length })}
            {...clock}
            timer={status === 'day' && !winner ? timer : null} />
        </View>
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
  clock: { position: 'absolute', zIndex: 2 },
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
    <View style={[styles.root, messageStyles.message, { backgroundColor: palette.felt }]}>{children}</View>
  </PageEnter>
)

const messageStyles = StyleSheet.create({
  message: { alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.md },
})

export const townMessageText = [type.text.body, { color: palette.muted, textAlign: 'center' as const }]
