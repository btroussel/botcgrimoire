// What the device says about itself, reduced: the browser and system by name for a feedback
// email the person reads before sending, and by family for the usage counts, which never carry
// the user agent. Below the features, since Settings and the store both read it.
import type { UsageBrowser, UsageDevice, UsageSystem } from './usageProtocol'

// First match wins: Edge and every iPhone browser also claim Chrome or Safari, and Android claims
// Linux.
const browsers: readonly (readonly [name: string, family: UsageBrowser, pattern: RegExp])[] = [
  ['Edge', 'edge', /Edg(?:A|iOS)?\/(\d+)/],
  ['Samsung Internet', 'samsung', /SamsungBrowser\/(\d+)/],
  ['Firefox', 'firefox', /(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', 'chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', 'safari', /Version\/(\d+).*Safari/],
]
const systems: readonly (readonly [name: string, family: UsageSystem, pattern: RegExp])[] = [
  ['iOS', 'ios', /iPhone|iPad|iPod/],
  ['Android', 'android', /Android/],
  ['ChromeOS', 'chromeos', /CrOS/],
  ['macOS', 'macos', /Mac OS X/],
  ['Windows', 'windows', /Windows/],
  ['Linux', 'linux', /Linux/],
]

const browserOf = (agent: string) => {
  for (const [name, family, pattern] of browsers) {
    const major = pattern.exec(agent)?.[1]
    if (major) return { name, family, major }
  }
  return undefined
}

// A name, a major version and a system rather than the whole user agent. An agent none of these
// know stays whole, since the person reads it before sending.
export const browserName = (agent: string): string => {
  const browser = browserOf(agent)
  if (!browser) return agent
  const system = systems.find(([, , pattern]) => pattern.test(agent))?.[0]
  return [`${browser.name} ${browser.major}`, system].filter(Boolean).join(', ')
}

export const browserFamily = (agent: string): UsageBrowser => browserOf(agent)?.family ?? 'other'

// An iPad asks for the desktop site by default and then says it is a Mac; only its touch screen
// tells it apart.
const iPadAsMac = (agent: string, touchPoints: number): boolean => /Macintosh/.test(agent) && touchPoints > 1

export const systemFamily = (agent: string, touchPoints = 0): UsageSystem =>
  iPadAsMac(agent, touchPoints) ? 'ios' : systems.find(([, , pattern]) => pattern.test(agent))?.[1] ?? 'other'

export const deviceKind = (agent: string, touchPoints = 0): UsageDevice => {
  if (/iPhone|iPod|Windows Phone/.test(agent) || (/Android/.test(agent) && /Mobile/.test(agent))) return 'phone'
  if (/iPad|Android|Tablet/.test(agent) || iPadAsMac(agent, touchPoints)) return 'tablet'
  return 'computer'
}

// The installed app runs standalone; iPhone also flags a page opened from the home screen.
export const isInstalled = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { readonly standalone?: boolean }).standalone === true

// The running build is the one its service worker precached, and the worker names it on request
// (tools/service-worker.js). Its first seven characters tell builds apart, as a short commit
// hash does. A page no worker controls yet, such as the first load or the development server,
// has no version.
const cachePrefix = 'botc-grimoire-'
export const shortVersion = (cache: string): string | undefined =>
  cache.startsWith(cachePrefix) && cache.length > cachePrefix.length ? cache.slice(cachePrefix.length, cachePrefix.length + 7) : undefined

// Hears the build's name from the worker, now and after a new worker takes over the page. Returns
// the way to stop listening.
export const watchBuildVersion = (heard: (version: string | undefined) => void): (() => void) => {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return () => {}
  const workers = navigator.serviceWorker
  const message = (event: MessageEvent) => {
    const data: unknown = event.data
    if (typeof data !== 'object' || data === null) return
    const { type, version } = data as { readonly type?: unknown; readonly version?: unknown }
    if (type === 'UPDATE_VERSION' && typeof version === 'string') heard(shortVersion(version))
  }
  // The first visit's worker takes over the page once it has downloaded everything.
  const ask = () => workers.controller?.postMessage('GET_UPDATE_VERSION')
  workers.addEventListener('message', message)
  workers.addEventListener('controllerchange', ask)
  workers.startMessages()
  ask()
  return () => {
    workers.removeEventListener('message', message)
    workers.removeEventListener('controllerchange', ask)
  }
}
