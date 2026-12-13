import { memo } from 'react'

import type { BoardColour } from '../content'
import { themes } from '../content'
import { grain } from './InkTexture'
import { BellTower, FallingLeaves, Fireflies, Flock, Lantern, Scenery, Starlight } from './Scenery'
import { Velvet } from './Velvet'
import { VillageMotion } from './Village'

// Only the small details move. Pause in place so the birds resume where the count left them.
export const BoardBackground = memo(function BoardBackground({
  colour, paused, centreX,
}: {
  readonly colour: BoardColour
  readonly paused: boolean
  readonly centreX: number
}) {
  const scene = themes[colour]
  return <>
    <Velvet colour={colour} />
    <style href="board-scene" precedence="default">{css}</style>
    <Scenery className="board-scene" data-scene={scene} paused={paused}>
      <span className="table-sky" />
      {scene === 'village' && <>
        <Starlight />
        <Flock className="high-flight" />
        <VillageMotion view="board" />
      </>}
      {scene === 'belfry' && <>
        <Starlight />
        <BellTower centreX={centreX} />
      </>}
      {scene === 'woodland' && <>
        <span className="table-trees" />
        <Lantern />
        <Lantern far />
        <Fireflies />
        <FallingLeaves />
      </>}
    </Scenery>
    <div aria-hidden className="board-edges" />
  </>
})

const css = `
.board-scene { background-repeat: no-repeat; opacity: .89; }
.board-scene::before {
  content: ''; position: absolute; inset: 0; background-image: ${grain}; opacity: .42;
}
.board-scene::after {
  content: ''; position: absolute; inset: 0;
  background: radial-gradient(ellipse 70% 70% at 49% 46%, transparent 28%, #10071529 68%, #100614b3);
}
.table-sky, .table-trees { position: absolute; inset: 0 }
.table-sky { background: url(/board/stars.svg) left top/540px; opacity: .52 }
.board-scene[data-scene=village] { background-image: url(/board/roofs.svg); }
.board-scene[data-scene=village] .table-sky {
  background: url(/board/mist.svg) center top / 100% 85% no-repeat,
    radial-gradient(ellipse at 48% 26%,#ab35448a,transparent 58%);
}
.board-scene[data-scene=village]::after { opacity: .64 }
.board-scene[data-scene=belfry] {
  background: url(/board/hills.svg) center bottom / 100% 35% no-repeat,
    linear-gradient(#10172b69 4%,#1d2b5785 51%,#6c508998 65%,#de847eaa 80%,#17182a 94%);
}
.board-scene .bell-tower {
  width: min(105cqw,60cqh); bottom: 25%;
  mask-image: linear-gradient(transparent,black 6% 49%,transparent 100%); opacity: .39;
}
.board-scene[data-scene=belfry]::after {
  background: radial-gradient(ellipse 75% 72% at 50% 46%, transparent 28%, #07091c40 65%,#05081d9c),
    url(/board/street.svg) center bottom / min(170%,100cqh) 27% repeat-x;
}
@container (aspect-ratio > 5/4) {
  .board-scene .bell-tower { bottom: 17%; opacity: .44 }
}
.board-scene[data-paused=true] .bell-tower { opacity: .22 }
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
/* The branches are drawn in a 390 by 800 viewBox, one against each edge. */
.board-scene .lamp {
  --unit: min(100cqw / 390, 100cqh / 800);
  left: calc(42 * var(--unit)); top: calc(63 * var(--unit));
  --light-width: calc(134 * var(--unit)); --length: calc(90 * var(--unit));
}
.board-scene .lamp.far {
  left: auto; right: calc(68 * var(--unit)); top: calc(58 * var(--unit));
  --light-width: calc(110 * var(--unit)); --length: calc(63 * var(--unit));
}
/* The scene sinks into the cloth at the top and the foot, so it meets the phone's own bars, which
   take the cloth's colour, without a seam, whether the page runs under them or stops at them. */
.board-edges {
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(var(--felt), transparent calc(env(safe-area-inset-top) + 110px),
    transparent calc(100% - env(safe-area-inset-bottom) - 90px), var(--felt));
}
`
