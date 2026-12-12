import { useIsFocused } from 'expo-router'
import { memo, useContext } from 'react'

import type { BoardColour } from '../content'
import type { ArtSource } from './Art'
import { artUri } from './Art'
import { VelvetColourContext } from './Velvet'

const panoramas: Record<'clocktower' | 'rooftops', ArtSource> = {
  clocktower: require('../../assets/art/village/clocktower.svg'),
  rooftops: require('../../assets/art/village/rooftops.svg'),
}

// Only the sky and buildings follow the cloth. Never tint the tokens, their blue and red
// tell the two sides apart.
export const sceneTint: Record<BoardColour, string> = {
  burgundy: 'none',
  forest: 'hue-rotate(133deg) saturate(.62)',
  plum: 'hue-rotate(-48deg) saturate(.85)',
  midnight: 'hue-rotate(-117deg) saturate(.75)',
}

// The centre of each panorama is a phone wide. Show more of the street on wide screens
// without stretching the clock or cropping its tower.
export const Village = memo(function Village({ cover = false }: { readonly cover?: boolean }) {
  const focused = useIsFocused()
  const image = cover ? panoramas.clocktower : panoramas.rooftops
  const colour = useContext(VelvetColourContext)
  return <div aria-hidden className={cover ? 'home-village' : undefined} style={{
    position: 'absolute', inset: cover ? 'auto 0 -24px' : 0, overflow: 'hidden', pointerEvents: 'none', filter: sceneTint[colour],
    backgroundImage: `url("${typeof image === 'string' ? image : artUri(image)}")`,
    backgroundPosition: 'center bottom', backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x',
  }}>
    <VillageMotionStyles />
    {focused && <VillageMotion cover={cover} />}
  </div>
})

// The overlay spans the middle 390 units of either drawing. Moving each small SVG as a
// whole avoids the layout and paint on every frame that moving its paths would cause.
const unit = (value: number) => `${value * 100 / 390}cqw`

interface Detail {
  readonly x: number
  readonly y: number
  readonly size: number
  readonly delay: number
}

export const Bird = ({ x, y, size, delay }: Detail) => (
  <div style={{ position: 'absolute', left: unit(x - size / 2), top: unit(y - size / 3), width: unit(size) }}>
    <svg viewBox="-12 -8 24 16" fill="#270f1a">
      <path d="M-3 .8 0-.8Q1.5-2 3-.8L5 0 2 .3 0 1.4Z" />
    </svg>
    <svg className="village-wings" viewBox="-12 -8 24 16" fill="#270f1a" style={{ animationDelay: `${delay}s` }}>
      <path d="M0 1Q-5-3-11-3Q-7-5-4-3L0-1Q4-8 11-7Q5-5 1 1Z" />
    </svg>
  </div>
)

export const Smoke = ({ x, y, size, delay }: Detail) => (
  <div style={{ position: 'absolute', left: unit(x - size / 2), top: unit(y - size), width: unit(size), transform: 'scaleX(-1)' }}>
    <svg viewBox="-15 -30 30 30" fill="#ffcfaa" opacity=".2">
      <path d="M-2 0C-6-10 10-10 7-19Q13-13 4-7Q0-3 2 0Z" />
    </svg>
    {[delay, delay - 3].map(offset => (
      <svg key={offset} className="village-wisp" viewBox="-15 -30 30 30" fill="#ffcfaa" opacity="0"
        style={{ animationDelay: `${offset}s`, transformOrigin: 'bottom' }}>
        <path d="M-1 0C-7-11 11-10 6-20Q3-25 12-29C3-21 22-18 7-9Q-1-5-1 0Z" />
      </svg>
    ))}
  </div>
)

export const Light = ({ x, y, size, delay }: Detail) => (
  <div className="village-light" style={{ position: 'absolute', left: unit(x - size / 2), top: unit(y - size / 2),
    width: unit(size), height: unit(size), animationDelay: `${delay}s`,
    background: 'radial-gradient(#ffe69e, #ffab5e55 23%, #ff954600 70%)' }} />
)

const VillageMotion = ({ cover }: { readonly cover: boolean }) => {
  const flight = cover ? 60 : 81
  return (
    <div className="village-motion" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)',
      height: '100%', aspectRatio: cover ? '390 / 266' : '390 / 158', containerType: 'inline-size' }}>
      <Smoke x={77.5} y={cover ? 142 : 93} size={cover ? 26 : 15} delay={-1} />
      <Smoke x={cover ? 372 : 302.5} y={cover ? 142 : 93} size={cover ? 26 : 15} delay={-2.5} />
      <div className="village-flight">
        <Bird x={82} y={flight} size={18} delay={-.4} />
        <Bird x={64} y={flight - 6} size={13} delay={-1.6} />
        <Bird x={51} y={flight + 5} size={10} delay={-1} />
      </div>
      <div style={{ transform: 'scaleX(-1)', height: '100%', opacity: .8 }}>
        <div className="village-flight village-far">
          <Bird x={82} y={flight + 7} size={12} delay={-1.2} />
          <Bird x={68} y={flight + 1} size={9} delay={-.15} />
        </div>
      </div>
      {cover ? <>
        <Light x={58} y={191} size={19} delay={-3} />
        <Light x={348} y={195} size={15} delay={-1} />
        <Light x={281} y={33} size={10} delay={-5} />
        <svg className="village-hand" viewBox="-12 -12 24 24" fill="#a8372c"
          style={{ left: unit(328), top: unit(105), width: unit(24) }}>
          <path d="M-.5 3 0-11 .5 3Z" />
          <circle r=".95" />
        </svg>
      </> : <>
        <Light x={159} y={93} size={16} delay={-3} />
        <Light x={231} y={93} size={16} delay={-1} />
        <svg className="village-ripple" viewBox="180 120 40 14" fill="#ffb670"
          style={{ left: unit(180), top: unit(120), width: unit(40) }}>
          <path d="m184 125 15-1 8 1Zm10 5 20-1-11 1.5Zm-10 4 12-.5-9 1.5Z" />
        </svg>
      </>}
    </div>
  )
}

export const VillageMotionStyles = () => <style href="village-motion" precedence="default">{motionCss}</style>

const motionCss = `
.village-motion svg { position: absolute; top: 0; left: 0; width: 100%; }
.village-flight { position: absolute; inset: 0; }
@media (prefers-reduced-motion: no-preference) {
  .village-flight { animation: village-cross 17s -3.4s linear infinite; }
  .village-far { animation-duration: 24s; animation-delay: -4.4s; }
  .village-wings { animation: village-beat 2.4s ease-in-out infinite; }
  .village-wisp { animation: village-rise 6s linear infinite; }
  .village-light { animation: village-glow 4.7s ease-in-out infinite alternate; }
  .village-hand { animation: village-tick 60s -13s steps(60) infinite; }
  .village-ripple { animation: village-water 3.2s ease-in-out infinite alternate; }
}
@keyframes village-cross {
  0% { transform: translate(-35%, 3%); opacity: 0; }
  9% { opacity: 1; }
  24% { transform: translate(0, -1%); }
  44% { transform: translate(28%, 2.5%); }
  63% { transform: translate(54%, -2.7%); }
  84% { opacity: 1; }
  100% { transform: translate(101%, 5%); opacity: 0; }
}
@keyframes village-beat {
  0%, 19%, 38%, 100% { transform: scaleY(1); }
  10%, 29% { transform: scaleY(-.74); }
  57%, 84% { transform: scaleY(.5); }
}
@keyframes village-rise {
  0% { transform: scale(.33); opacity: 0; }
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
@keyframes village-tick { to { transform: rotate(1turn); } }
@keyframes village-water {
  from { transform: translateX(-15%); opacity: .25; }
  to { transform: translateX(10%); opacity: .92; }
}
`
