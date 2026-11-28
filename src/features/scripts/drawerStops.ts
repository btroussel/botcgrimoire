// Where the phone catalogue rests. Closed is the bar at the foot; half leaves the sheet readable
// above it, so each tap is seen to land; full stops under the sheet's toolbar, so Back and Save
// stay in reach while a search fills it.
export type Stop = 'closed' | 'half' | 'full'

const order: readonly Stop[] = ['closed', 'half', 'full']

// Half is absent where it could not list a character under the search and the team chips, as on
// a phone on its side: a half that shows only filters is a stop with nothing to choose from.
export interface StopHeights {
  readonly closed: number
  readonly half: number | undefined
  readonly full: number
}

// Whether half exists is the window's answer alone. It reckons with the bar as one line of what
// the script lacks, never the bar as measured, since that line wraps and unwraps as characters are
// ticked and the drawer would leap between half and full under the finger. Under that bar, half
// holds the search and the chips, 112 points with their gaps, and one catalogue row of 72 at its
// shortest.
const oneLineBar = 76
const halfLeast = oneLineBar + 112 + 72

// Half is half the sheet, kept between the bar as it measures and full. `inset` is the safe area
// under the bar, a property of the window too.
export const stopHeights = (sheet: number, toolbar: number, bar: number, inset = 0): StopHeights => {
  const closed = bar + inset
  const full = Math.max(closed, sheet - toolbar)
  const half = Math.round(sheet / 2)
  const fits = half - inset >= halfLeast && half < full
  return { closed, half: fits ? Math.min(full, Math.max(closed, half)) : undefined, full }
}

export const stopsOf = (heights: StopHeights): readonly Stop[] => order.filter(stop => stop !== 'half' || heights.half !== undefined)

// The stop the drawer really takes: half asked for where there is none goes full, since what
// asked for it wanted the catalogue open.
export const fitStop = (stop: Stop, heights: StopHeights): Stop => (stop === 'half' && heights.half === undefined ? 'full' : stop)

export const heightOf = (stop: Stop, heights: StopHeights): number => heights[fitStop(stop, heights)] ?? heights.full

// A flick carries on: the drawer settles on the stop nearest where its release speed, in points
// per millisecond upward, would take it in this long. A slow drag settles where it was let go.
const carry = 160

export const settleStop = (height: number, velocity: number, heights: StopHeights): Stop => {
  const aim = height + velocity * carry
  return stopsOf(heights).reduce((best, stop) => (Math.abs(heightOf(stop, heights) - aim) < Math.abs(heightOf(best, heights) - aim) ? stop : best))
}

// One stop up or down, for the arrow keys.
export const stepStop = (stop: Stop, step: 1 | -1, heights: StopHeights): Stop => {
  const stops = stopsOf(heights)
  return stops[Math.max(0, Math.min(stops.length - 1, stops.indexOf(fitStop(stop, heights)) + step))]!
}

// A tap on the bar opens to half, then moves between half and full, so a tap reaches every open
// stop and Done closes. Without half, the tap opens full and closes it again.
export const tapStop = (stop: Stop, heights: StopHeights): Stop => {
  const at = fitStop(stop, heights)
  if (heights.half === undefined) return at === 'closed' ? 'full' : 'closed'
  return at === 'half' ? 'full' : 'half'
}
