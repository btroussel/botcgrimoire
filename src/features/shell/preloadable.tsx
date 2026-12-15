// A screen whose code loads on first use, and can also load ahead of it. React.lazy suspends a
// screen's first render even when its code is already there, and React then holds the screen back
// until 300 ms after the empty fallback showed. So the first tap on New game, Scripts or a game's
// board sat still for a third of a second. Once loaded ahead, the screen draws on the tap.
import { lazy, useEffect, useState } from 'react'
import type { ComponentType } from 'react'

export interface Preload {
  readonly preload: () => Promise<unknown>
}

export const preloadable = <P extends object>(load: () => Promise<ComponentType<P>>) => {
  let loaded: ComponentType<P> | undefined
  let pending: Promise<ComponentType<P>> | undefined
  // A failed download is forgotten, so the next try fetches again.
  const preload = () => (pending ??= load().then(
    (component) => (loaded = component),
    (error: unknown) => {
      pending = undefined
      throw error
    },
  ))
  const Lazy = lazy(() => preload().then((component) => ({ default: component })))
  const Screen = (props: P) => {
    // Chosen once, so a screen that mounted lazily never remounts as the loaded component.
    const [Component] = useState<ComponentType<P>>(() => loaded ?? Lazy)
    return <Component {...props} />
  }
  return Object.assign(Screen, { preload })
}

// Loads every screen once the first page is up and the browser is idle, never in its way. The
// service worker downloads the same files for offline use anyway.
export const usePreload = (screens: readonly Preload[]) => {
  useEffect(() => {
    const run = () => { for (const screen of screens) void screen.preload().catch(() => {}) }
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(run, { timeout: 3_000 })
      return () => window.cancelIdleCallback(handle)
    }
    const timer = setTimeout(run, 1_500)
    return () => clearTimeout(timer)
  }, [screens])
}
