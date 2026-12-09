// The tour that points at what the board does but does not show: a long press, a drag, the
// paper tabs, the plaque, the bluffs, the eye. Each step is shown once on a device. A step added later is shown
// alone to someone who has already played, under a seal saying it is new; someone new sees the
// whole tour once, at a quiet moment of their first game. The person can skip a tour, or ask
// for the board's tour again from More.
// The steps a device has been shown, by name, as the settings keep them.
export interface Hints { readonly seen: readonly string[] }

export type TourStep = 'holdToken' | 'dragReminder' | 'tabs' | 'plaque' | 'bluffs' | 'show' | 'arrangeTap' | 'arrangeDrag' | 'townGuess' | 'townShow' | 'drawerWider' | 'bagCopy'

// What a step points at on the board, and whether its light is round, like a token, or a box.
export type TourTarget = 'disc' | 'chip' | 'tabs' | 'openTab' | 'plaque' | 'bluffs' | 'show' | 'sheetRow'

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
  bluffs: { target: 'bluffs', since: '2026-11-27', pointer: false },
  show: { target: 'show', since: '2026-11-28', pointer: false },
  arrangeTap: { target: 'disc', since: '2026-12-08', pointer: false },
  arrangeDrag: { target: 'disc', since: '2026-11-20', pointer: true },
  townGuess: { target: 'disc', since: '2026-12-06', pointer: false },
  townShow: { target: 'show', since: '2026-12-06', pointer: false },
  drawerWider: { target: 'openTab', since: '2026-11-20', pointer: true },
  bagCopy: { target: 'sheetRow', since: '2026-11-20', pointer: false },
}

// The board's own tour, in the order it walks, and the one that waits for Arrange the seats, which
// is all the help that screen gives: it carries no line saying how.
export const boardTour: readonly TourStep[] = ['holdToken', 'dragReminder', 'tabs', 'plaque', 'bluffs', 'show']
export const arrangeTour: readonly TourStep[] = ['arrangeTap', 'arrangeDrag']
// A player's screen following a shared town: their own grimoire, where nothing is the Storyteller's
// but the plaque. Steps it shares with the board are shown once on a device, whichever came first.
export const townTour: readonly TourStep[] = ['townGuess', 'holdToken', 'dragReminder', 'tabs', 'townShow']
// The reference, the first time a sheet is out: it opens narrow, and pulls wider.
export const drawerTour: readonly TourStep[] = ['drawerWider']
// The new game's sheet, where a tap puts a character in the bag and a long press one more copy.
export const bagTour: readonly TourStep[] = ['bagCopy']

// The steps still to show of a tour. A step whose target is missing, such as a reminder on a
// board that has none, waits for a board that has it.
export const stepsToShow = (tour: readonly TourStep[], hints: Hints | undefined, present: (target: TourTarget) => boolean): readonly TourStep[] =>
  tour.filter(step => !hints?.seen.includes(step) && present(tourSteps[step].target))

// New to someone whose first game on this device is older than the gesture.
export const isNewTo = (step: TourStep, firstGameAt: number | undefined): boolean =>
  firstGameAt !== undefined && firstGameAt < Date.parse(`${tourSteps[step].since}T00:00:00Z`)

export const markSeen = (hints: Hints | undefined, steps: readonly TourStep[]): Hints => ({
  ...hints,
  seen: [...new Set([...(hints?.seen ?? []), ...steps])],
})

// Asked for again from More: the board's steps are forgotten.
export const replayBoardTour = (hints: Hints | undefined): Hints => ({
  seen: (hints?.seen ?? []).filter(step => !boardTour.includes(step as TourStep)),
})
