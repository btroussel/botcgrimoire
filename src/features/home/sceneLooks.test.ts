import { readFileSync } from 'node:fs'

import type { Plate } from './sceneEngine'
import type { SceneName } from './sceneLooks'
import { looks } from './sceneLooks'

const plate = (name: string): Plate => JSON.parse(readFileSync(`assets/art/home/${name}.json`, 'utf8'))
const windows = [[320, 568], [390, 844], [430, 932], [820, 1180], [1180, 820], [844, 390], [568, 320], [1440, 900], [3440, 1440]] as const

// A gap at an edge would show the bare sky under the houses.
describe.each(Object.keys(looks) as SceneName[])('%s', name => {
  it.each(windows)('stands on the foot of a %i by %i window, from side to side', (width, height) => {
    const upright = width / height < .8
    const { size } = plate(name === 'woodland' && upright ? 'woodland-tall' : name)
    const { plate: [left, top, wide, high], moon } = looks[name].layout(width, height, size[0] / size[1])
    expect(top + high).toBeCloseTo(height)
    expect(left).toBeLessThanOrEqual(.01)
    expect(left + wide).toBeGreaterThanOrEqual(width - .01)
    expect(wide / high).toBeCloseTo(size[0] / size[1])
    expect(moon[0]).toBeGreaterThan(0)
    expect(moon[0]).toBeLessThan(width)
  })
})

it('each painting marks the spots its moving parts hang from', () => {
  const marks = (name: string) => Object.keys(plate(name).marks).sort()
  expect(marks('village')).toEqual(['cat', 'clock'])
  expect(marks('belfry')).toEqual(['bell', 'cat', 'clock'])
  expect(marks('woodland')).toEqual(['hangA', 'hangB'])
  expect(marks('woodland-tall')).toEqual(['hangA', 'hangB'])
})
