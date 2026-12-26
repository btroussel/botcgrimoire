import { useIsFocused } from 'expo-router'
import { useEffect, useState } from 'react'

import type { GameId } from '../../store'
import { useStore } from '../../store'

// The board of the game an address names, for a screen that takes the board's place. A reload
// lands on that screen with no game open yet, so it opens it as the board would.
export const useOpenGame = (id: string) => {
  const { session, board, open: openGame } = useStore()
  const focused = useIsFocused()
  const [missing, setMissing] = useState(false)
  const open = session?.game.id === id
  useEffect(() => {
    if (open || !focused) return
    let active = true
    void openGame(id as GameId).then(found => { if (active) setMissing(!found) })
    return () => { active = false }
  }, [id, open, focused, openGame])
  return { board: open ? board : undefined, focused, missing }
}
