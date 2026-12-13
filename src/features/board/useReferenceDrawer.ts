import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { HTMLAttributes, RefObject } from 'react'
import { boardLayoutFor, referenceCompactWidth, referenceMaximumWidth, referenceSettledWidth } from './boardLayout'
import { useReducedMotion } from '../../ui/motion'
import { motion } from '../../ui/theme'

// Pointer capture keeps a horizontal drag attached when it leaves the drawer.
// Coalescing pointer events avoids rendering every hardware sample.
// Width updates write straight to the drawer's DOM through `onFrame` so React only redraws
// when crossing the open or compact threshold, or when the board itself reserves a new width.
export const useReferenceDrawer = (
  open: boolean,
  viewport: number,
  upright: boolean,
  onOpen: () => void,
  onClose: () => void,
  onReserve: (width: number) => void,
  onFrame: RefObject<((width: number) => void) | undefined>,
) => {
  const maximum = referenceMaximumWidth(viewport)
  const compactWidth = Math.min(referenceCompactWidth(viewport), maximum)
  const reduced = useReducedMotion()
  const [hasWidth, setHasWidth] = useState(false)
  const [compact, setCompact] = useState(true)
  const [dragging, setDragging] = useState(false)
  const current = useRef(0)
  const widthRef = useRef(0)
  const lastReserved = useRef<number | undefined>(undefined)
  const preferred = useRef<'compact' | 'full'>('compact')
  const frame = useRef<number | undefined>(undefined)
  const pending = useRef<number | undefined>(undefined)
  const drag = useRef<{ x: number; y: number; width: number; moved: boolean } | undefined>(undefined)
  const suppressClick = useRef(false)
  const stop = useCallback(() => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    frame.current = undefined
    pending.current = undefined
  }, [])
  const state = useRef({ open, viewport, upright, maximum, compactWidth, onOpen, onClose, onReserve })
  useLayoutEffect(() => {
    state.current = { open, viewport, upright, maximum, compactWidth, onOpen, onClose, onReserve }
    const layout = boardLayoutFor(viewport, current.current, upright)
    widthRef.current = layout.referenceWidth
    onFrame.current?.(layout.referenceWidth)
    setHasWidth(layout.referenceWidth > 0)
    setCompact(layout.referenceWidth <= compactWidth || maximum <= compactWidth)
    if (layout.reservedWidth !== lastReserved.current) {
      lastReserved.current = layout.reservedWidth
      onReserve(layout.reservedWidth)
    }
  }, [open, viewport, upright, maximum, compactWidth, onOpen, onClose, onReserve, onFrame])
  const write = useCallback((value: number) => {
    current.current = value
    const s = state.current
    const layout = boardLayoutFor(s.viewport, value, s.upright)
    widthRef.current = layout.referenceWidth
    onFrame.current?.(layout.referenceWidth)
    const nextOpen = layout.referenceWidth > 0
    const nextCompact = layout.referenceWidth <= s.compactWidth || s.maximum <= s.compactWidth
    setHasWidth(previous => previous === nextOpen ? previous : nextOpen)
    setCompact(previous => previous === nextCompact ? previous : nextCompact)
    if (layout.reservedWidth !== lastReserved.current) {
      lastReserved.current = layout.reservedWidth
      s.onReserve(layout.reservedWidth)
    }
  }, [onFrame])
  const animate = useCallback((target: number) => {
    stop()
    const from = current.current
    if (reduced || Math.abs(target - from) < 1) { write(target); return }
    // A small correction after a drag should settle sooner than a whole opening.
    const duration = motion.duration.drawer * Math.min(1, 0.5 + Math.abs(target - from) / (2 * Math.max(1, state.current.compactWidth)))
    const started = performance.now()
    const tick = (now: number) => {
      const time = Math.max(0, Math.min(1, (now - started) / duration))
      write(from + (target - from) * motion.ease(time))
      if (time < 1) frame.current = requestAnimationFrame(tick)
      else frame.current = undefined
    }
    frame.current = requestAnimationFrame(tick)
  }, [reduced, stop, write])
  useLayoutEffect(() => {
    if (!drag.current?.moved) animate(open ? preferred.current === 'full' ? maximum : compactWidth : 0)
  }, [open, maximum, compactWidth, animate])
  useEffect(() => stop, [stop])

  const settle = useCallback((value: number) => {
    const s = state.current
    const target = referenceSettledWidth(value, s.maximum, s.compactWidth)
    if (target === 0) { s.onClose(); animate(0) }
    else { preferred.current = target > s.compactWidth ? 'full' : 'compact'; s.onOpen(); animate(target) }
  }, [animate])
  const handlers = useMemo<HTMLAttributes<HTMLDivElement>>(() => ({
    onPointerDown: event => {
      if (event.button !== 0 || !event.isPrimary) return
      suppressClick.current = false
      drag.current = { x: event.clientX, y: event.clientY, width: current.current, moved: false }
    },
    onPointerMove: event => {
      const start = drag.current
      if (!start) return
      const delta = start.x - event.clientX
      // A vertical gesture belongs to the reference's native scroll container.
      if (!start.moved && Math.abs(event.clientY - start.y) > Math.max(5, Math.abs(delta))) {
        drag.current = undefined
        return
      }
      if (!start.moved && Math.abs(delta) < 5) return
      event.preventDefault()
      // A tap on another tab or a vertical scroll must not freeze a slide halfway.
      if (!start.moved) {
        stop()
        start.width = current.current
        start.moved = true
        event.currentTarget.setPointerCapture(event.pointerId)
        setDragging(true)
        state.current.onOpen()
      }
      suppressClick.current = true
      pending.current = Math.max(0, Math.min(state.current.maximum, start.width + delta))
      if (frame.current === undefined) {
        frame.current = requestAnimationFrame(() => {
          frame.current = undefined
          const next = pending.current
          pending.current = undefined
          if (next !== undefined) write(next)
        })
      }
    },
    onPointerUp: event => {
      const start = drag.current
      if (!start) return
      const next = Math.max(0, Math.min(state.current.maximum, start.width + start.x - event.clientX))
      drag.current = undefined
      setDragging(false)
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
      if (start.moved) { stop(); write(next); settle(next) }
    },
    onPointerCancel: () => {
      const start = drag.current
      drag.current = undefined
      setDragging(false)
      if (start?.moved) settle(start.width)
    },
    onLostPointerCapture: event => {
      // Touch initially captures the child under the finger. Ignore its bubbled release
      // when the drag transfers capture to the binding.
      if (event.target !== event.currentTarget) return
      if (!drag.current) return
      const start = drag.current
      drag.current = undefined
      setDragging(false)
      if (start.moved) settle(start.width)
    },
    onClickCapture: event => {
      if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false }
    },
  }), [settle, stop, write])
  const keyboard = useCallback<NonNullable<HTMLAttributes<HTMLDivElement>['onKeyDown']>>(event => {
    const s = state.current
    let next: number
    if (event.key === 'ArrowLeft') next = s.open ? s.maximum : s.compactWidth
    else if (event.key === 'ArrowRight') next = s.open && preferred.current === 'full' ? s.compactWidth : 0
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = s.maximum
    else return
    event.preventDefault()
    settle(next)
  }, [settle])
  return { hasWidth, compact, widthRef, maximum, compactWidth, dragging, handlers, keyboard }
}
