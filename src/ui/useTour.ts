// When the tour shows: on a live board at a quiet moment, never over a window, a vote or the
// night's reading, and a moment after the board settles so it never lands on a tap in progress.
// Arranging the seats has its own step, shown as the arrangement opens.
import { useCallback, useEffect, useMemo, useState } from 'react'

import { layerAbove } from './focus'
import type { Hints, TourStep } from './tour'
import { markSeen, replayBoardTour, stepsToShow } from './tour'
import { tourTargetBox } from './Tour'

// Long enough for the deal's tokens to land and a phase window's fade to end.
const settle = 900
// A browser driven by a script never sees the tour, so a test's taps land on the board.
const automated = typeof navigator !== 'undefined' && navigator.webdriver === true

export interface TourBinding {
  readonly steps: readonly TourStep[]
  readonly firstGameAt: number | undefined
  readonly onSeen: (steps: readonly TourStep[]) => void
  readonly again: () => void // Show the tour again, from More
}

// What the tour needs of the store, which the screen showing it passes along.
export interface TourStore {
  readonly ready: boolean
  readonly settings: { readonly hints?: Hints | undefined }
  readonly setSettings: (change: { readonly hints: Hints }) => void
  readonly games: readonly { readonly createdAt: number }[]
}

export const useTour = ({ quiet, tour, store }: { readonly quiet: boolean; readonly tour: readonly TourStep[]; readonly store: TourStore }): TourBinding => {
  const { settings, setSettings, games, ready } = store
  const hints = settings.hints
  const [steps, setSteps] = useState<readonly TourStep[]>([])
  const showing = steps.length > 0
  useEffect(() => {
    if (automated || !ready || !quiet || showing) return
    const timer = setTimeout(() => {
      // A menu or window opened meanwhile, such as More or a seat's menu, keeps the board busy.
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
  const again = useCallback(() => setSettings({ hints: replayBoardTour(hints) }), [hints, setSettings])
  const firstGameAt = useMemo(() => games.length > 0 ? Math.min(...games.map(game => game.createdAt)) : undefined, [games])
  return { steps, firstGameAt, onSeen, again }
}
