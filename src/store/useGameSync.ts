import { useCallback, useEffect, useRef } from 'react'

import * as db from './db'
import type { GameId, SavedGame } from './saved'
import * as cursor from './session'
import type { Session } from './session'

export const useGameSync = (
  currentSession: () => Session | undefined,
  replace: (next: Session | undefined) => void,
  updateGame: (game: SavedGame, quiet?: boolean) => void,
  forgetGame: (id: GameId) => void,
) => {
  const otherWindows = useRef<BroadcastChannel | undefined>(undefined)
  const announce = useCallback((id: GameId) => otherWindows.current?.postMessage({ saved: id }), [])
  // Windows of the app on one device share the database and each writes a game whole, so a window
  // still holding an older copy must not put it back over newer edits (docs/store.md). A window's
  // write lands only while the stored copy is still `base`, the one its screen was built on. When
  // another window wrote first, that change and every change made after it on the same screen
  // are dropped, since each carries what this window saw, and the window shows the stored copy:
  // the Storyteller sees the other window's edits and taps again. Writes and reads run one at a
  // time. Every write, delete and import tells the other windows, which read the stored copy.
  const queue = useRef<Promise<void>>(Promise.resolve())
  // Per game, so a write for one game never compares against another's copy.
  const base = useRef(new Map<GameId, SavedGame>())
  const waiting = useRef<readonly { readonly id: GameId; readonly game: SavedGame }[]>([])
  const inTurn = useCallback((task: () => Promise<void>) => {
    queue.current = queue.current.then(task).catch(() => {})
  }, [])
  const show = useCallback((stored: SavedGame) => {
    const current = currentSession()
    if (current?.game.id !== stored.id) return
    base.current.set(stored.id, stored)
    if (db.sameRecord(stored, current.game)) return
    // A look back stays on its step while the log still reaches it.
    replace({ ...cursor.openSession(stored), ...(current.lookingAt !== undefined && current.lookingAt <= stored.log.length ? { lookingAt: current.lookingAt } : {}) })
    updateGame(stored)
  }, [currentSession, replace, updateGame])
  // The game is deleted, here or in another window, or saved by a newer version: nothing here may
  // be written over it, so the window lets the game go and drops it from the list.
  const leave = useCallback((id: GameId) => {
    base.current.delete(id)
    if (currentSession()?.game.id === id) {
      replace(undefined)
      cursor.releaseSessionCache('all')
    }
    forgetGame(id)
  }, [currentSession, replace, forgetGame])
  // Reads the stored copy and shows it, unless changes made on the current screen are still to be
  // written: their writes compare against the old `base` and show the stored copy themselves.
  const reread = useCallback((id: GameId) => inTurn(async () => {
    if (currentSession()?.game.id !== id || waiting.current.some((w) => w.id === id)) return
    const stored = await db.getGame(id)
    if (waiting.current.some((w) => w.id === id)) return
    if (stored) show(stored)
    else leave(id)
  }), [inTurn, currentSession, show, leave])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel('botcgrimoire-saved-games')
    otherWindows.current = channel
    channel.onmessage = (event: MessageEvent<{ readonly saved?: GameId }>) => {
      const id = event.data?.saved
      if (id !== undefined) reread(id)
    }
    return () => {
      channel.close()
      otherWindows.current = undefined
    }
  }, [reread])

  const remember = useCallback((game: SavedGame) => {
    base.current.set(game.id, game)
  }, [])
  const release = useCallback((id: GameId | undefined) => {
    if (id && !waiting.current.some(w => w.id === id)) base.current.delete(id)
  }, [])

  const save = useCallback((next: Session, quiet?: boolean) => {
    replace(next)
    updateGame(next.game, quiet)
    const id = next.game.id
    const entry = { id, game: next.game }
    waiting.current = [...waiting.current, entry]
    inTurn(async () => {
      // Dropped with an earlier change from the same screen.
      if (!waiting.current.includes(entry)) return
      // Without a copy to compare against there is nothing safe to write over: the stored one shows.
      const prior = base.current.get(id)
      try {
        const outcome = prior ? await db.putGameOn(entry.game, prior) : { written: false as const, stored: await db.getGame(id).catch(() => undefined) }
        if (outcome.written) {
          waiting.current = waiting.current.filter((w) => w !== entry)
          if (currentSession()?.game.id === id || waiting.current.some((w) => w.id === id)) base.current.set(id, entry.game)
          else base.current.delete(id)
          announce(id)
          return
        }
        waiting.current = waiting.current.filter((w) => w.id !== id)
        if (outcome.stored) show(outcome.stored)
        else leave(id)
      } catch {
        // The write failed: the screen goes back to what is stored rather than show unsaved edits.
        waiting.current = waiting.current.filter((w) => w.id !== id)
        const stored = await db.getGame(id).catch(() => prior)
        // A tap made while that read was out built on the unsaved screen too.
        waiting.current = waiting.current.filter((w) => w.id !== id)
        if (stored) show(stored)
        else leave(id)
      }
    })
  }, [currentSession, replace, updateGame, inTurn, announce, show, leave])

  return { save, remember, release, announce, leave, reread, inTurn }
}
