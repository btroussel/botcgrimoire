import type { themes } from '../../content'
import type { Look, Moment, Rgb, Spot } from './sceneEngine'
import { smooth } from './sceneEngine'

// Colour, weather and composition of the three painted scenes. A layout places the painting and the
// moon for the window, in CSS pixels: the menu stands in the middle, and on an upright phone the
// bell tower keeps to the right of it.

export type SceneName = (typeof themes)[keyof typeof themes]

const ink = (hex: string, strength = 1): Rgb => {
  const part = (i: number) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * strength
  return [part(1), part(3), part(5)]
}
const upright = (width: number, height: number) => width / height < .8
// As wide as the window, or as tall as it on a window only a little wider than tall.
const wideHeight = (width: number, height: number, aspect: number) => Math.max(width / aspect, Math.min(height, width / 1.3))

// The cat's tail runs along the ridge, rises and swings at its tip: a row of dots, each turned a
// little further than the last.
const tail = ({ time, plate, unit, puff }: Moment, paint: Rgb) => {
  const [root, out, up] = plate.marks.cat ?? []
  if (!root || !out || !up) return
  const d = plate.near / root[2], sway = Math.sin(time * .9) * .6 + Math.sin(time * .37 + 1) * .4
  const flick = Math.max(0, Math.sin(time * .53)) ** 24, dots = 26
  let along = -.12, rise = .06
  for (let i = 0; i < dots; i++) {
    const k = i / dots, heading = .15 + 2.5 * smooth(.05, .62, k) - 2.3 * smooth(.62, 1, k) + (sway * .55 + flick) * k
    along += Math.cos(heading) * 1.55 / dots
    rise += Math.sin(heading) * 1.55 / dots
    const at = (axis: 0 | 1) => root[axis] + (out[axis] - root[axis]) * along + (up[axis] - root[axis]) * rise
    const wide = unit(d) * .085 * (1 - .35 * k)
    puff({ at: [at(0), at(1), d + .01], size: [wide, wide], kind: 'dot', ink: paint, alpha: 1 })
  }
}

const village: Look = {
  seed: 5, drift: [7, .6], smoke: ink('#c98a86'), sway: 1, clock: 'clock',
  birds: { count: 26, centre: [15, 74, 29], reach: [20, 22, 8], spread: 4.2, size: .62 },
  layout(width, height, aspect) {
    if (upright(width, height)) {
      const h = Math.max(width / aspect / .60, height * .40), w = h * aspect
      return { plate: [width * .5 - w * .505, height - h, w, h], moon: [width * .5, height * .188, Math.min(width * .37, height * .163)] }
    }
    const h = wideHeight(width, height, aspect), w = h * aspect, x = (width - w) / 2
    return { plate: [x, height - h, w, h], moon: [x + w * .735, height - h + h * .335, h * .205] }
  },
  uniforms: {
    uSky: [ink('#16071a'), ink('#40102c'), ink('#8f2636'), ink('#ee8246')],
    uCloud: [ink('#190716'), ink('#54152f'), ink('#d9502f'), ink('#ffae66', .9)],
    uGlow: ink('#ff5a30'), uWeather: [.66, .17, 1.5, .013], uStars: .9,
    uMoonInk: [ink('#ffc98a'), ink('#c2603a'), ink('#ff8a4a')],
    uInk: [ink('#ff9d62', 1.9), ink('#8d3f5c', 1.05), ink('#6d2a4c'), ink('#ffb04c', 1.5)],
    uMist: [ink('#521830'), ink('#e0693f', .8)], uFog: [.0066, .50, 3.2, .16], uGround: -7, uRayInk: ink('#ff8a4a', .55),
    uHue: .55, uExposure: 1.25, uFeather: ink('#1a0712'),
  },
  live: moment => tail(moment, [.265, .13, .10]),
}

const belfry: Look = {
  seed: 9, drift: [15, 1.5], smoke: ink('#7f8db0'), rain: .20, sway: 1.1, ceiling: .62, clock: 'clock',
  birds: { count: 18, centre: [10, 58, 34], reach: [17, 16, 6], spread: 3.6, size: .62 },
  layout(width, height, aspect) {
    if (upright(width, height)) {
      const h = height * .90, w = h * aspect
      return { plate: [width * .865 - w * .739, height - h, w, h], moon: [width * .70, height * .235, height * .105] }
    }
    const h = wideHeight(width, height, aspect), w = h * aspect, x = (width - w) / 2
    return { plate: [x, height - h, w, h], moon: [x + w * .664, height - h + h * .315, h * .165] }
  },
  live(moment) {
    tail(moment, [.115, .14, .225])
    // It tolls now and then, then comes to rest.
    const hook = moment.plate.marks.bell?.[0]
    if (!hook) return
    const c = moment.time % 26, swell = Math.min(1, c / 3) * Math.max(0, 1 - Math.max(0, c - 11) / 9)
    moment.hang({ hook: [hook[0], hook[1], moment.plate.near / hook[2]], angle: Math.sin(moment.time * 2.05) * .44 * swell,
      cord: 0, tile: 1, box: [-1.5, -.30, 3], tint: [.62, .60, .72] })
  },
  uniforms: {
    uSky: [ink('#050716'), ink('#0e1a40'), ink('#263c72'), ink('#7a8dbd')],
    uCloud: [ink('#060918'), ink('#18244a'), ink('#5f7fbb'), ink('#dfe8ff', .9)],
    uGlow: ink('#6b90e6', 1.5), uWeather: [.51, .16, 3, .045], uStars: .8,
    uMoonInk: [ink('#f4f1e2', 1.05), ink('#a7b4d2'), ink('#9db9f2')],
    uInk: [ink('#a8c4ff', 2.1), ink('#4a66a0', 1.2), ink('#2b3a66', .8), ink('#ffae4a', 1.6)],
    uMist: [ink('#141e40'), ink('#6b87c2', .75)], uFog: [.0058, .60, 5.5, .22], uGround: -8, uRayInk: ink('#8fb0ff', .55),
    uHue: .45, uExposure: 1.3, uFeather: ink('#04060f'),
  },
}

const wander = (i: number, t: number, k: number) => Math.sin(t * k + i * 1.7) * .6 + Math.sin(t * k * .57 + i * 4.1) * .4
const lantern = (t: number, i: number) =>
  Math.sin(t * .82 + .35 * Math.sin(t * .13)) * (i ? -.92 : 1) + (i ? .10 * Math.sin(t * 1.31) : 0)
const chance = (i: number, n: number) => Math.abs((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1)
// The camera stands this far in front of the clearing.
const BACK = 15.5

const woodland: Look = {
  seed: 13, drift: [4, .4], sway: .8, strokes: .7,
  layout(width, height, aspect) {
    const tall = aspect < 1, h = tall ? Math.max(height, width / aspect) : wideHeight(width, height, aspect), w = h * aspect
    return { plate: [(width - w) / 2, height - h, w, h],
      moon: tall ? [width * .5, height * .16, height * .062] : [width * .5, height - h + h * .2, h * .10] }
  },
  // The painting holds the light of both ends of the swing, and mixes them as the lanterns move.
  swing: t => lantern(t, 0),
  live({ time, plate, rect, place, unit, puff, hang }) {
    const { marks, lens, near } = plate
    // The upright painting has its lanterns deep in the leaves, which would hide them.
    const over = rect[2] < rect[3]
    ;[marks.hangA, marks.hangB].forEach((mark, i) => {
      const [hook, flame] = mark ?? []
      if (!hook || !flame) return
      // The rope comes down from above the picture, so the lantern swings wide and tilts little.
      const top = -.04, d = near / hook[2], u = unit(d), side = 2, drop = (flame[1] - top) * rect[3]
      const swing = lantern(time, i) * .17, angle = Math.asin(Math.sin(swing) * (flame[1] - hook[1]) / (flame[1] - top))
      hang({ hook: [hook[0], top, d], angle, cord: drop / u - .31 * side, tile: 0, box: [-side / 2, drop / u - side * .575, side], tint: [1.05, 1, .95], over })
      const beat = .86 + .10 * Math.sin(time * 7.3 + i * 2) * Math.sin(time * 3.1) + .06 * Math.sin(time * 13 + i)
      const at: Spot = [hook[0] + Math.sin(angle) * drop / rect[2], top + Math.cos(angle) * drop / rect[3], d + .06]
      puff({ at, size: [3.6 * u, 3.6 * u], kind: 'glow', ink: [.62, .26, .07], alpha: .62 * beat })
      puff({ at, size: [1.1 * u, 1.1 * u], kind: 'glow', ink: [1, .72, .34], alpha: .60 * beat })
    })
    // Fireflies.
    for (let i = 0; i < 46; i++) {
      const y = -7 + 26 * chance(i, 1) ** 1.3, side = chance(i, 2) * 2 - 1, wide = (y + BACK) * lens[2] * .98
      const at = place(side * wide + wander(i, time, .23) * 1.1, y + BACK, .5 + 3.6 * chance(i, 3) + wander(i + 9, time, .31) * .7)
      const blink = smooth(.15, .75, .5 + .5 * Math.sin(time * (.55 + .5 * chance(i, 4)) + i * 2.4)), u = unit(at[2]) * (.25 + .20 * chance(i, 5))
      puff({ at, size: [u, u], kind: 'glow', ink: chance(i, 6) < .7 ? [1, .86, .38] : [.68, 1, .45], alpha: .95 * blink })
    }
    // Leaves turn as they fall.
    for (let i = 60; i < 73; i++) {
      const life = time / (11 + 7 * chance(i, 1)) + chance(i, 2), age = life % 1, y = -4 + 13 * chance(i, 3)
      const from = (((chance(i, 4) + Math.floor(life) * .618) % 1) * 2 - 1) * (y + BACK) * lens[2]
      const at = place(from + Math.sin(age * 11 + i) * .9 + age * 1.6, y + BACK, 12 * (1 - age) + .1), u = unit(at[2])
      const warm = .30 + .5 * chance(i, 5)
      puff({ at, turn: Math.sin(age * 9 + i) * 1.4 + i, size: [.20 * u, .085 * u * (.25 + .75 * Math.abs(Math.sin(time * 1.9 + i * 2)))],
        seed: i, kind: 'leaf', ink: [.78 * warm + .1, .62 * warm + .1, .16], alpha: .95 * smooth(0, .08, age) * smooth(1, .9, age) })
    }
    // Something watches from between the trunks.
    const turn = Math.floor(time / 11), c = time % 11
    const from: Rgb = ([[-9.4, 27, 1.7], [10.2, 30, 1.9], [6.9, 33, 1.5], [-6.4, 36, 1.8]] as const)[turn % 4]!
    const blinks = [[4.6, .11], [6.9, .10], [7.2, .09]] as const
    if (blinks.some(([at, long]) => Math.abs(c - at) < long)) return
    for (const s of [-1, 1]) {
      const at = place(from[0] + s * .20 + Math.sin(turn) * .4, from[1], from[2]), u = unit(at[2]) * .46
      puff({ at, size: [u, u * .8], kind: 'glow', ink: [1, .84, .30], alpha: smooth(2, 2.5, c) * smooth(8.5, 8.2, c) })
    }
  },
  uniforms: {
    uSky: [ink('#07231f'), ink('#0f4a3e'), ink('#3d9076'), ink('#b8ecbd')],
    uCloud: [ink('#0a2f29'), ink('#1b5f4e'), ink('#6fc49a'), ink('#e9ffd2', .7)],
    uGlow: ink('#9be8b4'), uWeather: [.66, .30, 1.6, .012], uStars: .5,
    uMoonInk: [ink('#fbffe2', 1.15), ink('#cfeec0'), ink('#d9ffd0', 1.1)],
    uInk: [ink('#bff5cf', 1.7), ink('#2f7a69'), [0, 0, 0], ink('#ffa94a', 1.45)],
    uMist: [ink('#0f4238'), ink('#8fdcae', .85)], uBark: .75, uFog: [.030, .75, 1.5, .10], uGround: -.3, uRayInk: ink('#c9ffcf', .75),
    uHue: .75, uExposure: 1.25, uFeather: ink('#03120e'),
  },
}

export const looks: Readonly<Record<SceneName, Look>> = { village, belfry, woodland }
