import { afterEach, expect, test, vi } from 'vitest'

vi.mock('react', () => ({ useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot() }))
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules() })

const browser = (pathname = '/', saved?: string) => {
  const worker = { postMessage: vi.fn() }
  const registration = Object.assign(new EventTarget(), { waiting: worker, active: {}, installing: undefined, update: vi.fn(async () => {}) })
  const serviceWorker = Object.assign(new EventTarget(), { controller: {}, register: vi.fn(async () => registration) })
  const storage = { getItem: vi.fn(() => saved ?? null), setItem: vi.fn() }
  vi.stubGlobal('__DEV__', false)
  vi.stubGlobal('navigator', { serviceWorker })
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { pathname, reload: vi.fn() }, setInterval: vi.fn(() => 1), clearInterval: vi.fn() }))
  vi.stubGlobal('localStorage', storage)
  const message = (data: unknown, source: unknown = worker) => {
    serviceWorker.dispatchEvent(Object.assign(new Event('message'), { data, source }))
  }
  return { worker, registration, serviceWorker, storage, message }
}

test('a game in view keeps its build until it is hidden', async () => {
  vi.useFakeTimers()
  const b = browser('/game/local-123')
  const pwa = await import('./pwa')
  const stop = pwa.registerPwa()
  await Promise.resolve()
  vi.advanceTimersByTime(60_000)
  expect(b.worker.postMessage).not.toHaveBeenCalled()
  Object.assign(document, { visibilityState: 'hidden' })
  document.dispatchEvent(new Event('visibilitychange'))
  expect(b.worker.postMessage).toHaveBeenCalledWith('APPLY_UPDATE')
  stop?.()
})
