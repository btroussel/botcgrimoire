// The play time since the last checkpoint, kept as the page is hidden or closed. The checkpoint
// itself is a game write, which reads the stored copy before it writes, and a closing page is gone
// before that read is answered. Local storage writes at once, so the span waits here and joins
// the stored game the next time the app starts.
import type { GameId } from './saved'

export interface PlayTail {
  readonly id: GameId
  readonly start: number
  readonly end: number
}

const prefix = 'botc-play-tail:'
const value = (tail: PlayTail) => `${tail.start},${tail.end}`

// One span per game. A page that kept an earlier one and lived on has saved it the usual way.
export const keepPlayTail = (tail: PlayTail) => {
  try {
    localStorage.setItem(prefix + tail.id, value(tail))
  } catch { /* private windows can refuse storage; the span is lost, as it was before */ }
}

export const readPlayTails = (): readonly PlayTail[] => {
  const tails: PlayTail[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      const [start, end] = (localStorage.getItem(key) ?? '').split(',').map(Number)
      if (Number.isFinite(start) && Number.isFinite(end)) tails.push({ id: key.slice(prefix.length) as GameId, start: start!, end: end! })
    }
  } catch { /* no storage, nothing kept */ }
  return tails
}

// Only a span still as it was read: another window may have kept a newer one since.
export const dropPlayTails = (tails: readonly PlayTail[]) => {
  try {
    for (const tail of tails) {
      if (localStorage.getItem(prefix + tail.id) === value(tail)) localStorage.removeItem(prefix + tail.id)
    }
  } catch { /* nothing to drop */ }
}
