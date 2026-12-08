// The tour that points at what the board does but does not show: a long press, a drag, the
// paper tabs, the plaque, the eye. Each step is shown once on a device. A step added later is shown
// alone to someone who has already played, under a seal saying it is new; someone new sees the
// whole tour once, at a quiet moment of their first game. The person can skip a tour, turn
// hints off for good, or ask for the board's tour again from More.
import type { Hints } from '../../store'

export type TourStep = 'holdToken' | 'dragReminder' | 'tabs' | 'plaque' | 'show' | 'arrangeTap'

// What a step points at on the board, and whether its light is round, like a token, or a box.
export type TourTarget = 'disc' | 'chip' | 'tabs' | 'plaque' | 'show'

interface StepSpec {
  readonly target: TourTarget
  readonly since: string // the day the gesture went live, which says to whom it is new
  readonly pointer: boolean // the words differ with a mouse, which has hover and no long press
}

export const tourSteps: Readonly<Record<TourStep, StepSpec>> = {
  holdToken: { target: 'disc', since: '2026-12-05', pointer: true },
  dragReminder: { target: 'chip', since: '2026-11-20', pointer: true },
  tabs: { target: 'tabs', since: '2026-11-20', pointer: false },
  plaque: { target: 'plaque', since: '2026-11-20', pointer: false },
  show: { target: 'show', since: '2026-11-28', pointer: false },
  arrangeTap: { target: 'disc', since: '2026-12-08', pointer: false },
}

// The board's own tour, in the order it walks, and the one that waits for Arrange the seats.
export const boardTour: readonly TourStep[] = ['holdToken', 'dragReminder', 'tabs', 'plaque', 'show']
export const arrangeTour: readonly TourStep[] = ['arrangeTap']

// The steps still to show of a tour. A step whose target is missing, such as a reminder on a
// board that has none, waits for a board that has it.
export const stepsToShow = (tour: readonly TourStep[], hints: Hints | undefined, present: (target: TourTarget) => boolean): readonly TourStep[] =>
  hints?.off ? [] : tour.filter(step => !hints?.seen.includes(step) && present(tourSteps[step].target))

// New to someone whose first game on this device is older than the gesture.
export const isNewTo = (step: TourStep, firstGameAt: number | undefined): boolean =>
  firstGameAt !== undefined && firstGameAt < Date.parse(`${tourSteps[step].since}T00:00:00Z`)

export const markSeen = (hints: Hints | undefined, steps: readonly TourStep[]): Hints => ({
  ...hints,
  seen: [...new Set([...(hints?.seen ?? []), ...steps])],
})

// Asked for again from More: the board's steps are forgotten and hints are on again.
export const replayBoardTour = (hints: Hints | undefined): Hints => ({
  seen: (hints?.seen ?? []).filter(step => !boardTour.includes(step as TourStep)),
})

export const hintsOff = (hints: Hints | undefined): Hints => ({ seen: hints?.seen ?? [], off: true })
