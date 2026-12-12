import { useCallback, useEffect, useRef, useState } from 'react'

import { addPlayTime } from './db'
import { isGameOver, recordPlayTime } from './gameTiming'
import { dropPlayTails, keepPlayTail, readPlayTails } from './playTail'
import type { GameId } from './saved'
import type { Session } from './session'

export const usePlayClock = (
  session: Session | undefined,
  currentSession: () => Session | undefined,
  save: (next: Session, quiet?: boolean) => void,
  publishGames: () => void,
  reread: (id: GameId) => void,
  announce: (id: GameId) => void,
) => {
  const [playingId, setPlaying] = useState<GameId>()
  const [playStartedAt, setPlayStartedAt] = useState<number>()
  const activePlay = useRef<{ id: GameId; start: number } | undefined>(undefined)
  // Tracks a game just loaded by open/create so the immediate board mount skips a redundant reread.
  const justLoaded = useRef<GameId | undefined>(undefined)
  // Play time a closing page kept in local storage (playTail.ts) joins its stored game once, when
  // the app starts. The first read of the games and every opening of one wait for it, so no screen
  // is built on a copy from before it.
  const recovered = useRef<Promise<void> | undefined>(undefined)
  const recover = useCallback(() => (recovered.current ??= (async () => {
    const tails = readPlayTails()
    try {
      const changed = await addPlayTime(tails)
      dropPlayTails(tails)
      changed.forEach(announce)
    } catch { /* the spans stay for the next start */ }
  })()), [announce])

  const resetCheckpoint = useRef<(() => void) | undefined>(undefined)

  // While the clock runs, a change also records play time up to now.
  const change = useCallback(
    (make: (s: Session) => Session, options?: { readonly quietGames?: boolean }) => {
      const current = currentSession()
      if (!current) return
      const active = activePlay.current
      const made = make(current)
      const recorded = active?.id === current.game.id ? recordPlayTime(made.game, active.start, Date.now()) : made.game
      if (made === current && recorded === current.game) return
      const next = recorded === made.game ? made : { ...made, game: recorded }
      if (active?.id === current.game.id) resetCheckpoint.current?.()
      save(next, options?.quietGames)
    },
    [currentSession, save],
  )

  const pause = useCallback(() => {
    if (activePlay.current && currentSession()) change((s) => s)
    publishGames()
    activePlay.current = undefined
    setPlayStartedAt(undefined)
  }, [change, currentSession, publishGames])

  const sessionId = session?.game.id
  const over = session ? isGameOver(session.game.log) : false
  const lookingBack = session?.lookingAt !== undefined
  useEffect(() => {
    if (!sessionId || playingId !== sessionId || over || lookingBack) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const stopTimer = () => {
      clearTimeout(timer)
      timer = undefined
    }
    // Checkpoints have an end time, never a persisted running clock. An abrupt exit
    // may lose the uncheckpointed tail; it cannot add hours while the app is closed.
    const armTimer = () => {
      stopTimer()
      if (document.visibilityState !== 'visible') return
      timer = setTimeout(() => {
        timer = undefined
        if (activePlay.current && currentSession()) change((s) => s, { quietGames: true })
        else armTimer()
      }, 60_000)
    }
    resetCheckpoint.current = armTimer
    const suspend = () => {
      stopTimer()
      pause()
    }
    // A page being hidden may be closing, and a closing page is gone before the checkpoint's write
    // has read the stored copy. The span is kept first, where the write is immediate.
    const leaving = () => {
      const active = activePlay.current
      if (active) keepPlayTail({ ...active, end: Date.now() })
      suspend()
    }
    const resume = (fromEvent: boolean) => {
      if (document.visibilityState !== 'visible') {
        leaving()
        return
      }
      if (activePlay.current?.id === sessionId) return
      pause()
      const start = Date.now()
      activePlay.current = { id: sessionId, start }
      setPlayStartedAt(start)
      armTimer()
      // A window coming back may have missed another window's message, while a game just read by
      // open/create already holds the current stored copy.
      if (!fromEvent && justLoaded.current === sessionId) {
        justLoaded.current = undefined
      } else {
        reread(sessionId)
      }
    }
    const onReturn = () => resume(true)
    resume(false)
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('pagehide', leaving)
    window.addEventListener('pageshow', onReturn)
    return () => {
      if (resetCheckpoint.current === armTimer) resetCheckpoint.current = undefined
      suspend()
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('pagehide', leaving)
      window.removeEventListener('pageshow', onReturn)
    }
  }, [sessionId, playingId, over, lookingBack, change, currentSession, pause, reread])

  const markLoaded = useCallback((id: GameId | undefined) => { justLoaded.current = id }, [])
  return { change, pause, recover, markLoaded, playStartedAt, setPlaying }
}
