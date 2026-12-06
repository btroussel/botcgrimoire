// A homebrew character often carries only its good icon, blue like the official ones, and a
// script cannot be asked to draw the evil one. When such a character is evil, the board draws an
// evil copy made here: the blue pixels go through a colour table learned from the official good
// and evil pairs (tools/fit-evil-tint.mjs), and every other colour stays as drawn. The table alone
// would also redden gold, green or skin, which the official art never shows it, so its result is
// blended in by how blue each pixel is. A copy is made once per image, on a canvas, offline, and
// never saved: the script keeps exactly the icons its author gave it.
import { evilTintSize as N, evilTintTable } from './evilTintTable'

let table: Uint8Array | undefined
const lookup = (): Uint8Array => (table ??= Uint8Array.from(atob(evilTintTable), (c) => c.charCodeAt(0)))

// How blue a colour is, 0 to 1: a hue near the official blue (150 to 260 degrees, soft at the
// edges), and a little colour at all, so near-greys and whites stay as they are.
export const blueness = (r: number, g: number, b: number): number => {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range === 0) return 0
  const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
  const off = Math.abs(((sector * 60 - 205 + 540) % 360) - 180)
  const hue = Math.min(1, Math.max(0, (55 - off) / 20))
  const colour = Math.min(1, Math.max(0, (range / max - 0.03) / 0.12))
  return hue * colour
}

// RGBA pixels, 0 to 255, turned evil in place.
export const tintEvil = (data: Uint8ClampedArray): Uint8ClampedArray => {
  const lut = lookup()
  const at = [0, 0, 0]
  const part = [0, 0, 0]
  const out = [0, 0, 0]
  for (let p = 0; p < data.length; p += 4) {
    if (data[p + 3] === 0) continue
    const w = blueness(data[p]!, data[p + 1]!, data[p + 2]!)
    if (w === 0) continue
    for (let c = 0; c < 3; c++) {
      const v = (data[p + c]! / 255) * (N - 1)
      at[c] = Math.min(N - 2, Math.floor(v))
      part[c] = v - at[c]!
    }
    out[0] = out[1] = out[2] = 0
    for (let corner = 0; corner < 8; corner++) {
      const dr = (corner >> 2) & 1, dg = (corner >> 1) & 1, db = corner & 1
      const k = (dr ? part[0]! : 1 - part[0]!) * (dg ? part[1]! : 1 - part[1]!) * (db ? part[2]! : 1 - part[2]!)
      const i = (((at[0]! + dr) * N + at[1]! + dg) * N + at[2]! + db) * 3
      out[0] += k * lut[i]!
      out[1] += k * lut[i + 1]!
      out[2] += k * lut[i + 2]!
    }
    for (let c = 0; c < 3; c++) data[p + c] = data[p + c]! * (1 - w) + out[c]! * w
  }
  return data
}

// The evil copies, by the good image's address: the copy, or null when the image would not draw.
const made = new Map<string, { readonly uri: string } | null>()
const making = new Set<string>()
const listeners = new Set<() => void>()
let version = 0

const make = async (uri: string): Promise<string> => {
  const image = new Image()
  image.src = uri
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('no canvas')
  context.drawImage(image, 0, 0)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  tintEvil(pixels.data)
  context.putImageData(pixels, 0, 0)
  const webp = canvas.toDataURL('image/webp', 0.9)
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
}

// The evil copy of a good icon, or nothing while it is being made; asking starts it. The same
// object comes back every time, so a drawn icon can tell a new image from the same one.
export const evilCopy = (uri: string): { readonly uri: string } | undefined => {
  const done = made.get(uri)
  if (done !== undefined) return done ?? undefined
  if (typeof document === 'undefined' || making.has(uri)) return undefined
  making.add(uri)
  make(uri).then((copy) => made.set(uri, { uri: copy }), () => made.set(uri, null)).finally(() => {
    making.delete(uri)
    version++
    listeners.forEach((listener) => listener())
  })
  return undefined
}

export const subscribeEvilCopies = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const evilCopiesVersion = (): number => version
