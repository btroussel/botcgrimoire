import { useIsFocused } from 'expo-router'
import { memo } from 'react'

import type { BoardColour, BoardScene } from '../content'
import { grain } from './InkTexture'
import { Velvet } from './Velvet'
import { Bird, Light, sceneTint, Smoke, VillageMotionStyles } from './Village'

// Only the small details move. The scenery stays in place even when a vote takes the
// middle of the ring. Pause in place so the birds resume where the count left them.
export const BoardBackground = memo(function BoardBackground({
  colour, scene = 'velvet', animate = false, paused = false, centreX, centreY,
}: {
  readonly colour: BoardColour
  readonly scene?: BoardScene | undefined
  readonly animate?: boolean
  readonly paused?: boolean
  readonly centreX?: number
  readonly centreY?: number
}) {
  const focused = useIsFocused()
  return <>
    <Velvet colour={colour} />
    {scene !== 'velvet' && <div aria-hidden className="board-scene" data-scene={scene} data-motion={animate} data-paused={paused || !focused}
      style={{ filter: sceneTint[colour] }}>
      <style href="board-scene" precedence="default">{css}</style>
      {animate && <VillageMotionStyles />}
      {scene === 'roofs' && animate && <div className="village-motion board-sky">
        <Smoke x={77.5} y={192} size={26} delay={-1} />
        <Light x={58} y={241} size={29} delay={-3} />
        <Light x={299} y={256} size={19} delay={-6} />
        <Light x={45} y={184} size={24} delay={-1} />
        <div className="board-flock">
          <Bird x={76} y={86} size={20} delay={-.4} />
          <Bird x={56} y={78} size={15} delay={-1.6} />
          <Bird x={44} y={91} size={12} delay={-1} />
        </div>
      </div>}
      {scene === 'woodland' && <>
        <div className="board-bough"><div className="board-lantern">{animate && <div className="board-flame" />}</div></div>
        <div className="board-bough board-far"><div className="board-lantern">{animate && <div className="board-flame" />}</div></div>
        {animate && <>
          <div className="board-firefly" style={{ left: '22%', top: '21%', animationDelay: '-4s' }} />
          <div className="board-firefly" style={{ right: '22%', top: '17%', animationDelay: '-7s', animationDuration: '13s' }} />
          <div className="board-firefly" style={{ left: '36%', top: '26%', animationDelay: '-1s', animationDuration: '16s' }} />
          <div className="board-firefly" style={{ left: '14%', bottom: '21%', animationDelay: '-8s', animationDuration: '14s' }} />
          <div className="board-firefly" style={{ right: '17%', bottom: '16%', animationDelay: '-5s' }} />
        </>}
      </>}
      {scene === 'dial' && <div className="board-dial" style={{ left: centreX ?? '50%', top: centreY ?? '50%' }}>
        <div className="board-rays" />
        {animate && <>
          <svg className="board-orbit" viewBox="-84 -84 168 168" fill="#ffe2a0">
            <path d="M73 0A73 73 0 0 1 61.2 39.8A72 72 0 0 0 72 0Z" opacity=".6" />
            <path d="M73-7Q74-1 78 0Q74 1 73 7Q72 1 68 0Q72-1 73-7Z" />
            <circle cx="73" r="8" opacity=".12" />
            <circle cx="-73" r="1.8" opacity=".65" />
          </svg>
          <Light x={204} y={300} size={33} delay={-1} />
          <Light x={195} y={164} size={25} delay={-6} />
        </>}
      </div>}
    </div>}
  </>
})

// Match the drawings' inner viewBoxes, including the sky's 50 units above the rooftops.
// All three are 390 units across, the same coordinate system as the details on Home.
const css = `
.board-scene {
  position: absolute; inset: 0; overflow: hidden; pointer-events: none; container-type: size;
  background-repeat: no-repeat; opacity: .89;
}
.board-scene[data-scene="roofs"] { background-image: url("/board/roofs.svg"); }
.board-scene[data-scene="woodland"] { background-image: url("/board/woodland.svg"); }
.board-scene[data-scene="dial"] { background-image: url("/board/damask.svg"); }
.board-scene::before {
  content: ''; position: absolute; inset: 0; background-image: ${grain}; opacity: .42;
}
.board-scene::after {
  content: ''; position: absolute; inset: 0;
  background: radial-gradient(ellipse 70% 70% at 49% 46%, transparent 28%, #10071529 68%, #100614b3);
}
.board-sky, .board-bough, .board-dial { position: absolute; container-type: inline-size; }
.board-sky {
  width: min(100%, 43cqh * 390 / 370); aspect-ratio: 390 / 370;
  left: 50%; bottom: 0; transform: translateX(-50%);
}
.board-flock { position: absolute; inset: 0; }
.board-bough { top: 0; width: min(100%, 100cqh * 390 / 800); }
.board-far { right: 0; }
/* The cord pivots at the branch. Its foot is the centre of both the lamp and its light. */
.board-lantern {
  position: absolute; left: calc(42 / 390 * 100cqw); top: calc(63 / 390 * 100cqw);
  width: calc(134 / 390 * 100cqw); height: calc(90 / 390 * 100cqw);
  translate: -50% 0; transform-origin: top;
}
.board-far .board-lantern {
  left: calc(322 / 390 * 100cqw); top: calc(58 / 390 * 100cqw);
  width: calc(110 / 390 * 100cqw); height: calc(63 / 390 * 100cqw);
}
.board-lantern::before {
  content: ''; position: absolute; left: 50%; translate: -50% 0; width: 1.2%; background: #1b0916;
  top: 0; bottom: calc(20 / 390 * 100cqw);
}
.board-far .board-lantern::before { bottom: calc(16 / 390 * 100cqw); }
.board-lantern::after, .board-flame {
  position: absolute; top: 100%; left: 50%; translate: -50% -50%; aspect-ratio: 1;
}
.board-lantern::after { content: ''; width: 100%; background: url("/board/lantern.svg") center / contain no-repeat; }
.board-flame {
  width: 48%; z-index: 1;
  background: radial-gradient(#fff4ae, #ffae5366 20%, #ff763800 70%);
}
.board-firefly {
  position: absolute; width: 3px; height: 3px; border-radius: 50%; opacity: 0;
  background: #fff3a9; box-shadow: 0 0 4px 1px #ffb650, 0 0 11px 3px #ff893d88;
}
.board-dial {
  width: min(100%, 100cqh * 390 / 518); aspect-ratio: 390 / 620;
  background: url("/board/dial.svg") center / contain no-repeat; transform: translate(-50%, -50%);
  display: grid; place-items: center; grid-template: 100% / 100%;
}
.board-rays { grid-area: 1 / 1; width: calc(128 / 390 * 100%); aspect-ratio: 1; background: url("/board/rays.svg") center / contain no-repeat; }
.board-orbit { grid-area: 1 / 1; width: calc(168 / 390 * 100%); opacity: .78; }
@media (prefers-reduced-motion: no-preference) {
  .board-flock { animation: board-flight 36s -6s linear infinite; }
  .board-scene .village-wisp { animation-duration: 9s; }
  .board-scene .village-light { animation-duration: 7s; }
  [data-motion="true"] .board-lantern { animation: board-sway 5.8s -1.2s ease-in-out infinite; }
  .board-far .board-lantern { animation-duration: 4.9s; animation-delay: -3s; }
  .board-flame { animation: board-flicker 3.8s ease-in-out infinite; }
  .board-far .board-flame { animation-delay: -2s; animation-duration: 4.6s; }
  .board-firefly { animation: board-drift 11s ease-in-out infinite; }
  [data-motion="true"] .board-rays { animation: board-turn 108s linear infinite; }
  .board-orbit { animation: board-turn 32s -3s linear infinite reverse; }
  .board-dial .village-light { animation: board-glint 9s ease-in-out infinite; }
}
.board-scene[data-paused="true"] * { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .board-sky, .board-flame, .board-orbit, .board-dial .village-light { display: none; }
}
@keyframes board-flight {
  0% { transform: translate(-24%, 3%); opacity: 0; }
  8% { opacity: .86; }
  16% { transform: translate(10%, -14%); }
  28% { transform: translate(36%, -5%); }
  41% { transform: translate(65%, -14%); opacity: .82; }
  55%, 100% { transform: translate(91%, 4%); opacity: 0; }
}
@keyframes board-sway {
  0%, 100% { transform: rotate(-5deg); }
  50% { transform: rotate(5deg); }
}
@keyframes board-flicker {
  0%, 100% { opacity: .28; transform: scale(.7); }
  38%, 63% { opacity: .89; transform: scale(1.05); }
  46% { opacity: .54; transform: scale(.93); }
}
@keyframes board-drift {
  0%, 87%, 100% { opacity: 0; }
  20% { transform: translate(-12px, -13px); opacity: .62; }
  39% { transform: translate(8px, -24px); opacity: .29; }
  61% { transform: translate(19px, -18px); opacity: .91; }
  87% { transform: translate(26px, -41px); }
}
@keyframes board-turn { to { transform: rotate(1turn); } }
@keyframes board-glint {
  0%, 46%, 100% { opacity: 0; }
  22% { opacity: .68; }
}
`
