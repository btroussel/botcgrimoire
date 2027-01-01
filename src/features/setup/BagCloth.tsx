import { memo, useContext, useImperativeHandle, useRef } from 'react'
import type { Ref } from 'react'

import { artUri } from '../../ui/Art'
import { VelvetColourContext } from '../../ui/Velvet'
import { mouthShare } from './bagPile'

const velvet = artUri(require('../../../assets/art/velvet/bag.webp'))
const cord = artUri(require('../../../assets/art/velvet/drawstring.webp'))
const tint = {
  burgundy: 'none',
  forest: 'hue-rotate(184deg) saturate(.62) brightness(1.35)',
  midnight: 'hue-rotate(230deg) saturate(.5) brightness(1.4)',
}

// Both drawings share a square. The opening sits just above its centre.
const side = 1000, cx = 500, cy = 490, radius = 350, reach = 184
const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const

// Keep the original pixels for every pull. Only repaint a small patch of the rim, so
// dragging back and forth never smudges the braid or stretches the other side of the bag.
// Match the canvas backing store to the displayed bag so phones do not hold two 1000px bitmaps.
const layer = (image: HTMLImageElement, canvas: HTMLCanvasElement, resolution: number) => {
  const ctx = canvas.getContext('2d')
  if (!ctx || !image.naturalWidth) return
  ctx.drawImage(image, 0, 0, resolution, resolution)
  // Browsers that block canvas reads can still show the static bag and let players draw.
  let original: ImageData
  try { original = ctx.getImageData(0, 0, resolution, resolution) } catch { return }
  const k = resolution / side
  const rcx = cx * k, rcy = cy * k, arm = 380 * k
  const rReach = Math.round(reach * k), width = 2 * rReach
  const pixels = new Uint32Array(original.data.buffer)
  const patch = ctx.createImageData(width, width)
  const out = new Uint32Array(patch.data.buffer)
  let left = 0, top = 0
  return (nx: number, ny: number, pull: number) => {
    if (!canvas.hidden) ctx.putImageData(original, 0, 0, left, top, width, width)
    if (image.hidden !== !!pull) {
      canvas.hidden = !pull
      image.hidden = !!pull
    }
    if (!pull) return
    left = Math.round(rcx + arm * nx) - rReach
    top = Math.round(rcy + arm * ny) - rReach
    const pullScaled = pull * k
    const max = resolution - 1
    const right = Math.min(width, resolution - left), bottom = Math.min(width, resolution - top)
    for (let v = Math.max(0, -top); v < bottom; v++) {
      const row = 1 - ((v - rReach) / rReach) ** 2
      const outRow = v * width
      const srcY = top + v
      for (let u = Math.max(0, -left); u < right; u++) {
        const f = row - ((u - rReach) / rReach) ** 2
        if (f <= 0) {
          out[outRow + u] = pixels[srcY * resolution + (left + u)]!
          continue
        }
        const shift = pullScaled * f * f * f
        const x = Math.max(0, Math.min(max, left + u - Math.round(nx * shift)))
        const y = Math.max(0, Math.min(max, srcY - Math.round(ny * shift)))
        out[outRow + u] = pixels[y * resolution + x]!
      }
    }
    ctx.putImageData(patch, left, top)
  }
}

export type Tug = (x: number, y: number) => boolean

export const BagCloth = memo(function BagCloth({ size, tug }: { readonly size: number; readonly tug?: Ref<Tug> }) {
  const colour = useContext(VelvetColourContext)
  const scale = size * mouthShare / radius
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1
  const resolution = Math.min(side, Math.max(360, Math.ceil((side * scale * dpr) / 20) * 20))
  const fabric = useRef<HTMLImageElement>(null)
  const braid = useRef<HTMLImageElement>(null)
  const clothCanvas = useRef<HTMLCanvasElement>(null)
  const cordCanvas = useRef<HTMLCanvasElement>(null)

  // The pile's animation loop passes the held token's position in radii. Follow the
  // token as it meets the lip, then let the velvet settle if the player slides back.
  useImperativeHandle(tug, () => {
    let layers: ReturnType<typeof layer>[] | undefined
    let pull = 0, nx = 0, ny = 0
    return (x, y) => {
      const distance = Math.hypot(x, y)
      const target = distance > 0.55 ? 26 * Math.exp(-(((distance - 1.08) / 0.31) ** 2)) : 0
      if (target === pull && (!target || (nx === x / distance && ny === y / distance))) return false
      if (target) {
        nx = x / distance
        ny = y / distance
        if (!layers && fabric.current?.naturalWidth && braid.current?.naturalWidth) {
          layers = [layer(fabric.current, clothCanvas.current!, resolution), layer(braid.current, cordCanvas.current!, resolution)]
        }
      }
      pull += (target - pull) * 0.38
      if (Math.abs(pull - target) < 0.2) pull = target
      layers?.forEach(paint => paint?.(nx, ny, pull))
      return pull !== target
    }
  }, [resolution])

  const dye = { ...fill, filter: tint[colour] }
  return <div aria-hidden style={{ position: 'absolute', left: size / 2 - cx * scale, top: size / 2 - cy * scale,
    width: side * scale, height: side * scale, pointerEvents: 'none',
    filter: 'drop-shadow(0 10px 8px #0f000c85) drop-shadow(0 3px 2px #0f000c80)' }}>
    <img ref={fabric} alt="" draggable={false} src={velvet} style={dye} />
    {tug ? <canvas hidden ref={clothCanvas} width={resolution} height={resolution} style={dye} /> : null}
    <img ref={braid} alt="" draggable={false} src={cord} style={fill} />
    {tug ? <canvas hidden ref={cordCanvas} width={resolution} height={resolution} style={fill} /> : null}
  </div>
})
