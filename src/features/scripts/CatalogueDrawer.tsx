// The phone catalogue's frame: paper anchored at the foot of the composer that rests on one of
// three stops (drawerStops). Its head drags it, as the board's reference tabs drag theirs, and
// carries the bar that opens it, so a tap, the keys and a screen reader reach every stop without
// a drag. There is no scrim at half height: the sheet above stays readable and keeps its taps.
// While closed, what lies under the bar is inert, so focus never lands on a hidden control.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { HTMLAttributes, ReactNode } from 'react'
import { Animated, StyleSheet, View } from 'react-native'
import type { EdgeInsets } from 'react-native-safe-area-context'

import { useReducedMotion } from '../../ui/motion'
import { PaperTexture } from '../../ui/PaperTexture'
import { hairline, motion, palette, radius, shadows, space } from '../../ui/theme'
import type { Stop, StopHeights } from './drawerStops'
import { heightOf, settleStop, stepStop } from './drawerStops'

interface Props {
  readonly stop: Stop
  readonly heights: StopHeights
  readonly onStop: (stop: Stop) => void
  readonly onHeadHeight: (height: number) => void // the bar, so the composer knows the closed height
  readonly insets: EdgeInsets
  readonly label: string
  readonly head: ReactNode
  readonly controls: ReactNode
  readonly children: ReactNode
}

// A finger that rests before lifting has stopped the flick.
const flickPause = 80
const dragFrom = 5

export const CatalogueDrawer = ({ stop, heights, onStop, onHeadHeight, insets, label, head, controls, children }: Props) => {
  const reduced = useReducedMotion()
  const [height] = useState(() => new Animated.Value(heightOf(stop, heights)))
  const current = useRef(heightOf(stop, heights))
  const aim = useRef(heightOf(stop, heights))
  const running = useRef<Animated.CompositeAnimation | undefined>(undefined)
  const shown = useRef(stop)
  const drag = useRef<{ y: number; from: number; moved: boolean; last: number; at: number; velocity: number } | undefined>(undefined)
  const frame = useRef<number | undefined>(undefined)
  const pending = useRef<number | undefined>(undefined)
  const suppressClick = useRef(false)

  const cancelFrame = useCallback(() => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    frame.current = undefined
    pending.current = undefined
  }, [])
  const write = useCallback((value: number) => { current.current = value; height.setValue(value) }, [height])
  const animate = useCallback((target: number, jump = false) => {
    cancelFrame()
    running.current?.stop()
    running.current = undefined
    aim.current = target
    if (jump || reduced) { write(target); return }
    const run = Animated.timing(height, { toValue: target, duration: motion.duration.drawer, easing: motion.ease, useNativeDriver: false })
    running.current = run
    const listener = height.addListener(({ value }) => { current.current = value })
    run.start(() => {
      height.removeListener(listener)
      if (running.current === run) running.current = undefined
    })
  }, [cancelFrame, height, reduced, write])

  // A new stop moves the drawer there. The same stop at a new height, the keyboard rising under a
  // search, follows at once, so the list never reaches under the keyboard while it settles.
  useLayoutEffect(() => {
    if (drag.current?.moved) return
    const target = heightOf(stop, heights)
    const moved = shown.current !== stop
    shown.current = stop
    if (target !== aim.current || moved) animate(target, !moved && running.current === undefined)
  }, [stop, heights, animate])

  const settle = (velocity: number) => {
    const target = settleStop(current.current, velocity, heights)
    shown.current = target
    animate(heightOf(target, heights))
    if (target !== stop) onStop(target)
  }
  // The drag follows the pointer on the window from the moment it goes down on the head, since a
  // quick first move can leave the head before it counts as a drag. Nothing is captured, so a
  // press that never moves stays the bar's own tap.
  const release = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => {
    release.current?.()
    running.current?.stop()
    running.current = undefined
    cancelFrame()
  }, [cancelFrame])
  const handlers: HTMLAttributes<HTMLDivElement> = {
    onPointerDown: down => {
      if (down.button !== 0 || !down.isPrimary) return
      release.current?.()
      suppressClick.current = false
      const start = { y: down.clientY, from: current.current, moved: false, last: down.clientY, at: down.timeStamp, velocity: 0 }
      drag.current = start
      const move = (event: PointerEvent) => {
        if (event.pointerId !== down.pointerId) return
        const delta = start.y - event.clientY
        if (!start.moved && Math.abs(delta) < dragFrom) return
        event.preventDefault()
        if (!start.moved) {
          start.moved = true
          running.current?.stop()
          running.current = undefined
        }
        suppressClick.current = true
        const elapsed = event.timeStamp - start.at
        if (elapsed > 0) start.velocity = (start.last - event.clientY) / elapsed
        start.last = event.clientY
        start.at = event.timeStamp
        pending.current = Math.max(heights.closed, Math.min(heights.full, start.from + delta))
        if (frame.current === undefined) {
          frame.current = requestAnimationFrame(() => {
            frame.current = undefined
            const next = pending.current
            pending.current = undefined
            if (next !== undefined) write(next)
          })
        }
      }
      const end = (event: PointerEvent) => {
        if (event.pointerId !== down.pointerId) return
        const flushed = pending.current
        release.current?.()
        if (!start.moved) return
        if (flushed !== undefined) write(flushed)
        // A drag the browser cancelled was not the Storyteller's choice: it goes back where it began.
        if (event.type === 'pointercancel') animate(heightOf(stop, heights))
        else settle(event.timeStamp - start.at <= flickPause ? start.velocity : 0)
      }
      window.addEventListener('pointermove', move, { passive: false })
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)
      release.current = () => {
        cancelFrame()
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
        release.current = undefined
        drag.current = undefined
      }
    },
    onClickCapture: event => {
      if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false }
    },
    onKeyDown: event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      onStop(stepStop(stop, event.key === 'ArrowUp' ? 1 : -1, heights))
    },
  }

  return (
    <Animated.View role="region" aria-label={label} style={[styles.drawer, { height, paddingBottom: insets.bottom,
      paddingLeft: insets.left, paddingRight: insets.right, borderTopColor: palette.parchmentShade }]}>
      <PaperTexture page />
      <View id="script-catalogue-head" onLayout={event => onHeadHeight(event.nativeEvent.layout.height)}>
        {/* Only the grip and toggle drag. The field keeps its caret, arrow keys and text selection. */}
        <div {...handlers} style={dragSurface}>
          <View style={[styles.grabber, { backgroundColor: palette.parchmentShade }]} />
        </div>
        <View style={styles.bar}>
          <div {...handlers} style={{ ...dragSurface, flex: stop === 'closed' ? 1 : 'none' }}>
            {head}
          </div>
          {stop !== 'closed' && (
            <div style={{ display: 'flex', flex: 1, minWidth: 0, alignItems: 'center' }}>{controls}</div>
          )}
        </View>
      </View>
      <div inert={stop === 'closed'} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, position: 'relative' }}>
        {children}
      </div>
    </Animated.View>
  )
}

const dragSurface = { display: 'flex', flexDirection: 'column', minWidth: 0, touchAction: 'none', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none' } as const

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs, paddingBottom: space.xs },
  drawer: {
    position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden', backgroundColor: palette.parchment,
    borderTopWidth: hairline, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, boxShadow: shadows.sheet,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginVertical: space.xs + space.xxs },
})
