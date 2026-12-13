import { memo } from 'react'

import type { ArtSource } from './Art'
import { artUri } from './Art'
import { ClockHand, Flock } from './Scenery'

const panoramas: Record<'clocktower' | 'rooftops', ArtSource> = {
  clocktower: require('../../assets/art/village/clocktower.svg'),
  rooftops: require('../../assets/art/village/rooftops.svg'),
}

export const villageArt = (name: keyof typeof panoramas) => {
  const image = panoramas[name]
  return typeof image === 'string' ? image : artUri(image)
}

// The centre of each panorama is a phone wide. Show more of the street on wide screens
// without stretching the clock or cropping its tower.
export const Village = memo(function Village({ cover = false }: { readonly cover?: boolean }) {
  return <span className="village-panorama" style={{ backgroundImage: `url("${villageArt(cover ? 'clocktower' : 'rooftops')}")` }}>
    <VillageMotion view={cover ? 'cover' : 'header'} />
  </span>
})

// The overlay spans the middle 390 units of each drawing. The board has 50 extra
// units of sky above the same chimneys and its clock stands 12 units further left.
const unit = (value: number) => `${value * 100 / 390}cqw`

interface Detail {
  readonly x: number
  readonly y: number
  readonly size: number
  readonly delay: number
}

const Smoke = ({ x, y, size, delay }: Detail) => (
  <span className="village-smoke" style={{ left: unit(x - size / 2), top: unit(y - size), width: unit(size) }}>
    <svg viewBox="-15 -30 30 30" fill="#ffcfaa" opacity=".2">
      <path d="M-2 0C-6-10 10-10 7-19Q13-13 4-7Q0-3 2 0Z" />
    </svg>
    {[delay, delay - 3].map(offset => (
      <svg key={offset} className="village-wisp" viewBox="-15 -30 30 30" fill="#ffcfaa" opacity="0"
        style={{ animationDelay: `${offset}s`, transformOrigin: 'bottom' }}>
        <path d="M-1 0C-7-11 11-10 6-20Q3-25 12-29C3-21 22-18 7-9Q-1-5-1 0Z" />
      </svg>
    ))}
  </span>
)

const Light = ({ x, y, size, delay }: Detail) => (
  <span className="village-light" style={{ left: unit(x), top: unit(y), width: unit(size), animationDelay: `${delay}s` }} />
)

const RoofCat = ({ y }: { readonly y: number }) => (
  <span className="roof-cat" style={{ left: unit(3), top: unit(y - 12), width: unit(20) }}>
    <svg viewBox="-16 -12 20 20" fill="#2a0f1d">
      <path d="M-5 0Q-6-4-3-7l-.5-5L-1-10h2l2-2v5l-1 1Q4-2 2 0Z" />
    </svg>
    <svg className="cat-tail" viewBox="-16 -12 20 20" fill="none">
      <path d="M-4-2C-10-3-10 6-14 3q-2-2 0-3" stroke="#2a0f1d" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  </span>
)

export function VillageMotion({ view }: { readonly view: 'cover' | 'header' | 'board' }) {
  const header = view === 'header'
  const board = view === 'board'
  const offset = board ? 50 : 0
  return (
    <span className={'village-motion village-' + view}>
      <style href="village-motion" precedence="default">{motionCss}</style>
      <Smoke x={77.5} y={header ? 93 : 142 + offset} size={header ? 15 : 26} delay={-1} />
      <Smoke x={header ? 302.5 : 372} y={header ? 93 : 142 + offset} size={header ? 15 : 26} delay={-2.5} />
      <Flock className={board ? 'board-flock' : 'village-flight'} />
      {!board && <Flock className="village-flight village-far" />}
      <ClockHand />
      {header ? <>
        <Light x={159} y={93} size={16} delay={-3} />
        <Light x={231} y={93} size={16} delay={-1} />
        <svg className="village-ripple" viewBox="180 120 40 14" fill="#ffb670"
          style={{ position: 'absolute', left: unit(180), top: unit(120), width: unit(40) }}>
          <path d="m184 125 15-1 8 1Zm10 5 20-1-11 1.5Zm-10 4 12-.5-9 1.5Z" />
        </svg>
      </> : <>
        <RoofCat y={137 + offset} />
        <Light x={58} y={191 + offset} size={board ? 29 : 19} delay={-3} />
        <Light x={348} y={195 + offset} size={16} delay={-1} />
        <Light x={45} y={134 + offset} size={24} delay={-4} />
        <Light x={299} y={206 + offset} size={19} delay={-6} />
      </>}
    </span>
  )
}

const motionCss = `
.village-panorama { position: absolute; inset: 0; background: center bottom / auto 100% repeat-x; }
.village-motion { position: absolute; left: 50%; translate: -50% 0; bottom: 0; container-type: inline-size; }
.village-cover { height: 100%; aspect-ratio: 390 / 266; }
.village-header { height: 100%; aspect-ratio: 390 / 158; }
.village-board { width: min(100%, 43cqh * 390 / 370); aspect-ratio: 390 / 370; }
.village-cover .clock-hand { left: ${unit(340)}; top: ${unit(117)}; width: ${unit(25)}; }
.village-header .clock-hand { left: ${unit(331)}; top: ${unit(99)}; width: ${unit(16)}; }
.village-board .clock-hand { left: ${unit(328)}; top: ${unit(167)}; width: ${unit(25)}; }
.roof-cat, .village-smoke { position: absolute; }
.village-smoke { transform: scaleX(-1); }
.roof-cat svg, .village-smoke svg { position: absolute; top: 0; left: 0; width: 100%; }
.cat-tail { transform-origin: 60% 50%; overflow: visible; }
.village-light {
  position: absolute; translate: -50% -50%; aspect-ratio: 1;
  background: radial-gradient(#ffe69e, #ffab5e55 23%, #ff954600 70%);
}
.village-flight, .board-flock { width: 14%; left: 11%; top: 18%; }
.village-header .village-flight { top: 46%; }
.village-far { left: 76%; scale: -.7 .7; }
@media (prefers-reduced-motion: no-preference) {
  .cat-tail { animation: tail-flick 8s -4s ease-in-out infinite; }
  .village-flight { animation: village-cross 17s -3.4s linear infinite; }
  .village-far { animation-duration: 24s; animation-delay: -4.4s; }
  .village-wisp { animation: village-rise 6s linear infinite; }
  .village-light { animation: village-glow 4.7s ease-in-out infinite alternate; }
  .village-ripple { animation: village-water 3.2s ease-in-out infinite alternate; }
  .board-flock { animation: village-cross 28s -6s linear infinite; }
  .village-board .village-wisp { animation-duration: 9s; }
  .village-board .village-light { animation-duration: 7s; }
}
@keyframes tail-flick {
  0%, 32%, 76%, 100% { transform: rotate(0); }
  46% { transform: rotate(45deg); }
  56% { transform: rotate(16deg); }
  63% { transform: rotate(29deg); }
}
@keyframes village-cross {
  0% { transform: translate(-225%, 30%); opacity: 0; }
  9% { opacity: 1; }
  24% { transform: translate(0, -20%); }
  44% { transform: translate(200%, 45%); }
  63% { transform: translate(385%, -57%); }
  84% { opacity: 1; }
  100% { transform: translate(725%, 66%); opacity: 0; }
}
@keyframes village-rise {
  0% { transform: translate(0, 0) scale(.33); opacity: 0; }
  23% { transform: translate(3%, -13%) scale(.65); opacity: .46; }
  57% { transform: translate(20%, -43%) scale(1); opacity: .23; }
  100% { transform: translate(83%, -90%) scale(1.45); opacity: 0; }
}
@keyframes village-glow {
  0%, 15% { opacity: .08; }
  48% { opacity: .88; }
  58% { opacity: .55; }
  100% { opacity: .95; }
}
@keyframes village-water {
  from { transform: translateX(-15%); opacity: .25; }
  to { transform: translateX(10%); opacity: .92; }
}
`
