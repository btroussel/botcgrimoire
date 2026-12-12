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
    {scene !== 'velvet' && <div aria-hidden className="board-scene" data-scene={scene} data-paused={paused || !focused}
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
      {scene === 'woodland' && animate && <>
        <div className="board-lantern"><Light x={42} y={153} size={46} delay={-3} /></div>
        <div className="board-lantern" style={{ right: 0 }}><Light x={322} y={121} size={38} delay={-1} /></div>
        <div className="board-firefly" />
        <div className="board-firefly board-firefly-far" />
      </>}
      {scene === 'dial' && <div className="board-dial" style={{ left: centreX ?? '50%', top: centreY ?? '50%' }}>
        {animate && <>
          <Light x={204} y={300} size={24} delay={-7} />
          <Light x={121} y={310} size={18} delay={-14} />
          <Light x={195} y={164} size={20} delay={-1} />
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
.board-sky, .board-lantern, .board-dial { position: absolute; container-type: inline-size; }
.board-sky {
  width: min(100%, 43cqh * 390 / 370); aspect-ratio: 390 / 370;
  left: 50%; bottom: 0; transform: translateX(-50%);
}
.board-flock { position: absolute; inset: 0; }
.board-lantern { top: 0; width: min(100%, 100cqh * 390 / 800); aspect-ratio: 390 / 800; }
.board-firefly {
  position: absolute; left: 14%; bottom: 21%; width: 2px; height: 2px; border-radius: 50%;
  background: #ffe294; box-shadow: 0 0 5px 2px #ff893d88; opacity: 0;
}
.board-firefly-far { left: 83%; bottom: 16%; }
.board-dial {
  width: min(100%, 100cqh * 390 / 518); aspect-ratio: 390 / 620;
  background: url("/board/dial.svg") center / contain no-repeat; transform: translate(-50%, -50%);
}
@media (prefers-reduced-motion: no-preference) {
  .board-flock { animation: board-flight 36s -6s linear infinite; }
  .board-scene .village-wisp { animation-duration: 9s; }
  .board-scene .village-light { animation-duration: 7s; }
  .board-firefly { animation: board-drift 17s -3s ease-in-out infinite; }
  .board-firefly-far { animation-duration: 21s; animation-delay: -12s; }
  .board-dial .village-light { animation: board-glint 20s ease-in-out infinite; }
}
.board-scene[data-paused="true"] * { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .board-sky, .board-lantern, .board-dial .village-light { display: none; }
}
@keyframes board-flight {
  0% { transform: translate(-24%, 3%); opacity: 0; }
  8% { opacity: .86; }
  16% { transform: translate(10%, -14%); }
  28% { transform: translate(36%, -5%); }
  41% { transform: translate(65%, -14%); opacity: .82; }
  55%, 100% { transform: translate(91%, 4%); opacity: 0; }
}
@keyframes board-drift {
  0%, 38%, 100% { opacity: 0; }
  55% { opacity: .75; }
  74% { transform: translate(6px, -8px); opacity: .26; }
  90% { transform: translate(-3px, -15px); opacity: .58; }
}
@keyframes board-glint {
  0%, 26%, 100% { opacity: 0; }
  12% { opacity: .49; }
}
`
