import { useIsFocused } from 'expo-router'
import type { ComponentProps } from 'react'

import './scenery.css'

// Routes stay mounted under the next page. Pause the whole illustration, including
// the details that are shared between the cover, a header, a sample and the board.
export function Scenery({ paused, ...props }: ComponentProps<'span'> & { readonly paused?: boolean }) {
  const focused = useIsFocused()
  return <span {...props} aria-hidden data-scenery="" data-paused={paused || !focused} />
}

export const ClockHand = () => (
  <svg className="clock-hand" viewBox="-12 -12 24 24" fill="#a8372c">
    <path d="M-.38 3.5 -.15-11 .15-11 .38 3.5Z" />
    <circle r=".8" />
  </svg>
)

// Keep the birds' bodies level while their wings beat between glides.
export const Flock = ({ className }: { readonly className: string }) => (
  <span className={'flock ' + className}>
    {[0, 1, 2].map(i => (
      <span key={i}>
        <svg viewBox="-12 -8 24 16">
          <path d="M-4 1 0-.8Q1.5-2 3-.8L5 0 2 .3 0 1.4Z" />
        </svg>
        <svg className="wings" viewBox="-12 -8 24 16">
          <path d="M0 1Q-5-3-11-3Q-7-5-4-3L0-1Q4-8 11-7Q5-5 1 1Z" />
        </svg>
      </span>
    ))}
  </span>
)

export const BellTower = ({ centreX }: { readonly centreX?: number }) => (
  <span className="bell-tower" style={{ left: centreX }}>
    <span className="shooting-star" />
    <span className="bell-windows" />
    <span className="bell-light" />
    <ClockHand />
    <Flock className="bell-flight" />
  </span>
)

export const Lantern = ({ far = false }: { readonly far?: boolean }) => (
  <span className={far ? 'lamp far' : 'lamp'}>
    <span className="lantern"><span className="flame" /></span>
  </span>
)

export const Fireflies = () => (
  <span className="fireflies">
    <span /><span /><span /><span /><span /><span />
  </span>
)

export const FallingLeaves = () => (
  <span className="falling-leaves">
    {[0, 1, 2].map(i => (
      <svg key={i} viewBox="0 0 20 24">
        <path d="M18 1C14 6 1 5 4 19 15 21 20 13 18 1Z" />
        <path d="M1 23Q12 12 16 6Q9 17 2 24Z" fill="#4a321f" />
      </svg>
    ))}
  </span>
)

export const Starlight = () => (
  <span className="starlight">
    <span /><span /><span /><span />
  </span>
)
