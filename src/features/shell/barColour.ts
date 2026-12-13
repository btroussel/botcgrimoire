// The phone's own bars take the page's theme colour. A page that runs under them, as on iPhone,
// dims them with any shade it lays over the board; a phone that paints them itself, as Android
// does, would leave them at full brightness above a dimmed page. So while a shade is open the
// theme colour is the cloth seen through it, and it returns to the cloth when the shade goes.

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
export const throughShades = (felt: string, shades: readonly string[]): string => {
  const base = parse(felt)
  if (!base) return felt
  let out: Rgb = [base[0], base[1], base[2]]
  for (const shade of shades) {
    const s = parse(shade)
    if (!s) continue
    const a = s[3]
    out = [out[0] * (1 - a) + s[0] * a, out[1] * (1 - a) + s[1] * a, out[2] * (1 - a) + s[2] * a]
  }
  return hex(out)
}

// Watches the page for shades opening and closing, and keeps the theme colour in step. Returns
// the way to stop. A frame's worth of changes is read once.
export const followShades = (felt: string): (() => void) => {
  const meta = document.querySelector('meta[name=theme-color]')
  if (!meta) return () => undefined
  let frame = 0
  let shown = ''
  const update = () => {
    frame = 0
    const shades = [...document.querySelectorAll<HTMLElement>('[data-shade]:not([data-closing="true"])')]
      .map((shade) => getComputedStyle(shade).backgroundColor)
    const colour = throughShades(felt, shades)
    if (colour !== shown) meta.setAttribute('content', (shown = colour))
  }
  const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(update) })
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-shade', 'data-closing'] })
  update()
  return () => {
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
  }
}
