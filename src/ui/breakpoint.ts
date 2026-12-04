// The phone layout by window width, never by device (docs/ui.md): a phone turned sideways and a
// narrow browser window get the same answer. Pieces and features read it through the hook.
import { useSyncExternalStore } from 'react'

import { breakpoint } from './theme'

const listeners = new Set<() => void>()
const notify = () => { listeners.forEach((listener) => listener()) }
const subscribe = (change: () => void) => {
  if (listeners.size === 0 && typeof window !== 'undefined') window.addEventListener('resize', notify)
  listeners.add(change)
  return () => {
    listeners.delete(change)
    if (listeners.size === 0 && typeof window !== 'undefined') window.removeEventListener('resize', notify)
  }
}

// The static export is drawn at width 0. Hydration must match it, or React keeps the export's
// phone styles while believing it drew the wide ones, so the real width arrives one render later.
// Pages opened inside the app read the real width at once.
export const useWindowWidth = (): number => useSyncExternalStore(subscribe, () => window.innerWidth, () => 0)

export const usePhone = (): boolean => useSyncExternalStore(subscribe, () => window.innerWidth < breakpoint.tablet, () => true)
