import { useLocalSearchParams, useRouter } from 'expo-router'
import { Suspense, useEffect, useState } from 'react'
import type { ComponentProps } from 'react'
import type { GameLog as GameLogType } from '../../../features/history/GameLog'
import { preloadable } from '../../../features/shell/preloadable'

const BoardScreen = preloadable(() => import('../../../features/board/BoardScreen').then((m) => m.BoardScreen))
const DayPanel = preloadable(() => import('../../../features/day/DayPanel').then((m) => m.DayPanel))
const DayTimerSummary = preloadable(() => import('../../../features/day/DayTimer').then((m) => m.DayTimerSummary))
const GameLog = preloadable(() => import('../../../features/history/GameLog').then((m) => m.GameLog))
const SetupPanel = preloadable(() => import('../../../features/setup/SetupPanel').then((m) => m.SetupPanel))
const DiscoveryScreen = preloadable(() => import('../../../features/setup/DiscoveryScreen').then((m) => m.DiscoveryScreen))
const SpectatorBoard = preloadable(() => import('../../../features/board/SpectatorBoard').then((m) => m.SpectatorBoard))
const DrawScreen = preloadable(() => import('../../../features/setup/DrawScreen').then((m) => m.DrawScreen))

// What the root layout loads ahead, the board and its setup window first.
export const gameScreens = [BoardScreen, SetupPanel, DayPanel, DayTimerSummary, GameLog, DrawScreen, DiscoveryScreen, SpectatorBoard]

// Each sub-panel keeps its own Suspense boundary so switching phase or opening History never
// suspends the mounted board.
const panels = {
  setup: <Suspense fallback={null}><SetupPanel /></Suspense>,
  night: null,
  day: <Suspense fallback={null}><DayPanel /></Suspense>,
  over: null,
}
const timer = <Suspense fallback={null}><DayTimerSummary interactive /></Suspense>
const spectatorTimer = <Suspense fallback={null}><DayTimerSummary /></Suspense>
const LazyGameLog = (props: ComponentProps<typeof GameLogType>) => (
  <Suspense fallback={null}><GameLog {...props} /></Suspense>
)

export default function GameRoute() {
  const { id, replay, discovery, draw, setup, deal, view } = useLocalSearchParams<{
    id: string; replay?: string; discovery?: string; draw?: string; setup?: string; deal?: string; view?: string
  }>()
  const router = useRouter()
  // A new game with a bag opens on the setup window that deals it, and a finished draw opens on
  // the deal. The flags leave the address at once, so a reload opens the board as it stands.
  const [openSetup, setOpenSetup] = useState(setup === '1')
  const [dealing, setDealing] = useState(deal === '1')
  useEffect(() => { if (setup || deal) router.setParams({ setup: undefined, deal: undefined }) }, [setup, deal, router])
  // Discovery and the draw begin from the setup window, so leaving one lands back there, unless
  // the draw ended in the deal.
  const away = discovery || draw
  const [shown, setShown] = useState(away)
  if (shown !== away) {
    setShown(away)
    setOpenSetup(!!shown && !away && deal !== '1')
    setDealing(!away && deal === '1')
  }
  // The spectator view is a second window on the same game, for a screen the table watches. The
  // parameter names whose view it is: `spectator`, or `player3` for the player in the third seat.
  const player = /^player([1-9]\d?)$/.exec(view ?? '')?.[1]
  if (view === 'spectator' || player) {
    return <Suspense fallback={null}><SpectatorBoard key={id} id={id} timer={spectatorTimer} {...(player ? { player: Number(player) } : {})} /></Suspense>
  }
  if (discovery) return <Suspense fallback={null}><DiscoveryScreen key={id} id={id} cursor={discovery} /></Suspense>
  if (draw) return <Suspense fallback={null}><DrawScreen key={id} id={id} cursor={draw} /></Suspense>
  return (
    <Suspense fallback={null}>
      <BoardScreen key={id} id={id} replay={replay === 'history' ? 'history' : replay === '1'} openSetup={openSetup} deal={dealing} panels={panels} timer={timer} History={LazyGameLog} />
    </Suspense>
  )
}
