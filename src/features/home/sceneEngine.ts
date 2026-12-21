import * as glsl from './sceneShaders'

// Draws one of Home's painted scenes. The painting arrives as grey layers, one per light, with its
// depth, so the moonlight, the windows, the mist and the lightning are mixed again on every frame.

export type Rgb = readonly [number, number, number]
type Rect = readonly [left: number, top: number, width: number, height: number]
// Where something stands in the painting, across and down from 0 to 1, and how far away it is.
export type Spot = readonly [x: number, y: number, distance: number]

export interface Plate {
  readonly size: readonly [number, number]
  readonly near: number
  readonly lens: readonly [near: number, horizon: number, halfWidth: number, height: number]
  readonly smoke: readonly Spot[]
  readonly marks: Readonly<Record<string, readonly Spot[]>>
}

export interface Art {
  readonly plate: Plate
  readonly light: ImageBitmap
  readonly shape: ImageBitmap
  readonly windows?: ImageBitmap | undefined   // which spot has the light of which window, where they go out
  readonly props?: ImageBitmap | undefined
}

type Uniform = number | readonly number[] | readonly (readonly number[])[]
type Uniforms = Readonly<Record<string, Uniform>>

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const TAU = Math.PI * 2

// A steady random stream, so every visit opens on the same picture as the still under it.
const stream = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

export const puffKind = { smoke: 0, glow: 1, leaf: 2, dot: 3 } as const
export interface Puff {
  readonly at: Spot            // the third value is the inverse distance, as in the depth layer
  readonly turn?: number
  readonly size: readonly [number, number]
  readonly seed?: number
  readonly kind: keyof typeof puffKind
  readonly ink: Rgb
  readonly alpha: number
}

export interface Hanging {
  readonly hook: Spot
  readonly angle: number
  readonly cord: number
  readonly tile: 0 | 1         // the lantern or the bell
  readonly box: readonly [left: number, top: number, side: number]
  readonly tint: Rgb
  readonly over?: boolean      // in front of everything painted, not behind what stands nearer
}

// What a scene is told on each frame. `place` puts a point of its world on the painting.
export interface Moment {
  readonly time: number
  readonly plate: Plate
  readonly rect: Rect
  readonly place: (x: number, y: number, z: number) => Spot
  readonly unit: (inverse: number) => number
  readonly puff: (puff: Puff) => void
  readonly hang: (thing: Hanging) => void
}

export interface Look {
  readonly seed: number
  readonly drift: readonly [number, number]
  readonly ceiling?: number
  readonly strokes?: number
  readonly sway: number
  readonly rain?: number
  readonly smoke?: Rgb
  readonly clock?: string
  readonly swing?: (time: number) => number
  readonly birds?: { readonly count: number; readonly centre: Rgb; readonly reach: Rgb; readonly spread: number; readonly size: number }
  readonly layout: (width: number, height: number, aspect: number) => { readonly plate: Rect; readonly moon: Rgb }
  readonly uniforms: Uniforms
  readonly live?: (moment: Moment) => void
}

export interface Options {
  readonly from?: number
  readonly maxRatio?: number
  readonly still?: boolean
  readonly clock?: () => Date | undefined
}

interface Program { readonly handle: WebGLProgram; readonly at: Record<string, WebGLUniformLocation | null> }
interface Target { readonly texture: WebGLTexture; readonly frame: WebGLFramebuffer; width: number; height: number }

const PUFFS = 420
const BIRDS = 64
const BOLT = 12288

// Two wings of two feathers each, then the body. The vertex shader folds them.
const birdShape = () => {
  const out: number[] = []
  const tri = (...points: (readonly [number, number])[]) => { for (const [x, y] of points) out.push(x, y, 0) }
  for (const s of [-1, 1]) {
    const root: [number, number] = [0, .16], tail: [number, number] = [0, -.13]
    const elbow: [number, number] = [s * .46, .13], under: [number, number] = [s * .42, -.12]
    const wrist: [number, number] = [s * .74, .03], hem: [number, number] = [s * .66, -.12]
    tri(root, tail, elbow, tail, elbow, under, elbow, under, wrist, under, wrist, hem, wrist, hem, [s, -.10])
  }
  tri([-.001, .44], [-.055, .05], [.055, .05], [-.055, .05], [.055, .05], [-.05, -.22], [.055, .05], [-.05, -.22], [.05, -.22],
    [-.05, -.22], [.05, -.22], [-.10, -.44], [.05, -.22], [-.10, -.44], [.10, -.44])
  return new Float32Array(out)
}

export const createScene = async (canvas: HTMLCanvasElement, look: Look, art: Art, options: Options = {}) => {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power',
    preserveDrawingBuffer: options.still ?? false,
    // A computer that draws WebGL on its processor would spend it all on the scenery.
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return
  const { plate } = art
  const { marks, size, near, lens } = plate

  // ---- Programs. Every one is handed to the driver first and asked about later, so a browser that
  // compiles in the background never holds the menu.
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as { readonly COMPLETION_STATUS_KHR: number } | null
  const build = (vertex: string, fragment: string) => {
    const handle = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
    }
    gl.linkProgram(handle)
    return handle
  }
  const sources = {
    clouds: [glsl.quad, glsl.clouds], heavens: [glsl.quad, glsl.heavens], dab: [glsl.dabV, glsl.dabF],
    rays: [glsl.quad, glsl.rays], composite: [glsl.quad, glsl.composite],
    bird: [glsl.birdV, glsl.birdF], puff: [glsl.puffV, glsl.puffF], hang: [glsl.hangV, glsl.hangF],
    rain: [glsl.quad, glsl.rain], bolt: [glsl.boltV, glsl.boltF],
  } as const
  type Name = keyof typeof sources
  const wanted = (Object.keys(sources) as Name[]).filter(name =>
    name === 'hang' ? art.props : name === 'rain' || name === 'bolt' ? look.rain : true)
  const handles = wanted.map(name => [name, build(sources[name][0], sources[name][1])] as const)
  while (parallel && !gl.isContextLost() && handles.some(([, handle]) => !gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR))) {
    await new Promise(resolve => setTimeout(resolve, 16))
  }
  const programs: Partial<Record<Name, Program>> = {}
  for (const [name, handle] of handles) {
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const log = gl.getAttachedShaders(handle)?.map(shader => gl.getShaderInfoLog(shader)).join('\n')
      throw new Error(`${name}: ${gl.getProgramInfoLog(handle) ?? ''}\n${log ?? ''}`)
    }
    const at: Program['at'] = {}
    for (let i = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const info = gl.getActiveUniform(handle, i)
      if (info) at[info.name.replace('[0]', '')] = gl.getUniformLocation(handle, info.name)
    }
    programs[name] = { handle, at }
  }

  // ---- Textures.
  const texture = (filter: number, wrap: number) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    return t
  }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  const light = texture(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, art.light)
  gl.generateMipmap(gl.TEXTURE_2D)
  const shape = texture(gl.LINEAR, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, art.shape)
  const windows = texture(gl.NEAREST, gl.CLAMP_TO_EDGE)
  if (art.windows) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, art.windows)
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]))
  const props = art.props ? texture(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE) : null
  if (art.props) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, art.props)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  const noise = texture(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT)
  const grain = new Uint8Array(128 * 128 * 2)
  const speck = stream(7)
  for (let i = 0; i < grain.length; i++) grain[i] = speck() * 256
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 128, 128, 0, gl.RG, gl.UNSIGNED_BYTE, grain)
  gl.generateMipmap(gl.TEXTURE_2D)

  const target = (): Target => ({ texture: texture(gl.LINEAR, gl.CLAMP_TO_EDGE), frame: gl.createFramebuffer(), width: 0, height: 0 })
  const resize = (o: Target, width: number, height: number) => {
    const w = Math.max(2, Math.round(width)), h = Math.max(2, Math.round(height))
    if (o.width === w && o.height === h) return
    o.width = w
    o.height = h
    gl.bindTexture(gl.TEXTURE_2D, o.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.texture, 0)
  }
  const clouds = target(), sky = target(), beams = target()

  // ---- Geometry.
  const plain = gl.createVertexArray()
  const attribute = (index: number, count: number, stride: number, offset: number, divisor: number) => {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index, count, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(index, divisor)
  }
  const stage = (bytes: number) => {
    const array = gl.createVertexArray(), buffer = gl.createBuffer()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW)
    return { array, buffer }
  }
  const birdData = new Float32Array(BIRDS * 8)
  const birds = stage(birdData.byteLength)
  attribute(1, 4, 8, 0, 1)
  attribute(2, 4, 8, 4, 1)
  const wings = birdShape()
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, wings, gl.STATIC_DRAW)
  attribute(0, 3, 3, 0, 0)
  const puffData = new Float32Array(PUFFS * 12)
  const puffs = stage(puffData.byteLength)
  attribute(0, 4, 12, 0, 1)
  attribute(1, 4, 12, 4, 1)
  attribute(2, 4, 12, 8, 1)
  const bolt = stage(BOLT * 16)
  attribute(0, 4, 4, 0, 0)

  // ---- Layout, in CSS pixels.
  let width = 0, height = 0, ratio = 1, quality = 1
  let rect: Rect = [0, 0, 1, 1], moon: Rgb = [0, 0, 1]
  const fit = () => {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    const layout = look.layout(width, height, size[0] / size[1])
    rect = layout.plate
    moon = layout.moon
    // Brush strokes hide the difference above two million pixels.
    ratio = Math.min(window.devicePixelRatio || 1, options.maxRatio ?? 2, Math.sqrt(2.2e6 / (width * height))) * quality
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const coarse = Math.min(1, 460 / Math.max(width, height)), fine = Math.min(ratio, 1.5)
    resize(clouds, width * coarse, height * coarse)
    resize(sky, width * fine, height * fine)
    resize(beams, width / 5, height / 5)
  }

  let frame: Uniforms = {}
  const bind = (name: Name, own: Uniforms = {}) => {
    const { handle, at } = programs[name]!
    gl.useProgram(handle)
    for (const values of [frame, look.uniforms, own]) {
      for (const [key, value] of Object.entries(values)) {
        const spot = at[key]
        if (!spot) continue
        if (typeof value === 'number') gl.uniform1f(spot, value)
        else if (Array.isArray(value[0])) {
          const rows = value as readonly (readonly number[])[]
          gl[rows[0]!.length === 4 ? 'uniform4fv' : 'uniform3fv'](spot, rows.flat())
        } else gl[value.length === 2 ? 'uniform2fv' : value.length === 3 ? 'uniform3fv' : 'uniform4fv'](spot, value as number[])
      }
    }
    let unit = 0
    for (const [key, t] of [['uNoise', noise], ['uLight', light], ['uShape', shape], ['uWindows', windows], ['uClouds', clouds.texture],
      ['uSkyTex', sky.texture], ['uRays', beams.texture], ['uProps', props]] as const) {
      const spot = at[key]
      if (!spot) continue
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(spot, unit++)
    }
  }
  const into = (o?: Target) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, o?.frame ?? null)
    gl.viewport(0, 0, o?.width ?? canvas.width, o?.height ?? canvas.height)
  }
  const cover = () => {
    gl.bindVertexArray(plain)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  // ---- What lives in the painting.
  const place = (x: number, y: number, z: number): Spot => [
    .5 + x / (2 * lens[2] * y),
    lens[1] - (z - lens[3]) / (2 * lens[2] * y * size[1] / size[0]),
    lens[0] / y,
  ]
  const unit = (inverse: number) => rect[2] * inverse / (2 * lens[2] * lens[0])

  const chance = stream(look.seed)
  const crows = Array.from({ length: look.birds?.count ?? 0 }, () => ({
    lag: chance() * 3.4, a: chance() * TAU, b: chance() * TAU, w: .5 + chance(), size: .82 + chance() * .4, beat: chance() * TAU,
  }))
  // The flock follows a leader nobody sees, each bird a little late and off to one side.
  const flock = (t: number) => {
    const f = look.birds
    if (!f) return
    const lead = (s: number): Rgb => [
      f.centre[0] + f.reach[0] * (Math.sin(s * .21) * .72 + Math.sin(s * .097 + 1.3) * .42),
      f.centre[1] + f.reach[1] * (Math.cos(s * .21 + .3) * .8 + Math.sin(s * .13) * .3),
      f.centre[2] + f.reach[2] * (Math.sin(s * .17 + 2) * .6 + Math.sin(s * .39) * .32),
    ]
    crows.forEach((b, i) => {
      const where = (s: number): Rgb => {
        const p = lead(s - b.lag)
        return [p[0] + f.spread * Math.sin(b.a + s * .5 * b.w) * b.w, p[1] + f.spread * Math.cos(b.b + s * .43 * b.w),
          p[2] + f.spread * .42 * Math.sin(b.a * 3 + s * .74 * b.w)]
      }
      const p = where(t), q = where(t + .12), later = where(t + .5)
      const vx = (q[0] - p[0]) / .12, vy = (q[1] - p[1]) / .12, climb = (q[2] - p[2]) / .12
      const turn = Math.atan2(vx * (later[1] - q[1]) - vy * (later[0] - q[0]), 60)
      const beats = smooth(-1.2, .6, climb + Math.sin(t * .6 + b.a) * 1.1) >= .35
      const [x, y, d] = place(...p)
      birdData.set([x, y, d, f.size * b.size * unit(d), Math.atan2(vy, vx) - Math.PI / 2, -turn * 1.5,
        beats ? t * (10 + 3 * b.w) + b.beat : .12 + .1 * Math.sin(t + b.beat), 1], i * 8)
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, birds.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, birdData, 0, crows.length * 8)
    bind('bird')
    gl.bindVertexArray(birds.array)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, wings.length / 3, crows.length)
  }

  let count = 0
  const puff = ({ at, turn = 0, size: [long, wide], seed = 0, kind, ink, alpha }: Puff) => {
    if (count < PUFFS && alpha > .004) puffData.set([...at, turn, long, wide, seed, puffKind[kind], ...ink, alpha], count++ * 12)
  }
  const chimneys = plate.smoke.filter(([x, y]) => x > -.02 && x < 1.02 && y > 0).map(at => ({ at, k: chance() }))
  const smoke = (t: number, ink: Rgb) => {
    for (const { at, k } of chimneys) {
      const d = near / at[2], u = unit(d)
      for (let j = 0; j < 7; j++) {
        const raw = t / (8 + k * 3) + j / 7 + k * 5, age = raw % 1, seed = (Math.floor(raw) * .37 + j * .61 + k * 7) % 1
        const rise = age * 5.6 * (1 - age * .22), drift = age * age * 5.2 + Math.sin(age * 5 + seed * TAU + t * .25) * .38 * age
        const wide = (.22 + age * 1.35) * u
        puff({ at: [at[0] + drift * u / rect[2], at[1] - rise * u / rect[3], d + .004], turn: seed * TAU + age * 1.4,
          size: [wide * 1.25, wide], seed: seed * 9, kind: 'smoke', ink, alpha: .34 * smooth(0, .10, age) * (1 - age) ** 1.3 })
      }
    }
  }

  const hang = ({ hook, angle, cord, tile, box: [x, y, side], tint, over }: Hanging) => {
    const u = unit(hook[2]), uHook = [...hook, angle], uOver = over ? 1 : 0
    if (cord) {
      bind('hang', { uHook, uPart: [-.022 * u, 0, .044 * u, cord * u], uTile: [0, 0, 0, 0], uTint: [1, 1, 1], uOver })
      cover()
    }
    bind('hang', { uHook, uPart: [x * u, y * u, side * u, side * u], uTile: [tile * .5, 0, .5, 1], uTint: tint, uOver })
    cover()
  }

  // ---- Lightning: a line broken in half again and again, each half pushed aside.
  let now = options.from ?? 40
  const storm = look.rain ? { next: now + 2.6, at: -9, x: 0, y: 0, power: 1, vertices: 0 } : undefined
  type P2 = readonly [number, number]
  const strike = (t: number) => {
    if (!storm) return
    const g = stream((t * 1000) | 0), out: number[] = []
    const jag = (a: P2, b: P2, push: number) => {
      let line: P2[] = [a, b]
      for (let w = push; w > 1.2; w *= .52) {
        line = line.flatMap((p, i) => {
          const q = line[i + 1]
          if (!q) return [p]
          const k = (g() - .5) * 2 * w, d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
          return [p, [(p[0] + q[0]) / 2 - (q[1] - p[1]) / d * k, (p[1] + q[1]) / 2 + (q[0] - p[0]) / d * k] as const]
        })
      }
      return line
    }
    const run = (line: readonly P2[], w: number, bright: number) => {
      const sides = line.map((p, i): P2 => {
        const a = line[i - 1] ?? p, c = line[i + 1] ?? p, d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
        const k = w * (1 - .6 * i / line.length)
        return [-(c[1] - a[1]) / d * k, (c[0] - a[0]) / d * k]
      })
      for (let i = 0; i + 1 < line.length; i++) {
        const p = line[i]!, q = line[i + 1]!, s = sides[i]!, e = sides[i + 1]!, n = bright * (1 - .5 * i / line.length)
        const a = [p[0] + s[0], p[1] + s[1], 1, n], b = [p[0] - s[0], p[1] - s[1], -1, n]
        const c = [q[0] + e[0], q[1] + e[1], 1, n], d = [q[0] - e[0], q[1] - e[1], -1, n]
        out.push(...a, ...b, ...c, ...b, ...c, ...d)
      }
    }
    // In the open sky beside the menu, more often on the side away from the great tower.
    const x0 = width * (g() < .7 ? .06 + .24 * g() : .84 + .12 * g())
    const main = jag([x0, -12], [x0 + (g() - .5) * width * .22, rect[1] + rect[3] * .62], height * .075)
    run(main, height * .012, 1)
    for (let k = 0; k < 7; k++) {
      const from = main[(main.length * (.10 + .62 * g())) | 0]!, long = height * (.08 + .20 * g())
      const lean = (g() < .5 ? -1 : 1) * (.45 + .6 * g())
      const twig = jag(from, [from[0] + Math.sin(lean) * long, from[1] + Math.cos(lean) * long], long * .16)
      run(twig, height * .0065, .55)
      if (k > 3) continue
      const fork = twig[twig.length >> 1]!, bend = lean + (g() - .5) * 1.4
      run(jag(fork, [fork[0] + Math.sin(bend) * long * .5, fork[1] + Math.cos(bend) * long * .5], long * .08), height * .0045, .35)
    }
    const glow = main[main.length >> 2]!
    Object.assign(storm, { at: t, x: glow[0], y: glow[1], power: .7 + .3 * g(), next: t + 7 + 9 * g(), vertices: Math.min(out.length / 4, BOLT) })
    gl.bindBuffer(gl.ARRAY_BUFFER, bolt.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(out.slice(0, BOLT * 4)))
  }
  // Two beats, the second one longer.
  const flash = (t: number) => {
    const age = storm ? t - storm.at : -1
    if (!storm || age < 0 || age > 1.6) return 0
    return storm.power * (.75 * Math.exp(-age * 9) + smooth(.13, .17, age) * Math.exp(-Math.max(0, age - .17) * 3.4))
  }

  const dial = (): readonly (readonly number[])[] => {
    const time = options.clock ? options.clock() : new Date(), [centre, across, up] = marks[look.clock ?? ''] ?? []
    if (!time || !centre || !across || !up) return [[-9, -9, 1, 0], [0, 1, 0, 0], [0, 0, 0, 0]]
    const minutes = time.getMinutes() + time.getSeconds() / 60, hours = time.getHours() % 12 + minutes / 60
    return [[centre[0], centre[1], across[0] - centre[0], across[1] - centre[1]],
      [up[0] - centre[0], up[1] - centre[1], hours / 12 * TAU, minutes / 60 * TAU], [0, 0, 0, 0]]
  }

  // ---- One frame.
  const pointer = [0, 0] as [number, number], lean = [0, 0] as [number, number]
  const draw = (t: number) => {
    if (!width || !height) fit()
    if (!width || !height || gl.isContextLost()) return
    if (storm && t > storm.next) strike(t)
    const bright = flash(t), drift = options.still ? 0 : 1
    lean[0] = mix(lean[0], pointer[0], .05)
    lean[1] = mix(lean[1], pointer[1], .05)
    frame = {
      uRes: [width, height], uPlate: rect, uMoon: [...moon, 1], uMoonlight: 1, uTime: t, uCeiling: look.ceiling ?? .17,
      uFlash: bright, uBolt: storm ? [storm.x, storm.y, height * .28] : [0, 0, 1],
      uCam: [(Math.sin(t * .11) * .005 * drift + lean[0] * .010) * look.sway,
        (Math.sin(t * .083 + 1) * .0022 * drift + lean[1] * .005) * look.sway],
      uLens: lens, uHorizon: rect[1] + rect[3] * lens[1],
      uSwing: look.swing ? [.5 + .5 * look.swing(t), 1] : [0, 0],
    }
    gl.disable(gl.BLEND)
    into(clouds)
    bind('clouds')
    cover()
    into(sky)
    bind('heavens')
    cover()
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const strokes = Math.round(Math.min(5200, width * height / 170) * (look.strokes ?? 1))
    bind('dab', { uCount: strokes, uDrift: look.drift })
    gl.bindVertexArray(plain)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, strokes)
    gl.disable(gl.BLEND)
    into(beams)
    bind('rays')
    cover()
    into()
    bind('composite', { uDial: dial() })
    cover()
    gl.enable(gl.BLEND)
    if (storm && bright > .02) {
      bind('bolt')
      gl.bindVertexArray(bolt.array)
      gl.drawArrays(gl.TRIANGLES, 0, storm.vertices)
    }
    count = 0
    if (look.smoke) smoke(t, look.smoke)
    look.live?.({ time: t, plate, rect, place, unit, puff, hang })
    if (count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, puffs.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffData, 0, count * 12)
      bind('puff')
      gl.bindVertexArray(puffs.array)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    }
    flock(t)
    if (storm && look.rain) {
      bind('rain', { uRain: look.rain })
      cover()
    }
  }

  // ---- The clock. `running` is asked now and then, and a scene told to rest keeps its last frame.
  let loop = 0, last = 0, slow = 0, seen = 0
  const pause = () => {
    cancelAnimationFrame(loop)
    loop = 0
  }
  const play = (running: () => boolean = () => true) => {
    if (loop) return
    last = performance.now()
    const tick = (stamp: number) => {
      loop = requestAnimationFrame(tick)
      const gap = stamp - last
      if (gap < 12.5) return      // a fast screen skips frames, a 75 Hz one does not
      last = stamp
      now += Math.min(gap, 100) / 1000
      if (++seen % 8 === 0 && !running()) return pause()
      // A phone that cannot keep up gets fewer pixels, not fewer frames.
      if (seen > 20) {
        slow = slow * .94 + Math.min(gap, 100) * .06
        if (slow > 26 && quality > .5) {
          quality *= .82
          slow = 16
          seen = 0
          fit()
        }
      }
      draw(now)
    }
    loop = requestAnimationFrame(tick)
  }
  const watch = new ResizeObserver(() => {
    fit()
    draw(now)
  })
  watch.observe(canvas)
  fit()
  draw(now)
  return {
    play,
    pause,
    at: (t: number) => { now = t; draw(t) },
    point: (x: number, y: number) => { pointer[0] = x; pointer[1] = y },
    strike: () => strike(now),
    stats: () => ({ quality, ratio, slow, size: [canvas.width, canvas.height] }),
    stop: () => {
      pause()
      watch.disconnect()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

export type LiveScene = NonNullable<Awaited<ReturnType<typeof createScene>>>
