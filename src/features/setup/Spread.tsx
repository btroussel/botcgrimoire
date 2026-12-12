import { useImperativeHandle, useState } from 'react'
import type { Ref } from 'react'
import { Pressable, StyleSheet } from 'react-native'

import type { Translate } from '../../content'
import { focusStyle, isFocused } from '../../ui/Button'
import { Enter } from '../../ui/Enter'
import { useFocusVisible } from '../../ui/focus'
import { useReducedMotion } from '../../ui/motion'
import { motion, palette, touch } from '../../ui/theme'
import { BagCloth, mouthShare } from './BagCloth'
import { OpenBag } from './OpenBag'
import { shuffled } from './randomBag'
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
  readonly mix: Ref<() => void>
}

export const Spread = (props: SpreadProps) => {
  const reduced = useReducedMotion()
  const leaving = props.taken !== undefined
  return <div inert={leaving} aria-hidden={leaving} style={{ position: 'absolute', inset: 0, opacity: leaving ? 0 : 1,
    transition: `opacity ${reduced ? motion.duration.fade : motion.duration.lift}ms`, pointerEvents: leaving ? 'none' : 'auto' }}>
    {reduced ? <Honeycomb {...props} /> : <OpenBag {...props} />}
  </div>
}

// The introduction shows the bag without letting the Storyteller take a token.
export const BagPreview = ({ size, count }: { readonly size: number; readonly count: number }) => (
  <div aria-hidden style={{ width: size, height: size, position: 'relative', flexShrink: 0, pointerEvents: 'none' }}>
    <BagCloth />
    {resting(count, size).map(({ x, y, token, turn }, i) =>
      <div key={i} style={{ position: 'absolute', left: x - token / 2, top: y - token / 2, transform: `rotate(${turn}deg)` }}>
        <TokenBack size={token} />
      </div>)}
  </div>
)

// Fit the outermost disc of the still arrangement just inside the seam.
const resting = (count: number, room: number) => {
  const { token, places } = spreadLayout(count, 320, 4)
  const radius = Math.max(...places.map(p => Math.hypot(p.x - 160, p.y - 160))) + token / 2
  const k = room * mouthShare / Math.max(116, radius)
  return places.map(p => ({ x: room / 2 + (p.x - 160) * k, y: room / 2 + (p.y - 160) * k, token: token * k, turn: p.turn }))
}

// With reduced motion there is no moving pile. A mix swaps which backs lie in the same still places.
const Honeycomb = ({ room, free, t, onTake, mix }: SpreadProps) => {
  const focusVisible = useFocusVisible()
  const [{ slots, mixes }, setOrder] = useState(() => ({ slots: free.flatMap((open, at) => open ? [at] : []), mixes: 0 }))
  useImperativeHandle(mix, () => () => setOrder({ slots: shuffled(slots), mixes: mixes + 1 }))
  const places = resting(slots.length, room)
  return <>
    <BagCloth />
    <Enter key={mixes} style={StyleSheet.absoluteFill}>
      {slots.map((at, i) => {
        const { x, y, token, turn } = places[i]!
        const side = Math.max(touch, token)
        return <Pressable key={at} accessibilityRole="button" accessibilityLabel={t('setup.drawTake', { n: at + 1 })}
          onPress={() => onTake(at, { x: x - room / 2, y: y - room / 2, token, turn })}
          style={state => [{ position: 'absolute', left: x - side / 2, top: y - side / 2, width: side, height: side, borderRadius: side / 2,
            alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${turn}deg` }], opacity: state.pressed ? motion.pressedOpacity : 1 },
            focusStyle(palette, isFocused(state) && focusVisible)]}>
          <TokenBack size={token} />
        </Pressable>
      })}
    </Enter>
  </>
}
