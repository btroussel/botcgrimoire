import { characters, teamSide } from '../content'
import type { CharacterId, Team } from '../content'
import { characterArt } from '../content/generated/art'

// Retain recent decoded image objects without keeping the whole catalogue in memory.
// Concurrent callers share the same download, and priority icons stay pinned while active.
const warmed = new Map<string, HTMLImageElement>()
const warming = new Map<string, { image: HTMLImageElement; done: Promise<void> }>()
const pinned = new Map<string, number>()
const backgroundSeen = new Set<string>()
const retainedImages = 64

let listeningHidden = false
const detachHidden = () => {
  if (!listeningHidden || typeof document === 'undefined') return
  listeningHidden = false
  document.removeEventListener('visibilitychange', onHidden)
}
const onHidden = () => {
  if (document.visibilityState !== 'hidden') return
  // Drop detached HTMLImageElement caches while backgrounded; active <img> nodes keep their own bitmaps.
  warmed.clear()
  detachHidden()
}
const attachHidden = () => {
  if (listeningHidden || typeof document === 'undefined') return
  listeningHidden = true
  document.addEventListener('visibilitychange', onHidden)
}

const evictIfFull = () => {
  while (warmed.size > retainedImages) {
    let victim: string | undefined
    for (const key of warmed.keys()) {
      if (!pinned.has(key)) { victim = key; break }
    }
    warmed.delete(victim ?? warmed.keys().next().value!)
  }
}

// A revealed token can need a recorded tint different from the character's usual side.
export const preloadImage = (uri: string): Promise<void> =>
  typeof window === 'undefined' ? Promise.resolve() : warm(uri, 'auto')

const warm = (uri: string, priority: 'auto' | 'low'): Promise<void> => {
  const cached = warmed.get(uri)
  if (cached) {
    warmed.delete(uri)
    warmed.set(uri, cached)
    return Promise.resolve()
  }
  const pending = warming.get(uri)
  if (pending) {
    if (priority === 'auto') pending.image.fetchPriority = priority
    return pending.done
  }
  const image = new window.Image()
  image.decoding = 'async'
  image.fetchPriority = priority
  image.src = uri
  const done = image.decode().then(() => {
    if (priority === 'low') backgroundSeen.add(uri)
    if (document.visibilityState === 'hidden') return
    warmed.set(uri, image)
    attachHidden()
    evictIfFull()
  }).catch(() => {
    // A failed warm-up must not block a screen or prevent a later retry.
  }).finally(() => { warming.delete(uri) })
  warming.set(uri, { image, done })
  return done
}

// Upcoming screens get four immediate loads. Optional catalogue warming uses idle time
// after the page finishes loading, and never holds up rendering or navigation.
export const preloadArt = (priority: readonly CharacterId[], catalogue = false): (() => void) => {
  if (typeof window === 'undefined') return () => {}
  let stopped = false
  const sources = (ids: readonly string[]) => [...new Set(ids.flatMap((id) => {
    const art = characterArt[id]
    if (!art) return []
    const c = characters.get(id as CharacterId)
    // A homebrew character warms its team's generic icon, which has no character record and is
    // keyed by the team's name.
    const side = teamSide(c?.team ?? id as Team)
    const source = side === 'evil' ? art.evil ?? art.single ?? art.good : art.good ?? art.single ?? art.evil
    return source ? [source.uri] : []
  }))]
  const urgent = sources(priority)
  const urgentSet = new Set(urgent)
  for (const uri of urgent) pinned.set(uri, (pinned.get(uri) ?? 0) + 1)
  const background = catalogue
    ? sources(Object.keys(characterArt)).filter(uri => !urgentSet.has(uri) && !warmed.has(uri) && !backgroundSeen.has(uri))
    : []
  let next = 0, nextBackground = 0, active = 0
  let pending: number | undefined
  let listeningLoad = false
  let listeningVisibility = false
  const idle = typeof window.requestIdleCallback === 'function'
  const stopListening = () => {
    if (listeningLoad) {
      listeningLoad = false
      window.removeEventListener('load', schedule)
    }
    if (listeningVisibility) {
      listeningVisibility = false
      document.removeEventListener('visibilitychange', schedule)
    }
  }
  const ensureListeners = () => {
    if (!listeningVisibility) {
      listeningVisibility = true
      document.addEventListener('visibilitychange', schedule)
    }
    if (!listeningLoad && nextBackground < background.length && document.readyState !== 'complete') {
      listeningLoad = true
      window.addEventListener('load', schedule)
    }
  }
  const schedule = () => {
    if (stopped) return
    if (next >= urgent.length && nextBackground >= background.length) {
      stopListening()
      return
    }
    if (document.visibilityState !== 'visible') {
      ensureListeners()
      return
    }
    while (active < 4 && next < urgent.length) {
      active++
      void warm(urgent[next++]!, 'auto').finally(() => { active--; schedule() })
    }
    if (next >= urgent.length && nextBackground >= background.length) {
      stopListening()
      return
    }
    ensureListeners()
    if (active || pending !== undefined || nextBackground >= background.length || document.readyState !== 'complete') return
    pending = idle ? window.requestIdleCallback(() => { void warmBackground() }, { timeout: 1000 })
      : window.setTimeout(() => { void warmBackground() }, 50)
  }
  const warmBackground = async () => {
    pending = undefined
    if (stopped || document.visibilityState !== 'visible') return
    active++
    await warm(background[nextBackground++]!, 'low')
    active--
    schedule()
  }
  schedule()
  return () => {
    stopped = true
    for (const uri of urgent) {
      const count = (pinned.get(uri) ?? 0) - 1
      if (count <= 0) pinned.delete(uri)
      else pinned.set(uri, count)
    }
    if (pending !== undefined) {
      if (idle) window.cancelIdleCallback(pending)
      else window.clearTimeout(pending)
    }
    stopListening()
  }
}
