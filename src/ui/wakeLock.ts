// Keeps the screen awake on the web while a live game, draw or discovery turn is on screen.
// Browsers release a wake lock as soon as the tab hides, so the hook asks again when it returns
// and releases a lock that resolves after the screen leaves or hides.
import { useEffect } from 'react'

export const useWakeLock = (active: boolean) => {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || typeof document === 'undefined') return
    const wakeLock = navigator.wakeLock
    if (!wakeLock?.request) return
    let cancelled = false
    let requesting = false
    let sentinel: WakeLockSentinel | undefined

    const release = () => {
      const held = sentinel
      sentinel = undefined
      if (held && !held.released) void held.release().catch(() => {})
    }

    const acquire = () => {
      if (cancelled || requesting || sentinel || document.visibilityState !== 'visible') return
      requesting = true
      void wakeLock.request('screen').then(
        (held) => {
          requesting = false
          if (cancelled || document.visibilityState !== 'visible') {
            if (!held.released) void held.release().catch(() => {})
            return
          }
          sentinel = held
          held.addEventListener('release', () => {
            if (sentinel === held) sentinel = undefined
          }, { once: true })
        },
        () => {
          requesting = false
        },
      )
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire()
      else release()
    }

    acquire()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      release()
    }
  }, [active])
}
