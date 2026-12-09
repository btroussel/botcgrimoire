// The React binding (docs/store.md): one context with the session, the derived board, the
// cursor's operations, the list of saved games, the custom scripts and characters, the settings,
// and the translator bound to the locale.
// No store library, nothing that is not the session or a view of it; the one channel between
// windows only says which game was written.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { Homebrew, Locale, Script, Translate, Values } from '../content'
import { isLocaleLoaded, loadLocale, registerHomebrew, t as translate } from '../content'
import type { Grimoire, Payload, SeatId } from '../engine'
import type { SavedScript, SavedScriptId } from './customScripts'
import * as db from './db'
import type { SavedCharacter } from './homebrew'
import { registryOf } from './homebrew'
import type { DayTimerAction } from './dayTimer'
import type { Draw } from './draw'
import { isGameOver, recordPlayTime } from './gameTiming'
import { dropPlayTails, keepPlayTail, readPlayTails } from './playTail'
import type { ContentMismatch, GameId, SavedGame } from './saved'
import { contentMismatch, newGame } from './saved'
import * as cursor from './session'
import type { Session } from './session'
import type { Settings } from './settings'
import { defaultSettings, usageOn, withDefaults } from './settings'
import { configureUsage, countUse, startUsage, usageGame } from './usage'
import { countEdits, countLeft } from './usageEdits'

export type { SavedScript, SavedScriptId } from './customScripts'
export { mintScriptId, sameScriptFile, serializeScript } from './customScripts'
export { flushDraftSync, getDraft, getDrafts, putDraft } from './db'
export type { Draw, DrawToken } from './draw'
export type { SavedCharacter } from './homebrew'
export { mintCharacterId } from './homebrew'
export type { GameId, SavedGame } from './saved'
export { boardOf, canUndo, inLocale } from './session'
export { browserName, isInstalled, shortVersion, watchBuildVersion } from './device'
export type { Hints } from './settings'
export { usageOn } from './settings'
export { countInGame, countUse, townJoined } from './usage'

export interface Store {
  readonly ready: boolean
  readonly games: readonly SavedGame[]
  readonly scripts: readonly SavedScript[] // the custom scripts on this device, newest edit first
  readonly saveScript: (script: SavedScript) => Promise<void> // replaces the one with the same id
  readonly removeScript: (id: SavedScriptId) => Promise<void>
  readonly characters: readonly SavedCharacter[] // the Storyteller's own homebrew, newest edit first
  readonly saveCharacter: (character: Homebrew) => Promise<void> // also updates the saved scripts carrying it
  readonly removeCharacter: (id: string) => Promise<void>
  readonly showScript: (script: Script | undefined) => void // the script on screen, whose homebrew art draws even before it is saved
  readonly settings: Settings
  readonly setSettings: (patch: Partial<Settings>) => void
  readonly session?: Session
  readonly board?: Grimoire
  readonly contentMismatch?: ContentMismatch // the open game was played on other content
  readonly open: (id: GameId) => Promise<boolean>
  readonly close: () => void
  readonly setPlaying: (id: GameId | undefined) => void
  readonly playStartedAt?: number // the current active interval, never persisted without an end
  readonly create: (script: Script, initial?: { readonly payloads?: readonly Payload[]; readonly draw?: Draw }) => Promise<GameId>
  readonly remove: (id: GameId) => Promise<void>
  readonly importGame: (text: string) => Promise<GameId>
  readonly append: (payload: Payload) => void
  readonly appendAll: (payloads: readonly Payload[]) => void // one commit
  readonly deal: (payloads: readonly Payload[]) => void // one commit that also empties the bag
  readonly undo: () => void
  readonly redo: () => void
  readonly lookAt: (n: number) => void
  readonly returnToPresent: () => void
  readonly updateDayTimer: (action: DayTimerAction) => void
  readonly setDraw: (draw: Draw | undefined) => void // the bag set aside for the players to draw
  readonly reveal: (seats: readonly SeatId[] | 'all' | 'bluffs') => void // turn tokens, or the bluffs, face up for the spectators, after the ending
  readonly t: Translate
}

const StoreContext = createContext<Store | undefined>(undefined)

// `page` matches the exported HTML; only the initial entry can seed an unset preference.
export const StoreProvider = ({ children, page }: { readonly children: ReactNode; readonly page?: Locale | undefined }) => {
  const initialPage = useRef(page)
  const [ready, setReady] = useState(false)
  const [games, setGames] = useState<readonly SavedGame[]>([])
  const [scripts, setScripts] = useState<readonly SavedScript[]>([])
  const [characters, setCharacters] = useState<readonly SavedCharacter[]>([])
  const [settings, setSettingsState] = useState<Settings>(() => defaultSettings(page))
  const [localeVersion, setLocaleVersion] = useState(0)
  const localeSeq = useRef(0)
  const [session, setSession] = useState<Session | undefined>(undefined)
  // The session as of the last change, not the last render: an append made right after another
  // in the same tick, or right after `create`, builds on the log those left rather than the one
  // this render captured.
  const live = useRef<Session | undefined>(undefined)
  const [playingId, setPlaying] = useState<GameId>()
  const [playStartedAt, setPlayStartedAt] = useState<number>()
  const activePlay = useRef<{ id: GameId; start: number } | undefined>(undefined)
  // Tracks a game just loaded by open/create so the immediate board mount skips a redundant reread.
  const justLoaded = useRef<GameId | undefined>(undefined)
  // What the homebrew registry is built from, as of the last write rather than the last render.
  // Registering happens beside each state change, never during a render, so a screen reads the
  // records its new state needs and the art pieces subscribed to the registry hear of it.
  const held = useRef<{ games: readonly SavedGame[]; scripts: readonly SavedScript[]; characters: readonly SavedCharacter[] }>({ games: [], scripts: [], characters: [] })
  const reading = useRef<Script | undefined>(undefined)
  const register = useCallback(() => {
    const { games, scripts, characters } = held.current
    registerHomebrew(registryOf(games, scripts, characters, live.current?.game.script, reading.current))
  }, [])
  const showScript = useCallback((script: Script | undefined) => {
    if (reading.current === script) return
    reading.current = script
    register()
  }, [register])
  const replace = useCallback((next: Session | undefined) => {
    const script = live.current?.game.script
    live.current = next
    usageGame(next?.game.id)
    if (next?.game.script !== script) register()
    setSession(next)
  }, [register])

  const otherWindows = useRef<BroadcastChannel | undefined>(undefined)
  const announce = useCallback((id: GameId) => otherWindows.current?.postMessage({ saved: id }), [])
  // Play time a closing page kept in local storage (playTail.ts) joins its stored game once, when
  // the app starts. The first read of the games and every opening of one wait for it, so no screen
  // is built on a copy from before it.
  const recovered = useRef<Promise<void> | undefined>(undefined)
  const recover = useCallback(() => (recovered.current ??= (async () => {
    const tails = readPlayTails()
    try {
      const changed = await db.addPlayTime(tails)
      dropPlayTails(tails)
      changed.forEach(announce)
    } catch { /* the spans stay for the next start */ }
  })()), [announce])

  useEffect(() => {
    let alive = true
    void (async () => {
      const pageLocale = initialPage.current
      const preloadPage = pageLocale && !isLocaleLoaded(pageLocale) ? loadLocale(pageLocale).catch(() => {}) : undefined
      let targetLocale = defaultSettings(pageLocale).locale
      try {
        await recover()
        const initial = await db.loadInitial(Date.now())
        if (!alive) return
        const loaded = withDefaults(initial.settings, pageLocale)
        targetLocale = loaded.locale
        const neededChunk = !isLocaleLoaded(targetLocale)
        if (targetLocale === pageLocale && preloadPage) await preloadPage
        else if (neededChunk) await loadLocale(targetLocale).catch(() => {})
        if (!alive) return
        // Keep the first language across later visits without blocking initial readiness.
        if (loaded.locale !== initial.settings?.locale) void db.putSettings(loaded).catch(() => {})
        held.current = { games: initial.games, scripts: initial.scripts, characters: initial.characters }
        register()
        setSettingsState(loaded)
        if (neededChunk) setLocaleVersion((v) => v + 1)
        setGames(initial.games)
        setScripts(initial.scripts)
        setCharacters(initial.characters)
      } catch {
        // Storage refused, as in some private windows: keep the defaults and an empty list, so
        // screens waiting on `ready` still open instead of waiting forever.
        const neededChunk = !isLocaleLoaded(targetLocale)
        if (preloadPage) await preloadPage
        else if (neededChunk) await loadLocale(targetLocale).catch(() => {})
        if (alive && neededChunk) setLocaleVersion((v) => v + 1)
      }
      if (alive) setReady(true)
    })()
    return () => {
      alive = false
    }
  }, [register, recover])

  // The usage counts listen from the first moment, and count once the loaded settings say they
  // may: until then what they hear waits in memory.
  useEffect(startUsage, [])
  const counting = usageOn(settings)
  useEffect(() => {
    if (ready) configureUsage(counting, settings.locale, settings.boardColour)
  }, [ready, counting, settings.locale, settings.boardColour])
  // Games left without an ending are described once the app has settled, off the first screen's way.
  useEffect(() => {
    if (!ready || !counting) return
    // Not the game on screen: it is being played again.
    const timer = setTimeout(() => countLeft(held.current.games.filter((game) => game.id !== live.current?.game.id), Date.now()), 3_000)
    return () => clearTimeout(timer)
  }, [ready, counting])

  const setSettings = useCallback((patch: Partial<Settings>) => {
    if (patch.locale) countUse('settings.language')
    if (patch.boardColour) countUse('settings.colour')
    const commit = (loadedChunk: boolean) => {
      setSettingsState((current) => {
        const next = { ...current, ...patch }
        void db.putSettings(next)
        return next
      })
      if (loadedChunk) setLocaleVersion((v) => v + 1)
    }
    if (patch.locale && !isLocaleLoaded(patch.locale)) {
      const seq = ++localeSeq.current
      void loadLocale(patch.locale).catch(() => {}).then(() => {
        if (localeSeq.current === seq) commit(true)
      })
      return
    }
    if (patch.locale) localeSeq.current++
    commit(false)
  }, [])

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
    const current = live.current
    if (current?.game.id !== stored.id) return
    base.current.set(stored.id, stored)
    if (db.sameRecord(stored, current.game)) return
    // A look back stays on its step while the log still reaches it.
    replace({ ...cursor.openSession(stored), ...(current.lookingAt !== undefined && current.lookingAt <= stored.log.length ? { lookingAt: current.lookingAt } : {}) })
    const nextGames = held.current.games.map((g) => (g.id === stored.id ? stored : g))
    if (stored.updatedAt !== current.game.updatedAt) nextGames.sort((a, b) => b.updatedAt - a.updatedAt)
    held.current = { ...held.current, games: nextGames }
    setGames(nextGames)
  }, [replace])
  // The game is deleted, here or in another window, or saved by a newer version: nothing here may
  // be written over it, so the window lets the game go and drops it from the list.
  const leave = useCallback((id: GameId) => {
    base.current.delete(id)
    if (live.current?.game.id === id) {
      replace(undefined)
      cursor.releaseSessionCache('all')
    }
    const nextGames = held.current.games.filter((g) => g.id !== id)
    if (nextGames.length !== held.current.games.length) {
      held.current = { ...held.current, games: nextGames }
      register()
      setGames(nextGames)
    }
    return Promise.resolve()
  }, [replace, register])
  // Reads the stored copy and shows it, unless changes made on the current screen are still to be
  // written: their writes compare against the old `base` and show the stored copy themselves.
  const reread = useCallback((id: GameId) => inTurn(async () => {
    if (live.current?.game.id !== id || waiting.current.some((w) => w.id === id)) return
    const stored = await db.getGame(id)
    if (waiting.current.some((w) => w.id === id)) return
    if (stored) show(stored)
    else await leave(id)
  }), [inTurn, show, leave])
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

  const resetCheckpoint = useRef<(() => void) | undefined>(undefined)

  // Every change to the session is shown at once and swapped into the games list in place:
  // re-reading the database here would hand every other saved game a new identity on each
  // appended event, and the home rows behind the board would reduce their logs again for nothing.
  // While the clock runs, a change also records play time up to now.
  const change = useCallback(
    (make: (s: Session) => Session, options?: { readonly quietGames?: boolean }) => {
      const current = live.current
      if (!current) return
      const active = activePlay.current
      const made = make(current)
      const recorded = active?.id === current.game.id ? recordPlayTime(made.game, active.start, Date.now()) : made.game
      if (made === current && recorded === current.game) return
      const next = recorded === made.game ? made : { ...made, game: recorded }
      if (active?.id === current.game.id) resetCheckpoint.current?.()
      replace(next)
      const nextGames = held.current.games.map((g) => (g.id === next.game.id ? next.game : g))
      if (next.game.updatedAt !== current.game.updatedAt) nextGames.sort((a, b) => b.updatedAt - a.updatedAt)
      held.current = { ...held.current, games: nextGames }
      if (!options?.quietGames) setGames(nextGames)
      const id = current.game.id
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
            if (live.current?.game.id === id || waiting.current.some((w) => w.id === id)) base.current.set(id, entry.game)
            else base.current.delete(id)
            announce(id)
            return
          }
          waiting.current = waiting.current.filter((w) => w.id !== id)
          if (outcome.stored) show(outcome.stored)
          else await leave(id)
        } catch {
          // The write failed: the screen goes back to what is stored rather than show unsaved edits.
          waiting.current = waiting.current.filter((w) => w.id !== id)
          const stored = await db.getGame(id).catch(() => undefined)
          // A tap made while that read was out built on the unsaved screen too.
          waiting.current = waiting.current.filter((w) => w.id !== id)
          if (stored) show(stored)
        }
      })
    },
    [replace, inTurn, announce, show, leave],
  )

  const pause = useCallback(() => {
    if (activePlay.current && live.current) change((s) => s)
    setGames(held.current.games)
    activePlay.current = undefined
    setPlayStartedAt(undefined)
  }, [change])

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
        if (activePlay.current && live.current) change((s) => s, { quietGames: true })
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
  }, [sessionId, playingId, over, lookingBack, change, pause, reread])

  // In turn with the writes, so the copy opened is never older than one this window wrote.
  const open = useCallback(
    (id: GameId) => {
      const prevId = live.current?.game.id
      pause()
      if (prevId && prevId !== id && !waiting.current.some((w) => w.id === prevId)) base.current.delete(prevId)
      return new Promise<boolean>((resolve) => inTurn(async () => {
        await recover()
        const game = await db.getGame(id).catch(() => undefined)
        if (!game) { resolve(false); return }
        base.current.set(id, game)
        justLoaded.current = id
        replace(cursor.openSession(game))
        resolve(true)
      }))
    },
    [replace, pause, inTurn, recover],
  )

  const close = useCallback(() => {
    const closedId = live.current?.game.id
    pause()
    justLoaded.current = undefined
    replace(undefined)
    cursor.releaseSessionCache('all')
    if (closedId !== undefined && !waiting.current.some((w) => w.id === closedId)) base.current.delete(closedId)
  }, [replace, pause])

  const create = useCallback(
    async (script: Script, initial?: { readonly payloads?: readonly Payload[]; readonly draw?: Draw }) => {
      const prevId = live.current?.game.id
      pause()
      if (prevId && !waiting.current.some((w) => w.id === prevId)) base.current.delete(prevId)
      const now = Date.now()
      let opened = cursor.openSession(newGame(script, now))
      if (initial?.payloads && initial.payloads.length > 0) opened = cursor.appendAll(opened, initial.payloads, now)
      if (initial?.draw) opened = cursor.setDraw(opened, initial.draw)
      const game = opened.game
      await db.putGame(game)
      countUse('setup.create', game.id)
      if (initial?.draw) countUse('setup.bag', game.id)
      base.current.set(game.id, game)
      justLoaded.current = game.id
      const nextGames = [game, ...held.current.games.filter((g) => g.id !== game.id)].sort((a, b) => b.updatedAt - a.updatedAt)
      held.current = { ...held.current, games: nextGames }
      register()
      setGames(nextGames)
      replace(opened)
      return game.id
    },
    [replace, register, pause],
  )

  const remove = useCallback(
    async (id: GameId) => {
      // A started game deleted without an ending is described on its way out.
      countLeft(held.current.games.filter((game) => game.id === id), Date.now(), true)
      await db.deleteGame(id)
      countUse('history.delete')
      announce(id)
      await leave(id)
    },
    [leave, announce],
  )

  const saveScript = useCallback(
    async (script: SavedScript) => {
      const known = held.current.scripts.some((s) => s.id === script.id)
      const nextScripts = await db.putScript(script)
      countUse(known ? 'scripts.edit' : 'scripts.create')
      held.current = { ...held.current, scripts: nextScripts }
      register()
      setScripts(nextScripts)
    },
    [register],
  )
  const removeScript = useCallback(
    async (id: SavedScriptId) => {
      const nextScripts = await db.deleteScript(id)
      countUse('scripts.delete')
      held.current = { ...held.current, scripts: nextScripts }
      register()
      setScripts(nextScripts)
    },
    [register],
  )

  // A saved script carries a copy of each character it uses, so it follows the edit; a game keeps
  // the copy it was created with.
  const saveCharacter = useCallback(
    async (character: Homebrew) => {
      const { characters: nextCharacters, scripts: nextScripts } = await db.putCharacter({ character, updatedAt: Date.now() })
      countUse('scripts.characterSave')
      held.current = {
        ...held.current,
        characters: nextCharacters,
        ...(nextScripts ? { scripts: nextScripts } : {}),
      }
      register()
      setCharacters(nextCharacters)
      if (nextScripts) setScripts(nextScripts)
    },
    [register],
  )
  const removeCharacter = useCallback(
    async (id: string) => {
      const nextCharacters = await db.deleteCharacter(id)
      countUse('scripts.characterDelete')
      held.current = { ...held.current, characters: nextCharacters }
      register()
      setCharacters(nextCharacters)
    },
    [register],
  )

  const importGame = useCallback(
    async (text: string) => {
      const game = await db.importGameRecord(text)
      countUse('history.import')
      announce(game.id)
      const nextGames = [game, ...held.current.games.filter((g) => g.id !== game.id)].sort((a, b) => b.updatedAt - a.updatedAt)
      held.current = { ...held.current, games: nextGames }
      register()
      setGames(nextGames)
      return game.id
    },
    [register, announce],
  )

  // Each counts what it recorded once the session holds it, its play time included.
  const append = useCallback(
    (payload: Payload) => {
      const now = Date.now()
      const before = live.current
      change((s) => cursor.append(s, payload, now))
      countEdits(before, live.current, [payload])
    },
    [change],
  )
  const appendAll = useCallback(
    (payloads: readonly Payload[]) => {
      const now = Date.now()
      const before = live.current
      change((s) => cursor.appendAll(s, payloads, now))
      countEdits(before, live.current, payloads)
    },
    [change],
  )
  const deal = useCallback(
    (payloads: readonly Payload[]) => {
      const now = Date.now()
      const before = live.current
      change((s) => cursor.deal(s, payloads, now))
      countEdits(before, live.current, payloads, true)
    },
    [change],
  )
  const undo = useCallback(() => {
    const now = Date.now()
    const before = live.current
    change((s) => cursor.undo(s, now))
    if (before && live.current?.game.log !== before.game.log) countUse('game.undo', before.game.id)
  }, [change])
  const redo = useCallback(() => {
    const now = Date.now()
    const before = live.current
    change((s) => cursor.redo(s, now))
    if (before && live.current?.game.log !== before.game.log) countUse('game.redo', before.game.id)
  }, [change])
  const lookAt = useCallback(
    (n: number) => {
      pause()
      const now = Date.now()
      if (live.current?.game.dayTimer) change((s) => cursor.updateDayTimer(s, 'pause', now))
      if (live.current) replace(cursor.lookAt(live.current, n))
    },
    [replace, pause, change],
  )
  const updateDayTimer = useCallback((action: DayTimerAction) => {
    const now = Date.now()
    change((s) => cursor.updateDayTimer(s, action, now))
    if (action === 'start') countUse('day.timer', live.current?.game.id)
    else if (action === 'addTime' || action === 'subtractTime') countUse('day.timerAdjust', live.current?.game.id)
  }, [change])
  const setDraw = useCallback((draw: Draw | undefined) => {
    change((s) => cursor.setDraw(s, draw))
  }, [change])
  const reveal = useCallback((seats: readonly SeatId[] | 'all' | 'bluffs') => {
    const before = live.current
    change((s) => cursor.reveal(s, seats))
    const after = live.current?.game
    if (before && after && (after.revealed !== before.game.revealed || after.bluffsRevealed !== before.game.bluffsRevealed)) countUse('end.reveal', before.game.id)
  }, [change])
  const returnToPresent = useCallback(() => {
    cursor.releaseSessionCache('looked')
    if (live.current) replace(cursor.returnToPresent(live.current))
  }, [replace])

  // Present for as long as the game is open and gone with it. The pin never changes while a
  // game is open, so this is one report per open, on the game's own content record.
  const gameContent = session?.game.content
  const mismatch = useMemo(() => (gameContent ? contentMismatch({ content: gameContent }) : undefined), [gameContent])
  const locale: Locale = settings.locale
  const t = useCallback((key: string, values?: Values) => {
    void localeVersion
    return translate(locale, key, values)
  }, [locale, localeVersion])
  const sessionScript = session?.game.script
  const sessionLog = session?.game.log
  const sessionLookingAt = session?.lookingAt
  const board = useMemo(
    () => {
      void localeVersion
      return sessionScript !== undefined && sessionLog !== undefined
        ? cursor.inLocale(cursor.boardOf({
            game: { script: sessionScript, log: sessionLog } as SavedGame,
            redo: [],
            ...(sessionLookingAt !== undefined ? { lookingAt: sessionLookingAt } : {}),
          }), locale)
        : undefined
    },
    [sessionScript, sessionLog, sessionLookingAt, locale, localeVersion],
  )

  const value = useMemo<Store>(
    () => ({
      ready,
      games,
      scripts,
      saveScript,
      removeScript,
      characters,
      saveCharacter,
      removeCharacter,
      showScript,
      settings,
      setSettings,
      ...(session ? { session } : {}),
      ...(board ? { board } : {}),
      ...(mismatch ? { contentMismatch: mismatch } : {}),
      open,
      close,
      setPlaying,
      ...(playStartedAt !== undefined ? { playStartedAt } : {}),
      create,
      remove,
      importGame,
      append,
      appendAll,
      deal,
      undo,
      redo,
      lookAt,
      returnToPresent,
      updateDayTimer,
      setDraw,
      reveal,
      t,
    }),
    [
      ready,
      games,
      scripts,
      saveScript,
      removeScript,
      characters,
      saveCharacter,
      removeCharacter,
      showScript,
      settings,
      setSettings,
      session,
      playStartedAt,
      board,
      mismatch,
      open,
      close,
      create,
      remove,
      importGame,
      append,
      appendAll,
      deal,
      undo,
      redo,
      lookAt,
      returnToPresent,
      updateDayTimer,
      setDraw,
      reveal,
      t,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = (): Store => {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore outside of StoreProvider')
  return store
}
