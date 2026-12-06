import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'

import { registerHomebrew } from '../content'
import { blueness, subscribeEvilCopies, tintEvil } from './evilTint'
import { artFor } from './iconArt'

vi.mock('../content/generated/art', () => ({ characterArt: {
  townsfolk: { good: { uri: '/townsfolk-good.webp' }, evil: { uri: '/townsfolk-evil.webp' } },
} }))

afterEach(() => { vi.unstubAllGlobals() })

const pixel = (r: number, g: number, b: number, a = 255) => tintEvil(new Uint8ClampedArray([r, g, b, a]))

describe('the evil copy of a good icon', () => {
  test('only blue counts as blue', () => {
    expect(blueness(30, 120, 190)).toBe(1)
    expect(blueness(200, 150, 30)).toBe(0) // gold
    expect(blueness(90, 160, 60)).toBe(0) // green
    expect(blueness(250, 250, 250)).toBe(0) // white
    expect(blueness(0, 0, 0)).toBe(0)
  })

  test('the official blue turns the official red, darker', () => {
    const [r = 0, g = 0, b = 0] = pixel(30, 130, 200)
    expect(r).toBeGreaterThan(110)
    expect(r).toBeGreaterThan(3 * g)
    expect(r).toBeGreaterThan(3 * b)
    expect(r + g + b).toBeLessThan(30 + 130 + 200)
  })

  test('every other colour, and a transparent pixel, stays as drawn', () => {
    expect([...pixel(200, 150, 30)]).toEqual([200, 150, 30, 255])
    expect([...pixel(90, 160, 60)]).toEqual([90, 160, 60, 255])
    expect([...pixel(245, 240, 230)]).toEqual([245, 240, 230, 255])
    expect([...pixel(30, 130, 200, 0)]).toEqual([30, 130, 200, 0])
  })
})

describe('which homebrew icons are drawn evil from a copy', () => {
  const a = 'data:image/png;base64,A'
  const b = 'data:image/png;base64,B'
  beforeAll(() => registerHomebrew([
    { id: 'hb_good', name: 'Good', team: 'townsfolk', ability: 'None.', image: a },
    { id: 'hb_pair', name: 'Pair', team: 'outsider', ability: 'None.', image: [a, b] },
    { id: 'hb_evil', name: 'Evil', team: 'minion', ability: 'None.', image: a },
  ]))
  afterAll(() => registerHomebrew([]))

  test('a good one with its own evil icon draws that icon', () => {
    expect(artFor('hb_pair', 'outsider', 'evil')).toEqual({ uri: b })
  })

  test('a good one with one icon draws it until its copy is made, and the same icon when good', () => {
    // Node has no canvas, so no copy is ever made here.
    expect(artFor('hb_good', 'townsfolk', 'evil')).toEqual({ uri: a })
    expect(artFor('hb_good', 'townsfolk', 'good')).toEqual({ uri: a })
  })

  test('an evil one keeps its one icon on both sides', () => {
    expect(artFor('hb_evil', 'minion', 'good')).toEqual({ uri: a })
  })

  test('a copy made in a browser is drawn once it is ready, and tells whoever draws it', async () => {
    const drawn: number[] = []
    const context = {
      drawImage: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray([30, 130, 200, 255]) }),
      putImageData: vi.fn((pixels: { data: Uint8ClampedArray }) => drawn.push(...pixels.data)),
    }
    vi.stubGlobal('Image', class { src = ''; naturalWidth = 1; naturalHeight = 1; decode() { return Promise.resolve() } })
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context, toDataURL: () => 'data:image/webp;base64,EVIL' }) })
    const ready = new Promise<void>((resolve) => { const stop = subscribeEvilCopies(() => { stop(); resolve() }) })
    expect(artFor('hb_good', 'townsfolk', 'evil')).toEqual({ uri: a })
    await ready
    const copy = artFor('hb_good', 'townsfolk', 'evil')
    expect(copy).toEqual({ uri: 'data:image/webp;base64,EVIL' })
    expect(artFor('hb_good', 'townsfolk', 'evil')).toBe(copy)
    expect(drawn[0]).toBeGreaterThan(3 * drawn[2]!)
  })
})
