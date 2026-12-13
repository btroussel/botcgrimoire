import { useContext } from 'react'

import { themes } from '../content'
import { BellTower, FallingLeaves, Fireflies, Lantern, Scenery, Starlight } from './Scenery'
import { VelvetColourContext } from './Velvet'
import { Village, villageArt } from './Village'

export function Frieze({ full = false, actions = false }: { readonly full?: boolean; readonly actions?: boolean }) {
  const scene = themes[useContext(VelvetColourContext)]
  return <>
    <style href="frieze" precedence="default">{css}</style>
    <Scenery data-actions={actions} className={full ? 'frieze full' : 'frieze'}>
      {scene === 'village' && <Village />}
      {scene === 'belfry' && <>
        <BellTower />
        {full && <span className="street" />}
      </>}
      {scene === 'woodland' ? <>
        <span className="branches" />
        <Lantern />
        {full && <FallingLeaves />}
        <Fireflies />
      </> : <Starlight />}
    </Scenery>
  </>
}

const css = `
.frieze {
  background: url(/board/stars.svg) left top/434px,linear-gradient(112deg,var(--felt),var(--masthead) 58%,var(--wine));
}
/* The art sinks into the cloth at the top, so it meets the phone's status bar without a seam. */
.frieze::before {
  content: ''; position: absolute; inset: 0 0 auto; z-index: 1; height: calc(env(safe-area-inset-top) + 34px);
  background: linear-gradient(var(--felt), transparent);
}
.frieze + .ink-texture { mask-image: linear-gradient(transparent, black 24px); }
.frieze::after {
  content: ''; position: absolute; inset: auto 0 0; height: 3px;
  background: linear-gradient(90deg,#845035,#f0bc76 23%,#875331 40%,#ffe4a8 75%,#925332);
  box-shadow: inset 0 1px #ffd4a859,inset 0 -1px #35130e88;
}
/* Short title bars leave the ink behind the words dark. */
.frieze:not(.full) > span { opacity: .38; }
.frieze:not(.full) .village-panorama { mask-image: linear-gradient(90deg,transparent 11%,black) }
.frieze:not(.full) .village-far, .frieze:not(.full) .village-smoke { display: none; }
.frieze.full .starlight { bottom: 62%; }
.frieze.full .fireflies { top: 40%; }
[data-theme=belfry] .frieze.full {
  background: url(/board/stars.svg) center top / 390px, url(/board/hills.svg) center bottom/100% 48% no-repeat,
    linear-gradient(#10172d,#2b3862 40%,#b47077 80%,#34344d);
}
/* Keep the gap between the roofs under the clock, even when the title pushes it to the right. */
.frieze :is(.bell-tower,.street) { --tower-x: calc(50cqw + 24px); }
.frieze .bell-tower { left: var(--tower-x); top: 17%; width: 120cqh; }
.frieze .street {
  position: absolute; inset: 0;
  background: linear-gradient(0deg,#101428,transparent 16%),
    url(/board/street.svg) calc(var(--tower-x) - 140px) bottom / 280px 42% repeat-x,
    linear-gradient(180deg,#0d132674 20%,transparent 60%);
}
[data-theme=woodland] .frieze.full {
  background: url(/board/firs.svg) left bottom / 100% 80% no-repeat,
    url(/board/stars.svg) center 27%/392px,radial-gradient(ellipse at 51% 80%,#c09351 1%,#1e5548 44%,#0b2728 79%);
}
.frieze .branches {
  position: absolute; inset: 0; background: url(/board/woodland.svg) center top / 100% 265% no-repeat;
  filter: hue-rotate(172deg) saturate(.72); opacity: .6;
}
.frieze .lamp { left: 50%; --length: 56%; --light-width: 81cqh; }
.frieze:not(.full) .lamp { left: 70%; }
[data-theme=woodland] .frieze.full::after { height: 5px; background: linear-gradient(#6f3c23,#ffd68e,#bf7435,#492419) }
@container (max-width: 609px) {
  .frieze.full[data-actions=false] :is(.bell-tower,.street) { --tower-x: calc(100cqw - 56.5cqh + 17px); }
  .frieze.full[data-actions=false] .bell-tower { top: 25%; width: 113cqh; }
  .frieze.full[data-actions=false] .lamp { --length: 78%; --light-width: 66cqh; }
}
@container (min-width: 610px) {
  .frieze.full :is(.bell-tower,.street) { --tower-x: calc(56cqw + 100px); }
  .frieze.full .bell-tower { top: 0; width: 151cqh; }
}
.frieze + .ink-texture + div { text-shadow: 0 1px 5px #09082080 }

/* A faint print at the foot of the page, away from the character lists and drawers. */
.paper-texture:has(+ div > .frieze.full)::before,
.paper-texture:has(+ div > .frieze.full)::after {
  content: ''; position: absolute; inset: auto 0 0; height: min(250px,29vh);
  opacity: .105; mix-blend-mode: multiply;
}
.paper-texture:has(+ div > .frieze.full)::after {
  inset: 0 6px; height: auto; border-inline: 1px solid var(--wine); opacity: .17;
}
[data-theme=village] .paper-texture::before {
  background: url("${villageArt('clocktower')}") center bottom / auto 100% repeat-x;
  mask-image: linear-gradient(transparent,black 83%); filter: sepia(1);
}
[data-theme=belfry] .paper-texture::before {
  background: url(/board/street.svg) center bottom / min(104%,580px) 57% repeat-x,
    url(/board/tower.svg) calc(100% + 33px) bottom / auto 98% no-repeat,
    url(/board/birds.svg) 29% 56% / 128px auto no-repeat;
}

[data-theme=woodland] .paper-texture::before {
  background: url(/board/firs.svg) center bottom/100% 100% no-repeat;
}
@media (min-width: 720px) {
  .paper-texture:has(+ div > .frieze.full)::after {
    inset-inline: 10px; outline: 1px solid var(--wine); outline-offset: 3px;
  }
}
`
