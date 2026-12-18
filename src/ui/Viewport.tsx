import { createContext, useContext, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

interface Viewport {
  readonly width: number
  readonly height: number
  readonly top: number
  readonly left: number
}

const initialViewport: Viewport = { width: 0, height: 0, top: 0, left: 0 }
const ViewportContext = createContext(initialViewport)

const isTextField = (element: Element | null): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement

// Scroll the field's own containers. Scrolling the document would also move the board
// and its fixed controls when Safari pans the viewport above the keyboard.
const revealInput = () => {
  const input = document.activeElement
  if (!isTextField(input)) return
  for (let parent = input.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (parent.scrollHeight <= parent.clientHeight || !/auto|scroll/.test(getComputedStyle(parent).overflowY)) continue
    const field = input.getBoundingClientRect()
    const bounds = parent.getBoundingClientRect()
    const top = bounds.top + 8
    const bottom = bounds.bottom - 8
    if (field.top < top) parent.scrollTop += field.top - top
    else if (field.bottom > bottom) parent.scrollTop += Math.min(field.bottom - bottom, field.top - top)
  }
}

export const ViewportProvider = ({ children }: { readonly children: ReactNode }) => {
  // Match the static export until hydration completes, then measure the browser. The first
  // measure runs before the page is painted and takes taps: a passive effect's update waited
  // behind the rest of hydration, and on a slow device a screen opened by an early tap was laid
  // out for a page 0 wide, a phone's drawer on a desktop until the measure landed.
  const [viewport, setViewport] = useState(initialViewport)

  useLayoutEffect(() => {
    const visual = window.visualViewport
    const update = () => {
      // Pinch zoom magnifies the existing layout; it must not shrink or recenter it.
      if (visual && Math.abs(visual.scale - 1) > 0.01) return
      const next = visual
        ? { width: visual.width, height: visual.height, top: visual.offsetTop, left: visual.offsetLeft }
        : { width: window.innerWidth, height: window.innerHeight, top: 0, left: 0 }
      setViewport(previous => previous.width === next.width && previous.height === next.height
        && previous.top === next.top && previous.left === next.left ? previous : next)
    }
    update()
    window.addEventListener('resize', update)
    visual?.addEventListener('resize', update)
    visual?.addEventListener('scroll', update)
    return () => {
      window.removeEventListener('resize', update)
      visual?.removeEventListener('resize', update)
      visual?.removeEventListener('scroll', update)
    }
  }, [])

  useEffect(() => {
    let frame = 0
    const focus = () => {
      if (!isTextField(document.activeElement)) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(revealInput)
    }
    document.addEventListener('focusin', focus)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('focusin', focus)
    }
  }, [])

  useLayoutEffect(() => {
    if (!isTextField(document.activeElement)) return
    const frame = requestAnimationFrame(revealInput)
    return () => cancelAnimationFrame(frame)
  }, [viewport.width, viewport.height, viewport.top, viewport.left])

  return <ViewportContext value={viewport}>{children}</ViewportContext>
}

export const useViewport = () => useContext(ViewportContext)

// One shared resize listener and cached size snapshot for the layout viewport. SSR and hydration
// start at 0x0 to match the exported page; client navigations read the real dimensions at once.
const emptyLayout = { width: 0, height: 0 } as const
let layoutSize: { readonly width: number; readonly height: number } = emptyLayout
const layoutListeners = new Set<() => void>()
const notifyLayout = () => {
  const width = window.innerWidth
  const height = window.innerHeight
  if (layoutSize.width === width && layoutSize.height === height) return
  layoutSize = { width, height }
  layoutListeners.forEach((listener) => listener())
}
const subscribeLayout = (listener: () => void) => {
  if (layoutListeners.size === 0 && typeof window !== 'undefined') window.addEventListener('resize', notifyLayout)
  layoutListeners.add(listener)
  return () => {
    layoutListeners.delete(listener)
    if (layoutListeners.size === 0 && typeof window !== 'undefined') window.removeEventListener('resize', notifyLayout)
  }
}
const getLayoutSnapshot = () => {
  if (typeof window === 'undefined') return emptyLayout
  const width = window.innerWidth
  const height = window.innerHeight
  if (layoutSize.width !== width || layoutSize.height !== height) layoutSize = { width, height }
  return layoutSize
}
const getLayoutServerSnapshot = () => emptyLayout

// The seating ring follows the page, not the smaller view above the keyboard.
// React Native Web's window dimensions also follow visualViewport on phones.
export const useLayoutViewport = () => useSyncExternalStore(subscribeLayout, getLayoutSnapshot, getLayoutServerSnapshot)
