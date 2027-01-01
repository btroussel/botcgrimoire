// The phone's own bars take the page's theme colour. A page that runs under them, as on iPhone,
// dims them with any shade it lays over the board; a phone that paints them itself, as Android
// does, would leave them at full brightness above a dimmed page. So while a shade is open the
// theme colour is the cloth seen through it, and it returns to the cloth when the shade goes.

// The installed app on Android ends above a bar that Chrome paints with the manifest's theme
// colour, read once when the app is installed, so it cannot follow the chosen theme or the page's
// own theme colour. A browser tab there takes the page's background for it, and an iPhone lets
// the page run under its home indicator. The manifest names this near-black, the night every
// theme's foot sinks into there, dark enough that a shade over the page leaves no seam.
export const phoneBar = '#0c0a10'
export const keepsOneBar = (userAgent: string, installed: boolean): boolean => installed && /Android/.test(userAgent)

type Rgb = readonly [number, number, number]

const parse = (colour: string): readonly [number, number, number, number] | undefined => {
  const digits = /^#([0-9a-f]{6})$/i.exec(colour.trim())?.[1]
  if (digits) {
    const n = Number.parseInt(digits, 16)
    return [n >> 16, (n >> 8) & 255, n & 255, 1]
  }
  const parts = /^rgba?\(([^)]+)\)$/.exec(colour.trim())?.[1]?.split(/[\s,/]+/).filter(Boolean).map(Number)
  const [r, g, b, a = 1] = parts ?? []
  if (r === undefined || g === undefined || b === undefined || [r, g, b, a].some(Number.isNaN)) return undefined
  return [r, g, b, a]
}

const hex = ([r, g, b]: Rgb) => `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

// The cloth seen through each open shade in turn, from the bottom one up.
export const throughShades = (felt: string, shades: readonly { colour: string; opacity: number }[]): string => {
  const base = parse(felt)
  if (!base) return felt
  let out: Rgb = [base[0], base[1], base[2]]
  for (const shade of shades) {
    const s = parse(shade.colour)
    if (!s) continue
    const a = s[3] * shade.opacity
    out = [out[0] * (1 - a) + s[0] * a, out[1] * (1 - a) + s[1] * a, out[2] * (1 - a) + s[2] * a]
  }
  return hex(out)
}

const hasShade = (node: Node): boolean =>
  node instanceof Element && (node.hasAttribute('data-shade') || (node.childElementCount > 0 && node.querySelector('[data-shade]') !== null))

const affectsShades = (records: readonly MutationRecord[]): boolean => {
  for (const record of records) {
    if (record.type === 'attributes') {
      if (record.attributeName === 'data-shade' || (record.target instanceof Element && record.target.hasAttribute('data-shade'))) return true
    } else {
      for (const node of record.addedNodes) if (hasShade(node)) return true
      for (const node of record.removedNodes) if (hasShade(node)) return true
    }
  }
  return false
}

// Watches the page for shades opening and closing, and keeps the theme colour in step. Returns
// the way to stop. A frame's worth of changes is read once, and mutations unrelated to shades are
// ignored before scheduling work.
export const followShades = (felt: string): (() => void) => {
  const meta = document.querySelector('meta[name=theme-color]')
  if (!meta) return () => undefined
  let frame = 0
  let shown = ''
  let layers: NodeListOf<HTMLElement> | undefined
  const update = () => {
    frame = 0
    layers ??= document.querySelectorAll<HTMLElement>('[data-shade]')
    const shades = []
    for (const layer of layers) {
      const style = getComputedStyle(layer)
      // The tour's shadow and the native dialog's backdrop supply their own colour.
      shades.push({ colour: layer.dataset.shade || style.backgroundColor, opacity: Number(style.opacity) })
      // Only a fading shade needs another frame. Scenery can keep moving indefinitely.
      if (!frame && layer.getAnimations().some(run => run.playState === 'running')) frame = requestAnimationFrame(update)
    }
    const colour = throughShades(felt, shades)
    if (colour !== shown) meta.setAttribute('content', (shown = colour))
  }
  const observer = new MutationObserver((records) => {
    if (!affectsShades(records)) return
    layers = undefined
    if (!frame) frame = requestAnimationFrame(update)
  })
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-shade', 'data-closing', 'open'] })
  update()
  return () => {
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
  }
}
