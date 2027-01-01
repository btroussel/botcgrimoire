import { useMemo, useState } from 'react'
import { Pressable } from 'react-native'

import type { Translate } from '../../content'
import { focusRingProps } from '../../ui/Button'
import { useReducedMotion } from '../../ui/motion'
import { motion, touch } from '../../ui/theme'
import { BagCloth } from './BagCloth'
import { bagToken, mouthShare, openPile } from './bagPile'
import { OpenBag } from './OpenBag'
import { spreadLayout } from './spreadLayout'
import { TokenBack } from './TokenBack'

// Measured from the centre of the mouth, where the full-size token lands.
export interface Lift {
  readonly x: number
  readonly y: number
  readonly token: number
  readonly turn: number
}

export interface SpreadProps {
  readonly room: number
  readonly free: readonly boolean[]
  readonly taken?: number
  readonly t: Translate
  readonly onTake: (at: number, from: Lift) => void
  readonly onPull: (ready: boolean) => void
  readonly onMotion: (() => void) | undefined
}

export const Spread = (props: SpreadProps) => {
  const reduced = useReducedMotion()
  const leaving = props.taken !== undefined
  return <div inert={leaving} aria-hidden={leaving} style={{ position: 'absolute', inset: 0, opacity: leaving ? 0 : 1,
    transition: `opacity ${reduced ? motion.duration.fade : motion.duration.lift}ms`, pointerEvents: leaving ? 'none' : 'auto' }}>
    {reduced ? <Honeycomb {...props} /> : <OpenBag {...props} />}
  </div>
}

// The Storyteller sees the bag before handing it over, without any way to draw a token.
export const BagPreview = ({ size, count }: { readonly size: number; readonly count: number }) => {
  const reduced = useReducedMotion()
  const pile = useMemo(() => {
    if (!count || reduced) return undefined
    const r = 320 * mouthShare, token = bagToken(r, count)
    const { discs } = openPile(Array.from({ length: count }, (_, i) => i), r, token, Math.random)
    return { token, discs }
  }, [count, reduced])
  const places = useMemo(() => {
    if (!count) return []
    if (reduced || !pile) return resting(count, size)
    const k = size / 320
    return pile.discs.map(({ x, y, turn }) => ({ x: size / 2 + x * k, y: size / 2 + y * k, token: pile.token * k, turn }))
  }, [count, size, reduced, pile])
  return <div aria-hidden style={{ width: size, height: size, position: 'relative', flexShrink: 0, pointerEvents: 'none' }}>
    <BagCloth size={size} />
    {places.map(({ x, y, token, turn }, i) =>
      <div key={i} style={{ position: 'absolute', left: x - token / 2, top: y - token / 2, transform: `rotate(${turn}deg)` }}>
        <TokenBack size={token} />
      </div>)}
  </div>
}

// Fit the outermost disc of the still arrangement just inside the lip.
const resting = (count: number, room: number) => {
  const { token, places } = spreadLayout(count, 320, 4)
  const radius = Math.max(...places.map(p => Math.hypot(p.x - 160, p.y - 160))) + token / 2
  const k = room * mouthShare * 0.93 / Math.max(116, radius)
  return places.map(p => ({ x: room / 2 + (p.x - 160) * k, y: room / 2 + (p.y - 160) * k, token: token * k, turn: p.turn }))
}

// Keep the still arrangement intact until it fades, even as the draw marks one slot taken.
const Honeycomb = ({ room, free, t, onTake }: SpreadProps) => {
  const [slots] = useState(() => free.flatMap((open, at) => open ? [at] : []))
  const places = resting(slots.length, room)
  return <>
    <BagCloth size={room} />
    {slots.map((at, i) => {
      const { x, y, token, turn } = places[i]!
      const side = Math.max(touch, token)
      return <Pressable {...focusRingProps()} key={at} accessibilityRole="button" accessibilityLabel={t('setup.drawTake', { n: at + 1 })}
        onPress={() => onTake(at, { x: x - room / 2, y: y - room / 2, token, turn })}
        style={state => [{ position: 'absolute', left: x - side / 2, top: y - side / 2, width: side, height: side, borderRadius: side / 2,
          alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${turn}deg` }], opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
        <TokenBack size={token} />
      </Pressable>
    })}
  </>
}
