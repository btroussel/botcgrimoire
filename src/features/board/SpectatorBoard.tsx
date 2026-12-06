// The spectator view: the board as everyone at the table may see it, in a second window the
// Storyteller puts on a screen the players can watch. It follows the game through the store, as
// any other window of the app does, and records nothing: no edit, no play time, no undo. It
// builds the same `TownView` a shared town sends (town.ts), so a hidden fact never reaches this
// screen either.
import { useIsFocused, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { scriptName } from '../../content'
import type { SeatId } from '../../engine'
import type { GameId } from '../../store'
import { useStore } from '../../store'
import { elapsedClockStart, elapsedPlayTime, gameClock } from '../../store/gameTiming'
import { readOpenBallot, watchOpenBallot } from '../../store/openBallot'
import { announceSpectator } from '../../store/spectators'
import { EdgeButton } from '../../ui/EdgeButton'
import { homePath } from '../../ui/homePath'
import { hairline, palette, radius, shadows, space } from '../../ui/theme'
import { boardView } from './board'
import { playerTokens } from './spectator'
import { townView, withOwnToken } from './town'
import { TownBoard, TownMessage, townMessageText } from './TownBoard'

const noSeats: readonly SeatId[] = []

// The route hands over the day's discussion timer, as it does to the Storyteller's board: it reads
// the saved timer, so the table watches the same countdown.
// `player` is a seat's number round the ring: the view of the player who sits there, which is
// the spectators' with their own token turned up. A number no seat has shows the spectators' view.
export const SpectatorBoard = ({ id, timer, player }: { readonly id: string; readonly timer?: ReactNode; readonly player?: number }) =>
  <Spectator id={id as GameId} timer={timer} player={player} />

const noBallot = () => undefined
// The Storyteller's window saves play time every 30 seconds; a little longer than that without a save is a pause.
const playTimeSilence = 45_000

const Spectator = ({ id, timer, player }: { readonly id: GameId; readonly timer: ReactNode; readonly player: number | undefined }) => {
  const store = useStore()
  const focused = useIsFocused()
  const [missing, setMissing] = useState(false)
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

  const t = store.t
  const board = open ? store.board : undefined
  const game = open ? session?.game : undefined
  const log = game?.log
  const revealed = game?.revealed ?? noSeats
  const bluffsRevealed = game?.bluffsRevealed ?? false
  // The Storyteller's board offers the reveal only while a window like this one is open on the game.
  useEffect(() => announceSpectator(id), [id])
  // The count shows while the Storyteller has it open, which their window says as it changes.
  const watchBallot = useCallback((changed: () => void) => watchOpenBallot(id, changed), [id])
  const ballot = useSyncExternalStore(watchBallot, () => readOpenBallot(id), noBallot)
  const locale = store.settings.locale
  const colour = store.settings.boardColour

  // How long the game has run, as the Storyteller's plaque reads it. This window records no play
  // time: the Storyteller's saves it at least every half minute while the game is on their screen,
  // so the reading here ticks on from the last save, and stops once none has come for longer than
  // that, which means their clock is paused.
  const savedAt = game?.playTime.at(-1)?.end
  const [stalledAt, setStalledAt] = useState<number>()
  useEffect(() => {
    if (savedAt === undefined) return
    const handle = setTimeout(() => setStalledAt(savedAt), Math.max(0, savedAt + playTimeSilence - Date.now()))
    return () => clearTimeout(handle)
  }, [savedAt])
  const played = useMemo(() => (game && log ? elapsedPlayTime(game, log, gameClock(log).endedAt) : undefined), [game, log])
  const playingSince = game && savedAt !== undefined && stalledAt !== savedAt ? elapsedClockStart(game, savedAt) : undefined

  // The plaque keeps its own reading here, so the view's is left at nought and unused.
  const view = useMemo(() => {
    if (!board || !log) return undefined
    const all = boardView(board, log, locale).seats
    const town = townView({ board, log, seats: all, revealed, bluffsRevealed, ballot, name: scriptName(board.script, locale),
      colour, played: { ms: 0, running: false }, timer: undefined, now: 0 })
    const own = player !== undefined ? board.seats[player - 1]?.id : undefined
    if (own === undefined) return { town, own }
    return { town: { ...town, seats: withOwnToken(town.seats, playerTokens(board, log, all, revealed).get(own)) }, own }
  }, [board, log, locale, revealed, bluffsRevealed, ballot, colour, player])
  const own = view?.own
  const lit = useMemo(() => (own !== undefined ? [own] : noSeats), [own])
  // The Storyteller's reference, whole: the sheet names beside its rows only the seats this
  // screen shows face up, and marks nothing in play, so it tells the table nothing.
  const script = board?.script
  const seats = view?.town.seats
  const reference = useMemo(() => (script && seats ? { script, seats } : undefined), [script, seats])
  const router = useRouter()

  if (missing) return <TownMessage><Text style={townMessageText}>{t('board.missing')}</Text></TownMessage>
  if (!view) return <TownMessage><Text style={townMessageText}>{t('common.loading')}</Text></TownMessage>
  // The way home sits where the Storyteller's toolbar does, as on a shared town's screen.
  const toolbar = <View style={styles.toolbar}>
    <EdgeButton icon="home" label={t('common.home')} onPress={() => router.replace(homePath(locale))} />
  </View>
  return <TownBoard view={view.town} t={t} lit={lit} timer={timer} toolbar={toolbar} reference={reference}
    clock={playingSince !== undefined ? { startedAt: playingSince } : { elapsedMs: played ?? 0 }} />
}

const styles = StyleSheet.create({
  // The Storyteller's toolbar frame.
  toolbar: { flexDirection: 'row', alignItems: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
})
