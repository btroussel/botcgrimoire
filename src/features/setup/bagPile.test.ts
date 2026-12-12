import { describe, expect, test } from 'vitest'

import { bagToken, dragTo, grab, joltPile, letGo, mixPile, mouthShare, openPile, stepPile, wakePile } from './bagPile'
import type { Pile } from './bagPile'
import { screenAxes, shakePush } from './shake'

// The same heap every run.
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const radius = 115
const heap = (count: number, seed = 1) => openPile([...Array(count).keys()], radius, bagToken(radius, count), seeded(seed))
const where = (pile: Pile) => pile.discs.map(d => `${d.at}:${d.x.toFixed(3)},${d.y.toFixed(3)}`).sort().join(' ')
const order = (pile: Pile) => [...pile.discs].sort((a, b) => a.z - b.z).map(d => d.at)
const settle = (pile: Pile) => { for (let i = 0; i < 2000 && !pile.asleep; i++) stepPile(pile) }

describe('the open bag', () => {
  test('opens on a heap at rest, inside the mouth, no two discs more than half hidden by each other', () => {
    for (let count = 1; count <= 20; count++) {
      const pile = heap(count, count)
      expect(pile.asleep).toBe(true)
      expect(pile.discs).toHaveLength(count)
      for (const [i, a] of pile.discs.entries()) {
        expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(radius - pile.token * 0.32 + 0.01)
        for (const b of pile.discs.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(pile.token * 0.5)
      }
    }
  })

  test('twenty tokens stay large enough to tap', () => {
    expect(bagToken(288 * mouthShare, 20)).toBeGreaterThan(54)
    expect(bagToken(270 * mouthShare, 20)).toBeGreaterThan(51)
  })

  test('a heap left alone never creeps, even when woken', () => {
    const pile = heap(15)
    const before = where(pile)
    wakePile(pile)
    for (let i = 0; i < 600; i++) stepPile(pile)
    expect(where(pile)).toBe(before)
    expect(pile.asleep).toBe(true)
  })

  test('mixing moves the remaining tokens and leaves every centre reachable', () => {
    for (let count = 2; count <= 20; count++) {
      const pile = heap(count)
      const before = where(pile)
      mixPile(pile, seeded(count))
      settle(pile)
      expect(pile.asleep).toBe(true)
      expect(where(pile)).not.toBe(before)
      expect(pile.discs.map(d => d.at).sort((a, b) => a - b)).toEqual([...Array(count).keys()])
      for (const [i, a] of pile.discs.entries()) {
        for (const b of pile.discs.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(pile.token * 0.55)
      }
    }
  })

  test('a cancelled pull slides the token back over the rim before it lands', () => {
    const pile = heap(8)
    const held = pile.discs[0]!
    grab(pile, held)
    for (let i = 0; i < 10; i++) dragTo(pile, radius * 2, 0)
    const outside = held.x
    expect(outside).toBeGreaterThan(radius)
    letGo(pile)
    stepPile(pile)
    expect(held.x).toBeLessThan(outside)
    expect(held.x + pile.token / 2).toBeGreaterThan(radius)
    settle(pile)
    expect(Math.hypot(held.x, held.y) + pile.token / 2).toBeLessThan(radius)
  })

  test('a slid disc rides over the others and nothing else changes layer', () => {
    const pile = heap(12, 4)
    const carried = pile.discs[0]!
    const others = order(pile).filter(at => at !== carried.at)
    grab(pile, carried)
    for (let i = 0; i <= 60; i++) { dragTo(pile, -radius * 0.7 + i * radius * 0.025, Math.sin(i / 8) * 20); stepPile(pile) }
    letGo(pile)
    settle(pile)
    expect(order(pile).at(-1)).toBe(carried.at)
    expect(order(pile).filter(at => at !== carried.at)).toEqual(others)
    expect(pile.asleep).toBe(true)
  })

  test('a small jolt moves the heap and it comes to rest again', () => {
    const pile = heap(10, 3)
    const random = seeded(9)
    const before = where(pile)
    joltPile(pile, 3, -2, 20, random)
    settle(pile)
    expect(where(pile)).not.toBe(before)
    expect(pile.asleep).toBe(true)
  })
})

describe('shaking the phone', () => {
  test('handing the phone over moves nothing, a shake pushes the bag the other way', () => {
    expect(shakePush(1.5, -1.2)).toBeUndefined()
    const push = shakePush(10, 0)!
    expect(push.fx).toBeLessThan(0)
    expect(push.fy).toBeCloseTo(0)
    expect(push.strength).toBe(10)
    expect(shakePush(0, 0, -13)?.strength).toBe(13)
  })

  test('the phone\'s axes turn with the screen', () => {
    // Upright: the device's up is the page's up, so its y flips.
    expect(screenAxes(1, 2, 0).map(v => +v.toFixed(6))).toEqual([1, -2])
    // Turned a quarter anticlockwise: the device's top points to the page's left.
    expect(screenAxes(1, 2, 90).map(v => +v.toFixed(6))).toEqual([-2, -1])
  })
})
