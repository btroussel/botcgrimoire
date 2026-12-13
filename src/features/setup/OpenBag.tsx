// The heap moves in its own coordinates. Paint it straight onto the buttons so neither a shake
// nor a finger in the bag makes React draw the whole screen on every frame.
import { useIsFocused } from 'expo-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'

import { focusRing, motion, palette } from '../../ui/theme'
import { BagCloth } from './BagCloth'
import type { Tug } from './BagCloth'
import { bagToken, dragTo, grab, joltPile, letGo, lift, mixPile, mouthShare, openPile, posePile, stepPile, stir } from './bagPile'
import type { Disc } from './bagPile'
import { mixAbove, shakePush, useShake } from './shake'
import type { SpreadProps } from './Spread'
import { TokenBack } from './TokenBack'

const reference = 320
const R = reference * mouthShare
// Slop is in screen pixels. Starting near the seam must still take a deliberate pull.
const slop = 8

interface Press {
  readonly id: number
  readonly startX: number
  readonly startY: number
  readonly baseLeft: number
  readonly baseTop: number
  readonly target: Disc | undefined
  readonly offX: number
  readonly offY: number
  x: number
  y: number
  moved: boolean
  outside: boolean
}

const discCss = `
.draw-disc {
  position: absolute; top: 0; left: 0; border: 0; padding: 0; border-radius: 50%;
  background: none; cursor: grab; outline: none; -webkit-tap-highlight-color: transparent;
  pointer-events: none;
}
/* WebKit hits the corners of a tilted button. Clip just its touch surface so the shadow stays whole. */
.draw-disc::before {
  content: ""; position: absolute; inset: 0; clip-path: circle(50%); pointer-events: auto;
}
.draw-disc:focus-visible { outline: ${focusRing.width}px solid ${palette.accent}; outline-offset: ${focusRing.offset}px; }
.draw-disc > div {
  pointer-events: none; border-radius: 50%;
  transition: scale ${motion.duration.release}ms, box-shadow ${motion.duration.release}ms;
}
@media (hover: hover) {
  .draw-disc:hover > div { scale: 1.055; box-shadow: 0 5px 8px #09000c80; }
}
.draw-disc[data-held] > div { scale: 1.12; box-shadow: 0 9px 14px #09000cbf; }
.draw-disc[data-held="out"] > div { scale: 1.18; box-shadow: 0 15px 20px #12040aba; }
`

export const OpenBag = ({ room, free, taken, t, onTake, onPull, onMotion }: SpreadProps) => {
  const scale = room / reference
  const [pile] = useState(() => {
    const places = free.flatMap((open, at) => open ? [at] : [])
    return openPile(places, R, bagToken(R, places.length), Math.random)
  })
  // Keep the tab order even as the pile changes layers.
  const [places] = useState(() => [...pile.discs])
  const sway = useRef<HTMLDivElement>(null)
  const tug = useRef<Tug>(null)
  const discs = useRef(new Map<number, HTMLButtonElement>())
  const press = useRef<Press | undefined>(undefined)
  const loop = useRef({ frame: 0, last: 0, swayX: 0, swayY: 0, vx: 0, vy: 0, mixed: -Infinity })
  const leaving = taken !== undefined
  const D = Math.round(pile.token * scale)

  const paint = () => {
    const poses = posePile(pile)
    for (const d of pile.discs) {
      const el = discs.current.get(d.at), pose = poses.get(d.at)
      if (!el || !pose) continue
      const held = press.current?.target === d
      const [x, y] = pose.toward
      const height = 1 + Math.min(pose.level, 3) * 0.012 + d.hop * 0.006
      const tilt = held ? 'rotateX(10deg)' : `rotate3d(${y}, ${-x}, 0, ${pose.tilt}deg)`
      el.style.transform = `translate3d(${(R + d.x) * scale - D / 2}px, ${(R + d.y) * scale - D / 2}px, 0)
        perspective(${D * 6}px) ${tilt} scale(${height}) rotate(${d.turn}deg)`
      el.style.zIndex = String(held ? 100 : d.z)
      const shade = el.lastElementChild as HTMLElement
      shade.style.opacity = String(held ? 0 : Math.min(0.3, 0.03 + pose.cover * 0.27))
    }
    const l = loop.current
    if (sway.current) sway.current.style.transform = `translate(${l.swayX}px, ${l.swayY}px)`
  }

  const frame = (time: number) => {
    const l = loop.current
    const steps = l.last ? Math.min(3, Math.round((time - l.last) / (1000 / 60))) : 1
    if (steps) l.last = time
    for (let i = 0; i < steps; i++) {
      const p = press.current
      if (p && pile.drag) dragTo(pile, p.x + p.offX, p.y + p.offY)
      stepPile(pile)
      l.vx = (l.vx - l.swayX * 0.2) * 0.72; l.vy = (l.vy - l.swayY * 0.2) * 0.72
      l.swayX = Math.max(-10, Math.min(10, l.swayX + l.vx)); l.swayY = Math.max(-10, Math.min(10, l.swayY + l.vy))
    }
    const swaying = Math.abs(l.swayX) + Math.abs(l.swayY) + Math.abs(l.vx) + Math.abs(l.vy) > 0.05
    const held = press.current?.moved && pile.drag
    const flexing = held ? tug.current?.(held.x / R, held.y / R) : tug.current?.(0, 0)
    if (!pile.asleep || swaying || flexing) l.frame = requestAnimationFrame(frame)
    else l.last = l.frame = l.swayX = l.swayY = l.vx = l.vy = 0
    paint()
  }
  const kick = () => {
    const l = loop.current
    if (!l.frame) l.frame = requestAnimationFrame(frame)
  }
  useLayoutEffect(() => {
    const l = loop.current
    paint()
    if (!leaving && !pile.asleep) kick()
    return () => { cancelAnimationFrame(l.frame); l.last = l.frame = 0 }
    // A resize changes the scale of the running simulation, never whose token is in hand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, leaving])

  const routeFocused = useIsFocused()
  useShake(routeFocused && !leaving && places.length > 1 ? onMotion : undefined, (ax, ay, az) => {
    const push = shakePush(ax, ay, az)
    if (!push || press.current) return
    const l = loop.current, now = performance.now()
    // Several sensor samples describe a single shake.
    if (push.strength > mixAbove && now - l.mixed > 500) {
      l.mixed = now
      mixPile(pile, Math.random)
    }
    joltPile(pile, push.fx, push.fy, push.strength, Math.random)
    l.vx += push.fx * 2.2; l.vy += push.fy * 2.2
    kick()
  })

  const take = (d: Disc, lifted = false) => {
    if (leaving || press.current) return
    const l = loop.current
    onTake(d.at, { x: d.x * scale + l.swayX, y: d.y * scale + l.swayY, token: lifted ? D * 1.18 : D, turn: d.turn })
  }

  // Pointer capture keeps a finger on the same token all the way out of the bag. The browser
  // picks the topmost visible button, including its tilt and any overlap with its neighbours.
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (leaving || press.current || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const box = event.currentTarget.getBoundingClientRect()
    const l = loop.current
    const baseLeft = box.left - l.swayX
    const baseTop = box.top - l.swayY
    const x = (event.clientX - box.left) / scale - R
    const y = (event.clientY - box.top) / scale - R
    const target = pile.discs.find(d => discs.current.get(d.at) === event.target)
    press.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, baseLeft, baseTop, x, y, target, moved: false, outside: false,
      offX: target ? target.x - x : 0, offY: target ? target.y - y : 0 }
    if (target) {
      discs.current.get(target.at)!.dataset.held = 'in'
      grab(pile, target)
      kick()
    }
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (!p || p.id !== event.pointerId) return
    // Measure intent against the screen, even if the bag is still swaying from a shake.
    if (!p.moved && Math.hypot(event.clientX - p.startX, event.clientY - p.startY) <= slop) return
    const l = loop.current
    const x = (event.clientX - (p.baseLeft + l.swayX)) / scale - R
    const y = (event.clientY - (p.baseTop + l.swayY)) / scale - R
    p.moved = true
    if (p.target) {
      const outside = Math.hypot(x, y) > R + 5
      if (outside !== p.outside) {
        p.outside = outside
        discs.current.get(p.target.at)!.dataset.held = outside ? 'out' : 'in'
        onPull(outside)
      }
    } else {
      stir(pile, { x, y, vx: x - p.x, vy: y - p.y })
      kick()
    }
    p.x = x; p.y = y
  }
  const cancel = () => {
    const p = press.current
    if (!p) return
    press.current = undefined
    if (p.target) discs.current.get(p.target.at)?.removeAttribute('data-held')
    if (p.outside) onPull(false)
    letGo(pile)
    kick()
  }
  const cancelRef = useRef(cancel)
  useLayoutEffect(() => { cancelRef.current = cancel })
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (!p || p.id !== event.pointerId) return
    move(event)
    cancel()
    if (p.target && (!p.moved || p.outside)) take(p.target, p.outside)
  }
  useEffect(() => {
    const stop = () => cancelRef.current()
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') stop() }
    document.addEventListener('keydown', escape)
    document.addEventListener('visibilitychange', stop)
    window.addEventListener('blur', stop)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('visibilitychange', stop)
      window.removeEventListener('blur', stop)
    }
  }, [])

  return <div ref={sway} style={{ position: 'absolute', inset: 0 }}>
    <style href="draw-disc" precedence="default">{discCss}</style>
    <BagCloth size={room} tug={tug} />
    <div onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onLostPointerCapture={event => { if (press.current?.id === event.pointerId) cancel() }}
      onPointerCancel={event => { if (press.current?.id === event.pointerId) cancel() }}
      style={{ position: 'absolute', inset: room / 2 - R * scale, borderRadius: '50%', touchAction: 'pinch-zoom', cursor: 'grab' }}>
      {places.map(d => d.at === taken ? null :
        <button key={d.at} type="button" className="draw-disc" aria-label={t('setup.drawTake', { n: d.at + 1 })}
          ref={el => { if (el) discs.current.set(d.at, el); else discs.current.delete(d.at) }}
          onFocus={() => { if (!press.current) { lift(pile, d, 10); kick() } }}
          onClick={event => { if (event.detail === 0) take(d) }}
          style={{ width: D, height: D }}>
          <div><TokenBack size={D} /></div>
          <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#10040a', pointerEvents: 'none' }} />
        </button>)}
    </div>
  </div>
}
