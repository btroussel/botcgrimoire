import { memo, useContext, useMemo } from 'react'

import { artUri } from '../../ui/Art'
import { VelvetColourContext, velvetArt } from '../../ui/Velvet'

export const mouthShare = 0.42

// The lip shades the pile, but a token held in the hand must pass above the drawstring.
export const BagCloth = memo(function BagCloth({ size }: { readonly size: number }) {
  const colour = useContext(VelvetColourContext)
  const cloth = useMemo(() => drape(artUri(velvetArt[colour])), [colour])
  const r = size * mouthShare
  const mouth = { position: 'absolute', inset: size / 2 - r, borderRadius: '50%', pointerEvents: 'none' } as const
  return <>
    <Cloth size={size} r={r} cloth={cloth} />
    <div aria-hidden style={{ ...mouth, background: 'radial-gradient(circle at 50% 46%, #3a0e18 0%, #22070e 45%, #100306 80%, #050102 100%)' }} />
    <div aria-hidden style={{ ...mouth, zIndex: 30, background: 'radial-gradient(circle at 50% 52%, transparent 52%, #0a020580 78%, #050102d8 94%, #000 100%)' }} />
    <Lip size={size} r={r} cloth={cloth} />
  </>
})

interface Drape { readonly velvet: string; readonly folds: string; readonly outline: readonly { readonly k: number; readonly amp: number; readonly phase: number }[] }

// Irregular folds and a wavy hem, fixed for the bag's life so the cloth never shimmers.
const drape = (velvet: string): Drape => {
  const widths = Array.from({ length: 26 }, () => ({ w: 6 + Math.random() * 12, dark: 0.18 + Math.random() * 0.25 }))
  const total = widths.reduce((sum, f) => sum + f.w, 0)
  let at = 0
  const stops = widths.flatMap(f => {
    const start = at * 360 / total, mid = (at + f.w / 2) * 360 / total, end = (at + f.w) * 360 / total
    at += f.w
    return [`#ffffff14 ${start.toFixed(1)}deg`, `rgba(0,0,0,${f.dark.toFixed(2)}) ${mid.toFixed(1)}deg`, `#ffffff10 ${end.toFixed(1)}deg`]
  })
  return {
    velvet,
    folds: `conic-gradient(from 7deg, ${stops.join(', ')})`,
    outline: Array.from({ length: 7 }, () => ({ k: 3 + Math.floor(Math.random() * 9), amp: 0.01 + Math.random() * 0.02, phase: Math.random() * Math.PI * 2 })),
  }
}

const Cloth = ({ size, r, cloth }: { readonly size: number; readonly r: number; readonly cloth: Drape }) => {
  const outer = r * 1.19, box = outer * 2.2, c = box / 2
  let hem = ''
  for (let i = 0; i <= 120; i++) {
    const th = i / 120 * Math.PI * 2
    const rr = outer * (1 + cloth.outline.reduce((sum, w) => sum + w.amp * Math.sin(w.k * th + w.phase), 0))
    hem += `${i ? 'L' : 'M'}${(c + rr * Math.cos(th)).toFixed(1)},${(c + rr * Math.sin(th)).toFixed(1)}`
  }
  return <div aria-hidden style={{ position: 'absolute', left: size / 2 - c, top: size / 2 - c, width: box, height: box, pointerEvents: 'none', filter: 'drop-shadow(0 12px 16px rgba(0,0,0,0.7))' }}>
    <div style={{ position: 'absolute', inset: 0, clipPath: `path('${hem}Z')`,
      background: `radial-gradient(circle, transparent ${r * 0.98}px, #00000060 ${r * 1.02}px, #ffffff1c ${r * 1.07}px, transparent ${r * 1.11}px, #00000040 ${outer * 0.96}px, #00000090 ${outer * 1.05}px), ${cloth.folds}, url(${cloth.velvet}) center / ${r * 1.6}px` }} />
  </div>
}

const Lip = ({ size, r, cloth }: { readonly size: number; readonly r: number; readonly cloth: Drape }) => {
  const l = r * 1.12, c = size / 2
  const ring = `radial-gradient(circle, transparent ${r * 0.93}px, #000 ${r * 0.945}px, #000 ${r * 1.03}px, transparent ${r * 1.09}px)`
  // The drawstring lies loose round the rim, its two ends trailing onto the table.
  const cr = r * 1.04, k = Math.max(3, r * 0.03), ex = c + cr * Math.cos(0.5), ey = c + cr * Math.sin(0.5)
  const ends = [
    { d: `M${ex},${ey} C${ex + r * 0.2},${ey + r * 0.1} ${ex + r * 0.12},${ey + r * 0.32} ${ex + r * 0.25},${ey + r * 0.45}`, knot: [ex + r * 0.25, ey + r * 0.45] },
    { d: `M${ex},${ey} C${ex + r * 0.08},${ey + r * 0.2} ${ex - r * 0.08},${ey + r * 0.36} ${ex + r * 0.02},${ey + r * 0.55}`, knot: [ex + r * 0.02, ey + r * 0.55] },
  ]
  const rope = (d: string) => <>
    <path d={d} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={k + 3} strokeLinecap="round" transform="translate(2 4)" />
    <path d={d} fill="none" stroke="#a9834a" strokeWidth={k} strokeLinecap="round" />
    <path d={d} fill="none" stroke="#5e4220" strokeWidth={k} strokeDasharray={`${k * 0.5} ${k * 0.9}`} opacity={0.75} />
  </>
  return <>
    <div aria-hidden style={{ position: 'absolute', left: c - l, top: c - l, width: l * 2, height: l * 2, pointerEvents: 'none', zIndex: 40,
      background: `radial-gradient(circle, transparent ${r * 0.93}px, #2a0710 ${r * 0.945}px, #ffffff30 ${r * 0.975}px, #ffffff10 ${r * 1.0}px, #00000070 ${r * 1.04}px, transparent ${r * 1.09}px), ${cloth.folds}, url(${cloth.velvet}) center / ${r * 1.6}px`,
      maskImage: ring, WebkitMaskImage: ring }} />
    <svg aria-hidden width={size} height={size} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 40 }}>
      {rope(`M${c + cr},${c} A${cr},${cr} 0 1 1 ${c + cr - 0.01},${c - 0.5}`)}
      {ends.map(({ d }) => <g key={d}>{rope(d)}</g>)}
      {ends.map(({ knot: [x, y] }) => <circle key={`${x},${y}`} cx={x} cy={y} r={k * 1.15} fill="#8a6a38" stroke="#4a3418" strokeWidth={1.5} />)}
    </svg>
  </>
}
