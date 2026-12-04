// Which nomination's count the Storyteller has open. It is screen state, not an edit, so it stays
// out of the log. It is kept where every window of the app on this device can read it: a reload,
// such as the automatic update, reopens the controls on the same nomination instead of stranding
// its hands, and the spectator view shows the count that is really open.
import type { EventId } from '../engine'
import { asEventId } from '../engine'

const key = (game: string) => `botc-open-nomination:${game}`

export const readOpenBallot = (game: string | undefined): EventId | undefined => {
  if (!game) return undefined
  try {
    // A tab opened before the ballot moved here still holds its own in the tab's storage.
    const saved = localStorage.getItem(key(game)) ?? sessionStorage.getItem(key(game))
    return saved === null ? undefined : asEventId(Number(saved))
  } catch { return undefined }
}

export const writeOpenBallot = (game: string, id: EventId | undefined) => {
  try {
    sessionStorage.removeItem(key(game))
    if (id === undefined) localStorage.removeItem(key(game))
    else localStorage.setItem(key(game), String(id))
  } catch { /* private windows can refuse storage; the controls then close on reload */ }
}

// Another window's change arrives as a storage event; a window never hears its own.
export const watchOpenBallot = (game: string, changed: () => void): (() => void) => {
  const heard = (event: StorageEvent) => { if (event.key === null || event.key === key(game)) changed() }
  window.addEventListener('storage', heard)
  return () => window.removeEventListener('storage', heard)
}
