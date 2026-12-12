import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { turnToken, useReducedMotion } from '../../ui/motion'
import { motion } from '../../ui/theme'
import type { Lift } from './Spread'
import { TokenBack } from './TokenBack'

interface FlipProps {
  readonly size: number
  readonly from?: Lift
  readonly children: ReactNode
  readonly onSettled: () => void
}

export const TokenFlip = ({ revealed, ...props }: FlipProps & { readonly revealed: boolean }) =>
  revealed ? <TurningToken {...props} /> : <TokenBack size={props.size} />

// Begin the turn during the lift. A much-stirred token only needs the last part of a rotation.
const liftToEdge = (disc: HTMLElement, from: Lift) => {
  const size = disc.offsetWidth
  const turn = from.turn % 360
  const angle = turn > 180 ? turn - 360 : turn < -180 ? turn + 360 : turn
  return disc.animate?.([
    { transform: `perspective(900px) translate(${from.x}px, ${from.y}px) rotate(${angle}deg) rotateY(0deg) scale(${from.token / size})`,
      easing: motion.css.travel },
    { transform: 'perspective(900px) translate(0, -2%) rotate(-4deg) rotateY(18deg) scale(.96)', offset: 0.68, easing: motion.css.easeIn },
    { transform: 'perspective(900px) translate(0, 0) rotate(0deg) rotateY(90deg) scale(1.04)' },
  ], { duration: motion.duration.lift + motion.duration.flipOut / 2, fill: 'forwards' })
}

const TurningToken = ({ size, children, onSettled, from }: FlipProps) => {
  const disc = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'back' | 'front' | 'settled'>('back')
  const reduced = useReducedMotion()

  useLayoutEffect(() => {
    const element = disc.current
    if (!element || phase === 'settled') return
    let active = true
    const back = phase === 'back'
    const animation = back && from && !reduced ? liftToEdge(element, from) : turnToken(element, back, reduced)
    void (animation?.finished ?? Promise.resolve()).then(() => {
      if (!active) return
      // The layout effect starts the second half before the newly mounted face can paint.
      setPhase(back ? 'front' : 'settled')
      if (!back) onSettled()
    }).catch(() => { /* A hide or unmount cancels the animation and rejects finished. */ })
    return () => { active = false; animation?.cancel() }
  }, [phase, reduced, onSettled, from])

  return <div ref={disc} style={{ width: size, height: size, backfaceVisibility: 'hidden' }}>
    {phase !== 'back' ? children : <TokenBack size={size} />}
  </div>
}
