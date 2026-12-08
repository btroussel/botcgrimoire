// When the tour shows: on a live board at a quiet moment, never over a window, a vote or the
// night's reading, and a moment after the board settles so it never lands on a tap in progress.
// Arranging the seats has its own step, shown as the arrangement opens.
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useStore } from '../../store'
import { layerAbove } from '../../ui/focus'
import type { TourStep } from './tour'
import { arrangeTour, boardTour, hintsOff, markSeen, replayBoardTour, stepsToShow } from './tour'
import { tourTargetBox } from './Tour'

// Long enough for the deal's tokens to land and a phase window's fade to end.
const settle = 900
// A browser driven by a script never sees the tour, so a test's taps land on the board.
const automated = typeof navigator !== 'undefined' && navigator.webdriver === true

export interface TourBinding {
  readonly steps: readonly TourStep[]
  readonly firstGameAt: number | undefined
  readonly onSeen: (steps: readonly TourStep[]) => void
  readonly onOff: () => void
  readonly again: () => void // Show the tour again, from More
}

export const useTour = ({ quiet, arranging }: { readonly quiet: boolean; readonly arranging: boolean }): TourBinding => {
  const { settings, setSettings, games, ready } = useStore()
  const hints = settings.hints
  const [steps, setSteps] = useState<readonly TourStep[]>([])
  const showing = steps.length > 0
  const tour = arranging ? arrangeTour : boardTour
  useEffect(() => {
    if (automated || !ready || !quiet || showing || hints?.off) return
    const timer = setTimeout(() => {
      // A menu or window opened meanwhile, such as More, keeps the board busy.
      if (layerAbove()) return
      const due = stepsToShow(tour, hints, target => tourTargetBox(target) !== undefined)
      if (due.length > 0) setSteps(due)
    }, settle)
    return () => clearTimeout(timer)
  }, [ready, quiet, showing, hints, tour])
  const onSeen = useCallback((seen: readonly TourStep[]) => {
    setSteps([])
    setSettings({ hints: markSeen(hints, seen) })
  }, [hints, setSettings])
  const onOff = useCallback(() => {
    setSteps([])
    setSettings({ hints: hintsOff(hints) })
  }, [hints, setSettings])
  const again = useCallback(() => setSettings({ hints: replayBoardTour(hints) }), [hints, setSettings])
  const firstGameAt = useMemo(() => games.length > 0 ? Math.min(...games.map(game => game.createdAt)) : undefined, [games])
  return { steps, firstGameAt, onSeen, onOff, again }
}
