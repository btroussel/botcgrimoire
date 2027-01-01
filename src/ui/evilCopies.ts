// Cache and subscription for generated evil copies of good-only homebrew icons.
// Kept separate from evilTint.ts so the 21 KB colour lookup table loads only when an evil copy
// is actually requested in the browser.
const maxCopies = 64
const maxEdge = 288

// The evil copies, by the good image's address: the copy, or null when the image would not draw.
const made = new Map<string, { readonly uri: string } | null>()
const making = new Set<string>()
const listeners = new Set<() => void>()
let version = 0

const storeCopy = (uri: string, value: { readonly uri: string } | null) => {
  if (made.has(uri)) made.delete(uri)
  else if (made.size >= maxCopies) {
    const oldest = made.keys().next().value
    if (oldest !== undefined) made.delete(oldest)
  }
  made.set(uri, value)
}

const make = async (uri: string): Promise<string> => {
  const [{ tintEvil }, image] = await Promise.all([
    import('./evilTint'),
    new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.src = uri
      el.decode().then(() => resolve(el), reject)
    }),
  ])
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight, 1))
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('no canvas')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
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
  if (done !== undefined) {
    made.delete(uri)
    made.set(uri, done)
    return done ?? undefined
  }
  if (typeof document === 'undefined' || making.has(uri)) return undefined
  making.add(uri)
  make(uri).then((copy) => storeCopy(uri, { uri: copy }), () => storeCopy(uri, null)).finally(() => {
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
