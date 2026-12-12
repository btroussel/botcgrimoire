import { memo, useContext, useId } from 'react'

import { artUri } from '../../ui/Art'
import { VelvetColourContext, velvetArt } from '../../ui/Velvet'

// The drawing and the pile share the same centre. The cord and tassels hang in the
// bottom right corner, outside the playable circle.
export const mouthShare = 0.365
const folds = [0, 11, 34, 52, 65, 92, 102, 120, 139, 151, 174, 197, 210, 230, 245, 270, 282, 304, 325, 337]
const satin = { burgundy: '#9e0d2c', forest: '#14624e', plum: '#702769', midnight: '#21497a' }
const point = (angle: number, radius: number) => {
  const a = angle * Math.PI / 180
  return `${(Math.cos(a) * radius).toFixed(2)} ${(Math.sin(a) * radius).toFixed(2)}`
}

// The seam follows the gathers. The outside edge has more slack than the piping inside.
const seam = (radius: number, slack: number) => {
  let d = `M${point(0, radius)}`
  folds.forEach((start, i) => {
    const end = folds[i + 1] ?? 360, span = end - start
    const r = radius + slack * (1 + 0.33 * Math.sin(i * 5))
    d += ` C${point(start + span * 0.05, r)} ${point(end - span * 0.4, r + 7)} ${point(end, radius)}`
  })
  return d + 'Z'
}
const outside = seam(173, 21)
const inside = seam(141, 8)
const piping = seam(146, 10)
const braid = seam(163, 5)

// Each piece of cloth starts in the shadow of one pleat and ends under the next.
const panels = folds.map((start, i) => {
  const arc = (folds[i + 1] ?? 360) - start
  const twist = 6 * Math.cos(i * 8)
  return {
    start,
    path: `M132 0 Q168 ${twist - 11} 205 0 L${point(arc / 2, 210)} ${point(arc, 205)}
      Q${point(arc - 2, 172)} ${point(arc, 132)} Z`,
  }
})

export const BagCloth = memo(function BagCloth() {
  const id = useId()
  const colour = useContext(VelvetColourContext)
  const ref = (name: string) => `url(#${id}-${name})`
  return <svg aria-hidden viewBox="-200 -200 400 400" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%',
    pointerEvents: 'none', overflow: 'visible', filter: 'drop-shadow(1px 5px 3px #10030bd6) drop-shadow(3px 10px 12px #10030b99)' }}>
    <defs>
      <clipPath id={`${id}-hem`}><path d={outside} /></clipPath>
      <linearGradient id={`${id}-fold`} x1=".2" x2=".05" y1="0" y2="1">
        <stop stopColor="#0d0108" stopOpacity=".94" />
        <stop offset=".14" stopColor="#10000a" stopOpacity=".72" />
        <stop offset=".27" stopColor={satin[colour]} stopOpacity=".2" />
        <stop offset=".35" stopColor="#ffded2" stopOpacity=".45" />
        <stop offset=".49" stopColor={satin[colour]} stopOpacity=".35" />
        <stop offset=".71" stopColor="#050009" stopOpacity=".77" />
        <stop offset=".86" stopColor="#170012" stopOpacity=".96" />
        <stop offset="1" stopColor="#130010" stopOpacity=".3" />
      </linearGradient>
      <radialGradient id={`${id}-roll`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="196">
        <stop offset=".7" stopColor="#09020c" />
        <stop offset=".761" stopColor="#090008" stopOpacity=".58" />
        <stop offset=".797" stopColor="#ffd4cc" stopOpacity=".2" />
        <stop offset=".86" stopColor="#090010" stopOpacity=".45" />
        <stop offset=".92" stopColor={satin[colour]} stopOpacity="0" />
        <stop offset=".98" stopColor="#11000a" stopOpacity=".78" />
      </radialGradient>
      <radialGradient id={`${id}-lining`} cx=".53" cy=".56" r=".55">
        <stop stopColor="#190314" stopOpacity=".28" />
        <stop offset=".57" stopColor="#10010d" stopOpacity=".51" />
        <stop offset=".8" stopColor="#080007" stopOpacity=".81" />
        <stop offset=".98" stopColor="#060008" stopOpacity=".97" />
      </radialGradient>
      <linearGradient id={`${id}-brass`} x2=".95" y2=".38">
        <stop stopColor="#6d3615" /><stop offset=".2" stopColor="#d59843" />
        <stop offset=".39" stopColor="#ffeba5" /><stop offset=".63" stopColor="#ba772e" />
        <stop offset=".84" stopColor="#834212" /><stop offset="1" stopColor="#e9b05d" />
      </linearGradient>
      <g id={`${id}-tassel`}>
        <path d="M-5 10 Q-4 23 -12 39 Q0 44 12 39 Q4 23 5 10" fill={ref('brass')} stroke="#4a210f" />
        {[-3, -2, -1, 0, 1, 2, 3].map(n => <path key={n} d={`M${n * 1.25} 14 Q${n * 1.4} 27 ${n * 3.4} 40`}
          fill="none" stroke={n % 2 ? '#522406' : '#ffdc89'} opacity=".65" />)}
        <rect x="-7" y="0" width="14" height="16" rx="4" fill={ref('brass')} stroke="#512208" />
        <path d="M-7 4h14 M-7 12h14 m-14 2h14" stroke="#572813" />
        <path d="M0 5 2 8 0 11 -2 8Z" fill="#632408" />
      </g>
    </defs>
    <g clipPath={ref('hem')}>
      <path d={outside} fill={satin[colour]} />
      <image href={artUri(velvetArt[colour])} x="-200" y="-200" width="400" height="400" preserveAspectRatio="xMidYMid slice"
        style={{ mixBlendMode: 'soft-light', opacity: .85 }} />
      {panels.map(({ start, path }) => <path key={start} transform={`rotate(${start})`}
        d={path} fill={ref('fold')} />)}
      <path d={outside} fill={ref('roll')} />
      <path d={inside} fill={ref('lining')} stroke="#1b0413" strokeWidth="6" />
    </g>
    <path d={piping} fill="none" stroke={ref('brass')} strokeWidth="2" />
    <path d={piping} fill="none" stroke="#ffe0a2" strokeWidth="1.25" strokeDasharray="2 3" />
    <path d={outside} fill="none" stroke={satin[colour]} strokeOpacity=".45" strokeWidth="1.2" />
    {folds.filter((_, n) => n % 2 === 0).map(angle => <circle key={angle} transform={`rotate(${angle})`}
      cx="163" cy="0" r="7" stroke={ref('brass')} strokeWidth="2.5" fill="#18030b" />)}
    <g fill="none" strokeLinecap="round">
      {[braid, 'M139 87 C225 82 194 147 155 150', 'M140 85 C183 136 101 117 103 151'].map(d => <g key={d}>
        <path d={d} stroke="#100107" strokeWidth="10" transform="translate(0 3)" opacity=".7" />
        <path d={d} stroke="#4c2413" strokeWidth="8" />
        <path d={d} stroke={ref('brass')} strokeWidth="6" />
        <path d={d} stroke="#623515" strokeWidth="5.6" strokeDasharray="0.9 3.6" strokeLinecap="butt" />
        <path d={d} stroke={ref('brass')} strokeWidth="3.8" strokeDasharray=".6 3.9" strokeDashoffset="-.9" />
        <path d={d} stroke="#fff1b1" strokeWidth="1.6" strokeDasharray="1.4 3.1" transform="translate(-1 -1)" opacity=".8" />
      </g>)}
    </g>
    <use href={`#${id}-tassel`} transform="translate(156 150) rotate(52)" />
    <use href={`#${id}-tassel`} transform="translate(103 150) rotate(12)" />
    <g transform="translate(139 86) rotate(30)">
      <rect x="-10" y="-9" width="20" height="18" rx="6" fill={ref('brass')} stroke="#3b1a09" strokeWidth="2" />
      <path d="M-6 -9V9 M6 -9V9" stroke="#6b3910" strokeWidth="1.5" />
    </g>
  </svg>
})
