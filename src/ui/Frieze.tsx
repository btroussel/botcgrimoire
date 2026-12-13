import { useContext } from 'react'

import { VelvetColourContext } from './Velvet'
import { Village, villageArt } from './Village'

export function Frieze({ full = false, actions = false }: { readonly full?: boolean; readonly actions?: boolean }) {
  const colour = useContext(VelvetColourContext)
  return <>
    <style href="frieze" precedence="default">{css}</style>
    <div aria-hidden data-actions={actions} className={full ? 'frieze full' : 'frieze'}>
      {full && colour === 'burgundy' ? <Village /> : <i />}
      <b />
    </div>
  </>
}

const css = `
.frieze, .frieze i, .frieze b { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
:root[data-animate=false] .frieze .village-motion * { animation-play-state: paused; }
/* A distinct horizon on navigation pages. On smaller sheets only the binding shows. */
.frieze {
  container-type: size; background: url(/board/stars.svg) left top/434px,linear-gradient(112deg,var(--felt),var(--masthead) 58%,var(--wine));
}
/* The art sinks into the cloth at the top, so it meets the phone's status bar without a seam. */
.frieze::before {
  content: ''; position: absolute; inset: 0 0 auto; z-index: 1; height: calc(env(safe-area-inset-top) + 34px);
  background: linear-gradient(var(--felt), transparent);
}
.frieze::after {
  content: ''; position: absolute; inset: auto 0 0; height: 3px;
  background: linear-gradient(90deg,#845035,#f0bc76 23%,#875331 40%,#ffe4a8 75%,#925332);
  box-shadow: inset 0 1px #ffd4a859,inset 0 -1px #35130e88;
}
.frieze:not(.full) i { opacity: .24; mask-image: linear-gradient(90deg,transparent 11%,black) }
[data-theme=village] .frieze:not(.full) i { background: url("${villageArt('rooftops')}") center bottom / auto 100% repeat-x }
[data-theme=village] .frieze.full b { background: url(/board/birds.svg) 79% 28%/108px auto no-repeat; opacity: .77 }
[data-theme=belfry] .frieze.full {
  background: url(/board/stars.svg) center top / 390px, url(/board/hills.svg) center bottom/100% 48% no-repeat,
    linear-gradient(#10172d,#2b3862 40%,#b47077 80%,#34344d);
}
[data-theme=belfry] .frieze i {
  background: url(/board/birds.svg) calc(50% - 34px) 57%/83px auto no-repeat,
    url(/board/tower.svg) calc(50% + 24px) 17cqh/auto 120% no-repeat;
}
[data-theme=belfry] .frieze.full b {
  background: linear-gradient(0deg,#101428,transparent 16%),url(/board/street.svg) center bottom / 280px 42% repeat-x,
    linear-gradient(180deg,#0d132674 20%,transparent 60%);
}
@container (max-width: 609px) {
  [data-theme=belfry] .frieze.full[data-actions=false] i {
    background-position: calc(80% - 60px) 57%, calc(100% + 17px) 25cqh;
    background-size: 87px auto,auto 113%;
  }
  [data-theme=woodland] .frieze.full[data-actions=false] b {
    background-position: left bottom,center 133%,center top;
    background-size: 100% 80%,auto 66%,100% 71%;
  }
}
@container (min-width: 610px) {
  [data-theme=belfry] .frieze.full i {
    background-position: calc(50% + 6cqw) 45%, calc(50% + 6cqw + 100px) 0;
    background-size: 154px auto,auto 151%;
  }
}
[data-theme=woodland] .frieze.full {
  background: url(/board/stars.svg) center 27%/392px,radial-gradient(ellipse at 51% 80%,#c09351 1%,#1e5548 44%,#0b2728 79%);
}
[data-theme=woodland] .frieze i {
  background: url(/board/woodland.svg) center top / 100% 265% no-repeat;
  filter: hue-rotate(172deg) saturate(.72); opacity: .6;
}
[data-theme=woodland] .frieze.full b {
  background: url(/board/firs.svg) left bottom / 100% 80% no-repeat, url(/board/lantern.svg) center 78% / auto 81% no-repeat,
    linear-gradient(90deg,transparent calc(50% - .6px),#151416 50%,transparent calc(50% + .6px)) center top / 100% 47% no-repeat;
}
[data-theme=woodland] .frieze.full::after { height: 5px; background: linear-gradient(#6f3c23,#ffd68e,#bf7435,#492419) }
.frieze + .ink-texture + div { text-shadow: 0 1px 5px #09082080 }

/* A faint print at the foot of the page, away from the character lists and drawers. */
.paper-texture:has(~ .grimoire-screen .frieze.full)::before,
.paper-texture:has(~ .grimoire-screen .frieze.full)::after {
  content: ''; position: absolute; inset: auto 0 0; height: min(250px,29vh);
  opacity: .105; mix-blend-mode: multiply;
}
.paper-texture:has(~ .grimoire-screen .frieze.full)::after {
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
  .paper-texture:has(~ .grimoire-screen .frieze.full)::after {
    inset-inline: 10px; outline: 1px solid var(--wine); outline-offset: 3px;
  }
}
`
