import { fitStop, settleStop, stepStop, stopHeights, stopsOf, tapStop } from './drawerStops'

const heights = stopHeights(800, 56, 66)
// A phone on its side: half would hold the bar and the filters but no catalogue row.
const onItsSide = stopHeights(328, 56, 66)

test('half is half the sheet and full ends under the toolbar', () => {
  expect(heights).toEqual({ closed: 66, half: 400, full: 744 })
  expect(stopsOf(heights)).toEqual(['closed', 'half', 'full'])
})

test('a sheet too short to list a row at half has no half', () => {
  expect(onItsSide).toEqual({ closed: 66, half: undefined, full: 272 })
  expect(stopsOf(onItsSide)).toEqual(['closed', 'full'])
  expect(fitStop('half', onItsSide)).toBe('full')
  expect(stopHeights(120, 56, 66)).toEqual({ closed: 66, half: undefined, full: 66 })
})

test('half is the window\'s alone: a bar that wraps to more lines never takes it away or moves it', () => {
  // A 320 by 568 phone, its sheet 536 high: the bar on one line, then wrapped to three.
  expect(stopHeights(536, 56, 76).half).toBe(268)
  expect(stopHeights(536, 56, 112).half).toBe(268)
  expect(stopHeights(536, 56, 112).closed).toBe(112)
  // The safe area under the bar is the window's too.
  expect(stopHeights(536, 56, 76, 34).half).toBeUndefined()
})

test('a slow drag settles on the nearest stop', () => {
  expect(settleStop(120, 0, heights)).toBe('closed')
  expect(settleStop(300, 0, heights)).toBe('half')
  expect(settleStop(600, 0, heights)).toBe('full')
  expect(settleStop(160, 0, onItsSide)).toBe('closed')
  expect(settleStop(180, 0, onItsSide)).toBe('full')
})

test('a flick carries the drawer past the nearest stop', () => {
  expect(settleStop(420, 2, heights)).toBe('full')
  expect(settleStop(420, -2, heights)).toBe('closed')
})

test('the keys step one stop and stop at the ends', () => {
  expect(stepStop('closed', 1, heights)).toBe('half')
  expect(stepStop('half', 1, heights)).toBe('full')
  expect(stepStop('full', 1, heights)).toBe('full')
  expect(stepStop('closed', -1, heights)).toBe('closed')
  expect(stepStop('closed', 1, onItsSide)).toBe('full')
  expect(stepStop('full', -1, onItsSide)).toBe('closed')
})

test('a tap on the bar opens to half, then moves between half and full', () => {
  expect(tapStop('closed', heights)).toBe('half')
  expect(tapStop('half', heights)).toBe('full')
  expect(tapStop('full', heights)).toBe('half')
})

test('without half, a tap opens full and closes it again', () => {
  expect(tapStop('closed', onItsSide)).toBe('full')
  expect(tapStop('full', onItsSide)).toBe('closed')
  expect(tapStop('half', onItsSide)).toBe('closed')
})
