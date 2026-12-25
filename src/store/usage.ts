// The anonymous usage counts (docs/usage.md, Counting on the device): counting, keeping and sending.
//
// A count is a small object pushed onto an array, so a tap in a game costs nothing; the array is
// written to the device a moment later, and when the page is put away, in one transaction with
// what is already kept. A bundle goes to the site's own Worker when the app opens or is put away,
// at most once every `sendEvery`. Sending is at most once: the bundle is taken out of the device
// before it leaves, so a page that dies on the way loses it rather than sending it twice.
//
// Nothing here may disturb the app: every call returns at once, no error leaves this file, and
// with the switch off, in the static export, or without IndexedDB, nothing is counted or kept.
import { locales } from '../content'
import { updateUsage } from './db'
import { browserFamily, deviceKind, isInstalled, systemFamily, watchBuildVersion } from './device'
import type { GameFacts, UsageFacts, UsageKept, UsageMeta, UsageOp } from './usageDays'
import { applyOps, emptyKept, mergeDays, prune, usageBundle } from './usageDays'
import type { UsageArea, UsageBundle, UsageCounter, UsageErrorKind, UsageGameStart } from './usageProtocol'
import { heightRange, localDay, noBuild, scrubErrorMessage, usagePath, widthRange } from './usageProtocol'

// The least time between two bundles from one device. One number, so a day is a one-line change.
export const sendEvery = 60 * 60 * 1000
// A count is written this long after it is made, with every other count made meanwhile.
const flushAfter = 3_000
// Counts made before the settings have loaded wait in memory, and go if the switch turns out off.
const mostBeforeSettings = 100

export interface UsageEnv {
  readonly now: () => number
  readonly update: <T>(change: (stored: unknown) => T | undefined) => Promise<T | undefined>
  readonly send: (body: string) => Promise<number> // the response's status; rejects when the network fails
  readonly online: () => boolean
  readonly facts: () => UsageFacts
  readonly later: (run: () => void, ms: number) => () => void
}

const isKept = (value: unknown): value is UsageKept =>
  typeof value === 'object' && value !== null && Array.isArray((value as UsageKept).days)
  && typeof (value as UsageKept).started === 'object' && typeof (value as UsageKept).ended === 'object'

const buildPattern = /^[0-9a-f]{7}$/
const errorNamePattern = /^[A-Za-z][A-Za-z0-9]{0,39}$/
const errorPlacePattern = /^[\w.-]{1,60}:\d{1,7}:\d{1,7}$/

// The kind of screen a path is, never the path, which holds a game's id.
const homes = new Set(locales.map((locale) => `/${locale.toLowerCase()}`))
export const usageArea = (pathname: string): UsageArea => {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/'
  if (path === '/' || homes.has(path)) return 'home'
  const first = path.split('/')[1]
  return first === 'new' || first === 'game' || first === 'history' || first === 'scripts' || first === 'settings' || first === 'town' ? first : 'other'
}

// The bundle file, line and column an error was thrown from, by the file's own name only: its
// address could carry anything.
const placeOf = (file: string, line: number | string, column: number | string): string | undefined => {
  const place = `${file.split(/[?#]/)[0]!.split('/').at(-1) ?? ''}:${line}:${column}`
  return errorPlacePattern.test(place) ? place : undefined
}
// The first frame of a stack that names a script. Chrome's frames start with `at`, Safari's and
// Firefox's hold an `@`; Chrome's first line is the message again, which is no frame.
const framePattern = /([^\s()@]+\.m?js(?:[?#][^:\s)]*)?):(\d+):(\d+)/
export const errorPlace = (stack: string | undefined): string | undefined => {
  for (const line of stack?.split('\n') ?? []) {
    if (!/^\s*at\s|@/.test(line)) continue
    const frame = framePattern.exec(line)
    if (frame) return placeOf(frame[1]!, frame[2]!, frame[3]!)
  }
  return undefined
}

export interface UsageErrorReport {
  readonly kind: UsageErrorKind
  readonly name: string
  readonly message: string
  readonly at?: string
}

// What an `error` or `unhandledrejection` says, or nothing for what is not the app's: a
// ResizeObserver note, or another origin's script, which the browser reports as "Script error.".
// A thrown value that is not an Error may be anything, typed words included, so only its type is
// kept.
export const errorReport = (kind: UsageErrorKind, thrown: unknown, message?: string, file?: string, line?: number, column?: number): UsageErrorReport | undefined => {
  if (thrown instanceof Error || (typeof thrown === 'object' && thrown !== null && typeof (thrown as Error).message === 'string' && typeof (thrown as Error).name === 'string')) {
    const error = thrown as Error
    if (/ResizeObserver loop/.test(error.message)) return undefined
    const at = errorPlace(error.stack) ?? (file ? placeOf(file, line ?? 0, column ?? 0) : undefined)
    return { kind, name: errorNamePattern.test(error.name) ? error.name : 'Error', message: scrubErrorMessage(error.message), ...(at ? { at } : {}) }
  }
  if (thrown === undefined || thrown === null) {
    if (message === undefined) return { kind, name: 'Error', message: String(thrown) }
    if (/ResizeObserver loop/.test(message) || (/^Script error\.?$/.test(message.trim()) && !file)) return undefined
    const at = file ? placeOf(file, line ?? 0, column ?? 0) : undefined
    return { kind, name: 'Error', message: scrubErrorMessage(message.replace(/^Uncaught /, '')), ...(at ? { at } : {}) }
  }
  return { kind, name: 'Error', message: `a thrown ${typeof thrown}` }
}

export const createUsage = (env: UsageEnv) => {
  let state: 'unknown' | 'on' | 'off' = 'unknown'
  let meta: UsageMeta = { build: noBuild, locale: 'en', colour: 'burgundy' }
  let buffer: UsageOp[] = []
  let cancelFlush: (() => void) | undefined
  // The send on its way, if any: a second call meanwhile only writes, and waits for it.
  let sending: Promise<unknown> | undefined
  let opened = false
  // One write at a time, in order, so a deletion lands after the flush before it.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(task: () => Promise<T>): Promise<T | undefined> => {
    const run = queue.then(task).catch(() => undefined)
    queue = run
    return run
  }
  const today = () => localDay(new Date(env.now()))

  const take = (): readonly UsageOp[] => {
    const ops = buffer
    buffer = []
    cancelFlush?.()
    cancelFlush = undefined
    return ops
  }
  const keep = (stored: unknown, ops: readonly UsageOp[]): UsageKept => applyOps(prune(isKept(stored) ? stored : emptyKept, today()), ops, meta)

  const flush = (): Promise<unknown> => {
    if (state !== 'on' || buffer.length === 0) return queue
    const ops = take()
    return inTurn(() => env.update((stored) => {
      const kept = keep(stored, ops)
      return kept === stored ? stored : kept
    }))
  }

  const push = (op: UsageOp) => {
    if (state === 'off') return
    if (state === 'unknown') {
      if (buffer.length < mostBeforeSettings) buffer.push(op)
      return
    }
    buffer.push(op)
    cancelFlush ??= env.later(() => {
      cancelFlush = undefined
      void flush()
    }, flushAfter)
  }

  // Writes what waits and, when a bundle is due and the browser is online, takes it out and sends
  // it. A failure the site or the network may get over puts it back for the next turn; any other
  // refusal drops it.
  const sendIfDue = (): Promise<unknown> => {
    if (state !== 'on') return queue
    const ops = take()
    if (sending) return Promise.all([ops.length > 0 ? inTurn(() => env.update((stored) => keep(stored, ops))) : queue, sending])
    let bundle: UsageBundle | undefined
    const run = inTurn(async () => {
      const now = env.now()
      const online = env.online()
      await env.update((stored) => {
        const kept = keep(stored, ops)
        const last = kept.sentAt
        if (!online || (last !== undefined && last <= now && now - last < sendEvery)) return kept
        bundle = usageBundle(kept.days, env.facts(), today())
        return bundle ? { ...kept, days: [], sentAt: now } : kept
      })
    }).then(async () => {
      if (!bundle) return
      const sent = bundle
      let again: boolean
      try {
        const status = await env.send(JSON.stringify(sent))
        again = status === 429 || status >= 500
      } catch {
        again = true
      }
      if (!again) return
      await inTurn(() => env.update((stored) => (state === 'on' && isKept(stored) ? { ...stored, days: mergeDays(sent.days, stored.days) } : stored)))
    }).finally(() => {
      if (sending === run) sending = undefined
    })
    sending = run
    return run
  }

  return {
    // A thing done, with the game it was done in when there is one.
    count: (name: UsageCounter, game?: string) => {
      if (state === 'off') return
      push(game === undefined ? { kind: 'use', day: today(), name } : { kind: 'use', day: today(), name, game })
    },
    started: (game: string, start: Omit<UsageGameStart, 'n'>, characters: readonly string[]) => {
      if (state === 'off') return
      push({ kind: 'start', day: today(), game, start, characters })
    },
    ended: (game: string, end: GameFacts) => {
      if (state === 'off') return
      push({ kind: 'end', day: today(), game, end })
    },
    // A game left without an ending, described on the last day it was played.
    left: (game: string, day: string, end: GameFacts) => {
      if (state === 'off') return
      push({ kind: 'left', day, seen: today(), game, end })
    },
    // Another screen followed the game's shared town.
    joined: (game: string) => {
      if (state === 'off') return
      push({ kind: 'joined', day: today(), game })
    },
    error: (report: UsageErrorReport, area: UsageArea) => {
      if (state === 'off') return
      push({ kind: 'error', day: today(), error: { ...report, area, build: meta.build } })
    },
    build: (version: string | undefined) => {
      const build = version && buildPattern.test(version) ? version : noBuild
      meta = { ...meta, build }
      if (state !== 'off' && build !== noBuild) push({ kind: 'build', day: today(), build, counter: 'app.update' })
    },
    // The switch and what labels a new day. The first time it is on, the app counts its opening
    // and sends what waited from before.
    configure: (on: boolean, locale: string, colour: string) => {
      meta = { ...meta, locale, colour }
      const was = state
      state = on ? 'on' : 'off'
      if (!on) {
        take()
        // Also on the first load with the switch off: counts kept from before a browser's signal
        // turned the default off must not wait there.
        if (was !== 'off') void inTurn(() => env.update(() => undefined))
        return
      }
      if (was === 'on') return
      if (!opened) {
        opened = true
        buffer.push({ kind: 'use', day: today(), name: 'app.visit' }, { kind: 'daily', day: today(), name: 'app.open' })
      }
      void sendIfDue()
    },
    // The app back in front: an installed app left open for days is opened each day it is looked
    // at, though it loads only once.
    resumed: () => {
      if (state !== 'on') return
      buffer.push({ kind: 'daily', day: today(), name: 'app.open' })
      void sendIfDue()
    },
    flush,
    sendIfDue,
    // Exactly what would be sent now, for Settings to show.
    pending: async (): Promise<UsageBundle | undefined> => {
      if (state !== 'on') return undefined
      await flush()
      if (state !== 'on') return undefined
      const stored = await inTurn(() => env.update((value) => value))
      return isKept(stored) ? usageBundle(prune(stored, today()).days, env.facts(), today()) : undefined
    },
    isOn: () => state === 'on',
  }
}

export type Usage = ReturnType<typeof createUsage>

const browser = typeof window !== 'undefined' && typeof document !== 'undefined' && typeof indexedDB !== 'undefined'

const browserEnv: UsageEnv = {
  now: () => Date.now(),
  update: updateUsage,
  send: async (body) => (await fetch(usagePath, {
    method: 'POST', body, keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json' },
  })).status,
  online: () => navigator.onLine !== false,
  facts: () => {
    const agent = navigator.userAgent
    const touch = navigator.maxTouchPoints ?? 0
    return {
      device: deviceKind(agent, touch),
      mode: isInstalled() ? 'installed' : 'tab',
      browser: browserFamily(agent),
      system: systemFamily(agent, touch),
      width: widthRange(window.innerWidth),
      height: heightRange(window.innerHeight),
    }
  },
  later: (run, ms) => {
    const timer = setTimeout(run, ms)
    return () => clearTimeout(timer)
  },
}

const usage: Usage | undefined = browser ? createUsage(browserEnv) : undefined

// The calls the app makes. Each returns at once and never throws.
const quietly = <A extends unknown[]>(call: (u: Usage, ...args: A) => void) => (...args: A): void => {
  if (!usage) return
  try { call(usage, ...args) } catch { /* counting never stops the app */ }
}
export const countUse = quietly((u, name: UsageCounter, game?: string) => u.count(name, game))
export const gameStarted = quietly((u, game: string, start: Omit<UsageGameStart, 'n'>, characters: readonly string[]) => u.started(game, start, characters))
export const gameEnded = quietly((u, game: string, end: GameFacts) => u.ended(game, end))
export const gameLeft = quietly((u, game: string, day: string, end: GameFacts) => u.left(game, day, end))
export const townJoined = quietly((u, game: string) => u.joined(game))
export const countError = quietly((u, report: UsageErrorReport) => u.error(report, usageArea(window.location.pathname)))
export const configureUsage = quietly((u, on: boolean, locale: string, colour: string) => u.configure(on, locale, colour))
export const usageCounting = (): boolean => usage?.isOn() ?? false

// The game open in this window, so a control on its board counts in it without being handed its id.
let openGame: string | undefined
export const usageGame = (id: string | undefined): void => { openGame = id }
export const countInGame = (name: UsageCounter): void => countUse(name, openGame)

// Installed once, when the store mounts, so an error made while the settings load is caught too.
// Returns the way to take it all down again.
export const startUsage = (): (() => void) => {
  if (!usage) return () => {}
  const u = usage
  const thrown = (event: ErrorEvent) => {
    const report = errorReport('error', event.error, event.message, event.filename, event.lineno, event.colno)
    if (report) countError(report)
  }
  const rejected = (event: PromiseRejectionEvent) => {
    const report = errorReport('rejection', event.reason)
    if (report) countError(report)
  }
  const away = () => {
    if (document.visibilityState === 'hidden') void u.sendIfDue().catch(() => {})
    else try { u.resumed() } catch { /* counting never stops the app */ }
  }
  const leaving = () => { void u.sendIfDue().catch(() => {}) }
  const installed = () => countUse('app.install')
  window.addEventListener('error', thrown)
  window.addEventListener('unhandledrejection', rejected)
  document.addEventListener('visibilitychange', away)
  window.addEventListener('pagehide', leaving)
  window.addEventListener('appinstalled', installed)
  const stopBuild = watchBuildVersion((version) => { try { u.build(version) } catch { /* as above */ } })
  return () => {
    window.removeEventListener('error', thrown)
    window.removeEventListener('unhandledrejection', rejected)
    document.removeEventListener('visibilitychange', away)
    window.removeEventListener('pagehide', leaving)
    window.removeEventListener('appinstalled', installed)
    stopBuild()
  }
}
