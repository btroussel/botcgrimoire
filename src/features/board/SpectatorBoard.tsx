// The spectator view: the board as everyone at the table may see it, in a second window the
// Storyteller puts on a screen the players can watch. It follows the game through the store, as
// any other window of the app does, and records nothing: no edit, no play time, no undo. What
// each seat shows comes from `spectator.ts`, so a hidden fact never reaches this screen.
import { useKeepAwake } from 'expo-keep-awake'
import { useIsFocused } from 'expo-router'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { scriptName } from '../../content'
import type { SeatId } from '../../engine'
import type { GameId } from '../../store'
import { useStore } from '../../store'
import { phaseLabel } from '../../store/gameSummary'
import { readOpenBallot, watchOpenBallot } from '../../store/openBallot'
import { BoardInteractionProvider } from '../../ui/BoardInteraction'
import { PageEnter } from '../../ui/Screen'
import { palette, radius, seatMetrics, space, tabular, type, voteDock } from '../../ui/theme'
import { Velvet } from '../../ui/Velvet'
import { useLayoutViewport } from '../../ui/Viewport'
import { boardView } from './board'
import { boardGeometry, centrePanelWidth } from './boardGeometry'
import { Clock } from './Clock'
import { centreSpot, isFree, layoutPositions } from './freeLayout'
import type { PublicVote } from './spectator'
import { openVote, spectatorSeats } from './spectator'
import { centreBoxes } from './ringLayout'
import { SeatRing } from './SeatRing'
import { VictoryAnnouncement } from './VictoryAnnouncement'

// The Storyteller's corners hold controls; this view has none but the plaque.
const noControl = { width: 0, height: 0 }
const noOrnaments = [] as const
// As on the Storyteller's board.
const resultWidth = 560
const voteHeight = 150

// The route hands over the day's discussion timer, as it does to the Storyteller's board: it reads
// the saved timer, so the table watches the same countdown.
export const SpectatorBoard = ({ id, timer }: { readonly id: string; readonly timer?: ReactNode }) => (
  <BoardInteractionProvider>
    <Spectator id={id as GameId} timer={timer} />
  </BoardInteractionProvider>
)

const noBallot = () => undefined

const Spectator = ({ id, timer }: { readonly id: GameId; readonly timer: ReactNode }) => {
  const store = useStore()
  const focused = useIsFocused()
  const insets = useSafeAreaInsets()
  const window = useLayoutViewport()
  const [missing, setMissing] = useState(false)
  const [clockHeight, setClockHeight] = useState(68)
  const session = store.session
  const open = session?.game.id === id
  // Opening the game only reads it, and never marks it as being played, so this window adds no
  // play time and its store never writes.
  useEffect(() => {
    if (open || !focused) return
    void store.open(id).then(found => setMissing(!found))
    // The store's identity changes on every commit; only the id, the open flag and focus matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, open, focused])
  // A screen the table watches should not go dark mid-day.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true })

  const t = store.t
  const board = open ? store.board : undefined
  const log = open ? session?.game.log : undefined
  const revealed = open && session?.game.revealed === true
  // The count shows while the Storyteller has it open, which their window says as it changes.
  const watchBallot = useCallback((changed: () => void) => watchOpenBallot(id, changed), [id])
  const ballot = useSyncExternalStore(watchBallot, () => readOpenBallot(id), noBallot)
  const locale = store.settings.locale
  const view = useMemo(() => (board && log ? boardView(board, log, locale) : undefined), [board, log, locale])
  const seats = useMemo(() => (board && view && log ? spectatorSeats(board, log, view.seats, revealed) : []), [board, view, log, revealed])
  const vote = useMemo(() => (board ? openVote(board, ballot) : undefined), [board, ballot])

  const width = window.width - insets.left - insets.right
  const height = Math.max(0, window.height - insets.top - insets.bottom)
  const landscape = window.width > window.height
  const geometry = useMemo(() => boardGeometry({ width, height, landscape, live: false, reserved: 0, toolbar: noControl,
    bluffs: noControl, clockHeight, seats: seats.length, strip: 0 }), [width, height, landscape, clockHeight, seats.length])
  const places = useMemo(() => seats.map(seat => seat.place), [seats])
  const free = isFree(places)
  const ring = useMemo(() => free ? { ...geometry.ring, positions: layoutPositions(geometry.ring, places, seatMetrics) } : geometry.ring,
    [free, geometry.ring, places])

  if (missing) {
    return <View style={[styles.root, styles.message, { backgroundColor: palette.felt }]}>
      <Text style={[type.text.body, { color: palette.muted }]}>{t('board.missing')}</Text>
    </View>
  }
  if (!board || !view) {
    return <View style={[styles.root, styles.message, { backgroundColor: palette.felt }]}>
      <Text style={[type.text.body, { color: palette.muted }]}>{t('common.loading')}</Text>
    </View>
  }

  const over = board.clock.phase === 'over'
  const winner = over ? board.result?.winner : undefined
  const left = (geometry.columnWidth - geometry.band.width) / 2
  const top = geometry.topBandHeight
  const name = (seat: SeatId | 'storyteller') => seat === 'storyteller' ? t('board.storyteller') : board.seats.find(s => s.id === seat)?.name ?? ''
  // The count goes in the middle of the ring, or where a laid-out room leaves space, or at the foot.
  const voteWidth = centrePanelWidth(ring.band.width, ring.size)
  const voteAt = vote ? free ? centreSpot(centreBoxes(ring, seatMetrics, voteWidth), voteWidth, voteHeight)
    : { x: ring.band.width / 2, y: ring.band.height / 2 } : undefined
  // The plaque keeps the count the game ended on, though a finished game draws every token clean.
  const alive = board.clock.phase === 'over' ? board.seats.filter(seat => seat.alive).length : seats.filter(seat => !seat.dead).length

  return (
    <PageEnter>
      <View style={[styles.root, { backgroundColor: palette.felt }]} accessibilityLabel={scriptName(board.script)}>
        <Velvet colour={store.settings.boardColour} ornaments={noOrnaments} />
        <View style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
          <View style={{ width: geometry.columnWidth, height }}>
            <View style={{ height: top }} />
            <View style={styles.ring}>
              <SeatRing seats={seats} band={geometry.band} geometry={ring} free={free} obstacles={geometry.obstacles} t={t} readOnly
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
          style={[styles.clock, { right: insets.right + space.md, bottom: insets.bottom + space.md }]}>
          <Clock width={geometry.clockWidth} phase={phaseLabel(board.clock, t)}
            phaseIcon={board.clock.phase === 'day' ? 'sun' : board.clock.phase === 'night' ? 'order' : 'setup'}
            aliveLabel={t('board.aliveCount', { alive, total: board.seats.length })}
            timer={board.clock.phase === 'day' ? timer : null} />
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
  readonly t: ReturnType<typeof useStore>['t']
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
  message: { alignItems: 'center', justifyContent: 'center', padding: space.lg },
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
