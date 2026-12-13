import { useIsFocused } from 'expo-router'
import { memo } from 'react'

import type { BoardColour } from '../content'
import { themes } from '../content'
import { grain } from './InkTexture'
import { Velvet } from './Velvet'
import { Bird, Light, Smoke, VillageMotionStyles } from './Village'

// Only the small details move. The scenery stays in place even when a vote takes the
// middle of the ring. Pause in place so the birds resume where the count left them.
export const BoardBackground = memo(function BoardBackground({
  colour, animate, paused, centreX,
}: {
  readonly colour: BoardColour
  readonly animate: boolean
  readonly paused: boolean
  readonly centreX: number
}) {
  const focused = useIsFocused()
  const scene = themes[colour]
  return <>
    <Velvet colour={colour} />
    <div aria-hidden className="board-scene" data-scene={scene} data-motion={animate} data-paused={paused || !focused}>
      <div className="table-sky" />
      {scene === 'belfry' && <div className="table-tower" style={{ left: centreX }}><div /></div>}
      {scene === 'woodland' && <div className="table-trees" />}
      <style href="board-scene" precedence="default">{css}</style>
      {animate && <VillageMotionStyles />}
      {scene === 'village' && animate && <div className="village-motion board-sky">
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
    </div>
    <div aria-hidden className="board-edges" />
  </>
})

// Match the drawings' inner viewBoxes, including the sky's 50 units above the rooftops.
// The drawings are 390 units across, the same coordinate system as the details on Home.
const css = `
.board-scene {
  position: absolute; inset: 0; overflow: hidden; pointer-events: none; container-type: size;
  background-repeat: no-repeat; opacity: .89;
}
.board-scene[data-scene="village"] { background-image: url("/board/roofs.svg"); }
.board-scene::before {
  content: ''; position: absolute; inset: 0; background-image: ${grain}; opacity: .42;
}
.board-scene::after {
  content: ''; position: absolute; inset: 0;
  background: radial-gradient(ellipse 70% 70% at 49% 46%, transparent 28%, #10071529 68%, #100614b3);
}
.board-sky, .board-bough { position: absolute; container-type: inline-size; }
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
/* Table art is a separate composition, below every seat, reminder and vote. */
.board-scene .table-sky, .table-trees { position: absolute; inset: 0 }
.board-scene .table-sky { background: url(/board/stars.svg) left top/540px; opacity: .52 }
.board-scene[data-scene=village] .table-sky {
  background: url(/board/mist.svg) center top / 100% 85% no-repeat,url(/board/birds.svg) 13% 17% / min(46cqw,26cqh) auto no-repeat,
    radial-gradient(ellipse at 48% 26%,#ab35448a,transparent 58%);
}
.board-scene[data-scene=village]::after { opacity: .64 }
.board-scene[data-scene=belfry] {
  background: url(/board/hills.svg) center bottom / 100% 35% no-repeat,
    linear-gradient(#10172b69 4%,#1d2b5785 51%,#6c508998 65%,#de847eaa 80%,#17182a 94%);
}
.table-tower {
  position: absolute; width: min(105cqw,60cqh); aspect-ratio: 1; bottom: 25%;
  translate: -50% 0; background: url(/board/tower.svg) center/100% no-repeat;
  mask-image: linear-gradient(transparent,black 6% 49%,transparent 100%); opacity: .39;
}
.table-tower div {
  position: absolute; inset: 10% 47% 65% 12%;
  background: url(/board/birds.svg) center/contain no-repeat;
}
.table-tower::before {
  content: ''; position: absolute; width: 23%; aspect-ratio: 1; left: 38.5%; top: 31%;
  background: radial-gradient(#ffd795b3, #ffd25e4d 29%, transparent 69%);
}
@media (prefers-reduced-motion:no-preference) {
  [data-motion=true] .table-tower::before { animation: tower-pulse 5s ease-in-out infinite alternate }
  [data-paused=true] .table-tower::before { animation-play-state: paused }
}
@keyframes tower-pulse { from { opacity: .22 } to { opacity: .82 } }
.board-scene[data-scene=belfry]::after {
  background: radial-gradient(ellipse 75% 72% at 50% 46%, transparent 28%, #07091c40 65%,#05081d9c),
    url(/board/street.svg) center bottom / min(170%,100cqh) 27% repeat-x;
}
@container (aspect-ratio > 5/4) {
  .table-tower { width: 60cqh; bottom: 17%; opacity: .44 }
}
.board-scene[data-paused=true] .table-tower { opacity: .22 }
.board-scene[data-paused=true] { opacity: .75 }
.board-scene[data-scene=woodland] .table-sky {
  background: url(/board/woodland.svg) center / 100% 100% no-repeat;
  filter: hue-rotate(172deg) saturate(.72); opacity: .99;
}
.table-trees {
  background: radial-gradient(ellipse at 44% 88%,#ffb44d29,transparent 35%), url(/board/firs.svg) center bottom/100% 37% no-repeat,
    url(/board/stars.svg) center top/510px,radial-gradient(ellipse at 46% 41%,#77e4c91c,#0925261a 56%,#061a20a1);
}
.board-scene[data-scene=woodland]::after { opacity: .58 }
@media (prefers-reduced-motion: no-preference) {
  .board-flock { animation: board-flight 36s -6s linear infinite; }
  .board-scene .village-wisp { animation-duration: 9s; }
  .board-scene .village-light { animation-duration: 7s; }
  [data-motion="true"] .board-lantern { animation: board-sway 5.8s -1.2s ease-in-out infinite; }
  .board-far .board-lantern { animation-duration: 4.9s; animation-delay: -3s; }
  .board-flame { animation: board-flicker 3.8s ease-in-out infinite; }
  .board-far .board-flame { animation-delay: -2s; animation-duration: 4.6s; }
  .board-firefly { animation: board-drift 11s ease-in-out infinite; }
}
/* The scene sinks into the cloth at the top and the foot, so it meets the phone's own bars, which
   take the cloth's colour, without a seam, whether the page runs under them or stops at them. */
.board-edges {
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(var(--felt), transparent calc(env(safe-area-inset-top) + 110px),
    transparent calc(100% - env(safe-area-inset-bottom) - 90px), var(--felt));
}
.board-scene[data-paused="true"] * { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .board-sky, .board-flame { display: none; }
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
`
