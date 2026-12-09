// Dragging a piece of the board: a placed reminder to another seat, or, while the seats are being
// arranged, a whole seat onto another seat or into a gap. Touch lifts it after a long press, so a
// tap still acts and a pan or a pinch that starts on it still moves the board; a mouse lifts it
// once it has moved a few pixels. While a piece is lifted the board holds still and the ring names
// the target under it. Letting go anywhere else, a second finger or Escape puts it back.
// The ring says what a press picked up from the element under it, so one set of handlers on the
// ring serves every piece. A press the ring marks as a hold lifts nothing: a touch long press on it
// acts once, through `onHold`, and the tap it would otherwise end in is dropped.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { HTMLAttributes } from 'react'

import type { SeatId } from '../../engine'

// What a press picked up: a seat's reminder chip, or with no chip the seat itself.
export interface Grab {
  readonly seat: SeatId
  readonly chip?: string
  readonly hold?: true // a touch long press acts on the seat instead of lifting it
}

export interface DragPoint<T> {
  readonly x: number // where the lifted piece's centre is drawn, in the ring's band
  readonly y: number
  readonly target?: T // where it would land; absent where letting go puts it back
}

export interface Lifted<T> {
  readonly grab: Grab
  readonly target: T | undefined
  readonly touch: boolean
}

interface Press {
  readonly pointer: number
  readonly grab: Grab
  readonly x: number
  readonly y: number
  readonly touch: boolean
  last: { x: number; y: number }
  timer?: ReturnType<typeof setTimeout>
  lifted?: true
  held?: true
}

const hold = 400 // ms, near the platforms' own long press
const touchSlop = 10 // px a finger may wander before the press is a pan, as Pressable allows
const mouseSlop = 5 // px, as the reference drawer

export const useBoardDrag = <T extends string | number>(
  grab: (pressed: Element) => Grab | undefined, // undefined: nothing here lifts, or dragging is off
  // `travel` is how far the pointer has come since the press, so a piece let go about where it was
  // lifted can go back however far above the finger it is drawn.
  locate: (clientX: number, clientY: number, touch: boolean, grab: Grab, travel: number) => DragPoint<T>,
  onDrop: (grab: Grab, to: T, at: { readonly x: number; readonly y: number }) => void,
  enabled: boolean,
  onLift?: () => void,
  onHold?: (grab: Grab) => void,
) => {
  const [lifted, setLifted] = useState<Lifted<T>>()
  const root = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const press = useRef<Press | undefined>(undefined)
  const point = useRef<DragPoint<T> | undefined>(undefined)
  const frame = useRef<number | undefined>(undefined)
  const pendingMove = useRef<{ x: number; y: number } | undefined>(undefined)
  // The click that follows a drag belongs to nothing it landed on: it would take a reminder off,
  // pick a seat or put a picked-up one down.
  const swallowClick = useRef(false)
  const latest = useRef({ grab, locate, onDrop, onLift, onHold })
  useLayoutEffect(() => { latest.current = { grab, locate, onDrop, onLift, onHold } })

  const cancelFrame = () => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    frame.current = undefined
    pendingMove.current = undefined
  }

  const follow = (clientX: number, clientY: number) => {
    const p = press.current
    if (!p) return
    const at = latest.current.locate(clientX, clientY, p.touch, p.grab, Math.hypot(clientX - p.x, clientY - p.y))
    point.current = at
    if (ghost.current) ghost.current.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`
    setLifted(current => current && current.target !== at.target ? { ...current, target: at.target } : current)
  }
  const lift = (p: Press) => {
    p.lifted = true
    clearTimeout(p.timer)
    latest.current.onLift?.()
    // Capture keeps a mouse drag attached once it leaves the ring.
    try { root.current?.setPointerCapture(p.pointer) } catch { /* the pointer has already gone */ }
    setLifted({ grab: p.grab, target: undefined, touch: p.touch })
    follow(p.last.x, p.last.y)
  }
  // The press stays until the finger lifts, so the browser's long-press menu is still held off.
  const holdDown = (p: Press) => {
    p.held = true
    swallowClick.current = true
    latest.current.onHold?.(p.grab)
  }
  const end = (drop: boolean) => {
    cancelFrame()
    const p = press.current
    press.current = undefined
    if (!p) return
    clearTimeout(p.timer)
    if (!p.lifted) return
    swallowClick.current = true
    setLifted(undefined)
    const at = point.current
    point.current = undefined
    if (root.current?.hasPointerCapture(p.pointer)) root.current.releasePointerCapture(p.pointer)
    if (drop && at?.target !== undefined) latest.current.onDrop(p.grab, at.target, at)
  }
  const endRef = useRef(end)
  useLayoutEffect(() => { endRef.current = end })

  // The lifted piece is drawn where the pointer is before its first paint.
  useLayoutEffect(() => {
    if (lifted && ghost.current && point.current) ghost.current.style.transform = `translate3d(${point.current.x}px, ${point.current.y}px, 0)`
  }, [lifted])
  useEffect(() => { if (!enabled) endRef.current(false) }, [enabled])
  useEffect(() => () => {
    clearTimeout(press.current?.timer)
    cancelFrame()
  }, [])
  // Any new press, anywhere, starts a new gesture; a second finger is a pinch.
  useEffect(() => {
    if (!enabled) return
    const another = (event: PointerEvent) => {
      swallowClick.current = false
      if (press.current && event.pointerId !== press.current.pointer) endRef.current(false)
    }
    const keyed = () => { swallowClick.current = false }
    document.addEventListener('pointerdown', another, true)
    document.addEventListener('keydown', keyed, true)
    return () => {
      document.removeEventListener('pointerdown', another, true)
      document.removeEventListener('keydown', keyed, true)
    }
  }, [enabled])
  // The click is stopped on the window, ahead of every listener on the page: the board's own
  // click-away listeners would otherwise hear it before the ring could.
  useEffect(() => {
    const swallow = (event: MouseEvent) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    window.addEventListener('click', swallow, true)
    return () => window.removeEventListener('click', swallow, true)
  }, [])
  const isLifted = lifted !== undefined
  // Browsers only let a page stop a scroll from a listener that is neither passive nor added
  // mid-gesture, so this one stays attached while drag is enabled and detaches otherwise.
  useEffect(() => {
    const node = root.current
    if (!node || (!enabled && !isLifted)) return
    const still = (event: TouchEvent) => { if (press.current?.lifted) event.preventDefault() }
    node.addEventListener('touchmove', still, { passive: false })
    return () => node.removeEventListener('touchmove', still)
  }, [enabled, isLifted])
  useEffect(() => {
    if (!isLifted) return
    const cancel = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return
      event.preventDefault()
      endRef.current(false)
    }
    // Captured, so Escape puts the piece back before it closes anything under it.
    document.addEventListener('keydown', cancel, true)
    window.addEventListener('blur', cancel)
    return () => {
      document.removeEventListener('keydown', cancel, true)
      window.removeEventListener('blur', cancel)
    }
  }, [isLifted])

  const handlers: HTMLAttributes<HTMLDivElement> = {
    onPointerDown: event => {
      if (press.current || !enabled || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return
      const grabbed = latest.current.grab(event.target)
      const touch = event.pointerType !== 'mouse'
      if (!grabbed || (grabbed.hold && !touch)) return
      const x = event.clientX
      const y = event.clientY
      const p: Press = { pointer: event.pointerId, grab: grabbed, x, y, touch, last: { x, y } }
      if (p.touch) p.timer = setTimeout(() => { if (press.current === p) { if (p.grab.hold) holdDown(p); else lift(p) } }, hold)
      press.current = p
    },
    onPointerMove: event => {
      const p = press.current
      if (!p || event.pointerId !== p.pointer || p.held) return
      if (p.lifted) {
        pendingMove.current = { x: event.clientX, y: event.clientY }
        if (frame.current === undefined) {
          frame.current = requestAnimationFrame(() => {
            frame.current = undefined
            const move = pendingMove.current
            pendingMove.current = undefined
            if (move) follow(move.x, move.y)
          })
        }
        return
      }
      p.last = { x: event.clientX, y: event.clientY }
      const moved = Math.hypot(event.clientX - p.x, event.clientY - p.y)
      if (p.touch) { if (moved > touchSlop) end(false) } // a pan or a pinch, the board's own
      else if (event.buttons === 0) end(false) // let go outside the page
      else if (moved > mouseSlop) lift(p)
    },
    onPointerUp: event => {
      const p = press.current
      if (!p || event.pointerId !== p.pointer) return
      cancelFrame()
      if (p.lifted) follow(event.clientX, event.clientY)
      end(true)
    },
    onPointerCancel: event => { if (event.pointerId === press.current?.pointer) end(false) },
    onLostPointerCapture: event => {
      // A finger first captures the piece under it; that capture moving to the ring is no loss.
      if (event.target === event.currentTarget && event.pointerId === press.current?.pointer) end(false)
    },
    // A long press on a phone would open the browser's menu, and an image would start its own drag.
    onContextMenu: event => { if (press.current?.touch) event.preventDefault() },
    onDragStart: event => { if (press.current) event.preventDefault() },
  }
  return { lifted, root, ghost, handlers }
}
