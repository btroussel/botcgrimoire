// Reduced motion, read from the browser once and watched. Under it every duration becomes 0
// except a short fade so a change is still seen to happen. Web only, so the
// media query is the source; the RN accessibility API answers nothing useful on the web.
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ViewInstance } from 'react-native'

import { domElement } from './focus'
import { motion } from './theme'

// One media query for the page, asked for on first use: every token and sheet reads it, and
// each would otherwise build its own. The prerendered page assumed no preference, so hydration
// starts there and React then moves to the browser's answer.
let query: MediaQueryList | undefined
const media = (): MediaQueryList | undefined => {
  if (!query && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    query = window.matchMedia('(prefers-reduced-motion: reduce)')
  }
  return query
}
const subscribe = (onChange: () => void) => {
  const q = media()
  q?.addEventListener('change', onChange)
  return () => q?.removeEventListener('change', onChange)
}
const reducedNow = () => media()?.matches ?? false

export const useReducedMotion = (): boolean => useSyncExternalStore(subscribe, reducedNow, () => false)

// The duration a piece should actually run: `fade` marks an opacity-only change.
export const durationFor = (ms: number, reduced: boolean, fade = false): number =>
  reduced ? (fade ? motion.duration.fade : 0) : ms

// The hidden face is mounted only at the edge, so a private reveal and a spectator's
// turn both run in two halves. Holding the last frame covers the handoff between them.
export const turnToken = (disc: HTMLElement, back: boolean, reduced: boolean, delay = 0) =>
  disc.animate?.(reduced ? [{ opacity: back ? 1 : 0 }, { opacity: back ? 0 : 1 }] : [
    { transform: `perspective(900px) rotateY(${back ? 0 : -90}deg) scale(${back ? 1 : 1.04})` },
    { transform: `perspective(900px) rotateY(${back ? 90 : 0}deg) scale(${back ? 1.04 : 1})` },
  ], {
    duration: reduced ? motion.duration.fade / 2 : back ? motion.duration.flipOut : motion.duration.flipIn,
    easing: reduced ? 'linear' : back ? motion.css.easeIn : motion.css.ease,
    delay: back && !reduced ? delay : 0,
    fill: 'forwards',
  })

// CSS reverses an interrupted transition from its current frame. Keep the closing
// window mounted only for its own transitions, never for a timer or an animated child.
export const usePresence = (visible: boolean, kind: 'dialog' | 'drawer' = 'dialog') => {
  const ref = useRef<ViewInstance>(null)
  const [mounted, setMounted] = useState(visible)
  if (visible && !mounted) setMounted(true)
  useLayoutEffect(() => {
    if (visible || !mounted) return
    const runs = domElement(ref.current)?.getAnimations?.() ?? []
    let active = true
    void Promise.allSettled(runs.map(run => run.finished)).then(() => {
      if (active) setMounted(false)
    })
    return () => { active = false }
  }, [visible, mounted])
  const closing = !visible
  return {
    mounted,
    windowRef: ref,
    surface: { dataSet: { surface: kind, closing } } as object,
    // Pressable adds a tab stop even with focusable=false. The modal would focus its
    // full-screen shade first, drawing a blue frame around the page in WebKit.
    backdrop: { 'aria-hidden': true, 'data-shade': mounted ? '' : undefined, 'data-closing': closing },
  }
}
