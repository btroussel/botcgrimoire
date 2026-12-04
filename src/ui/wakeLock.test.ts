import { afterEach, expect, test, vi } from 'vitest'

let cleanup: (() => void) | undefined
vi.mock('react', () => ({
  useEffect: (effect: () => void | (() => void)) => {
    cleanup?.()
    cleanup = effect() ?? undefined
  },
}))

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  vi.unstubAllGlobals()
  vi.resetModules()
})

const makeSentinel = () => {
  const target = new EventTarget()
  const sentinel = Object.assign(target, {
    released: false,
    type: 'screen' as const,
    release: vi.fn(async () => {
      if (sentinel.released) return
      sentinel.released = true
      target.dispatchEvent(new Event('release'))
    }),
  })
  return sentinel
}

const browser = (visibilityState: DocumentVisibilityState = 'visible') => {
  const sentinels: ReturnType<typeof makeSentinel>[] = []
  let defer: ((s: ReturnType<typeof makeSentinel>) => void) | undefined
  const request = vi.fn(() => {
    const s = makeSentinel()
    sentinels.push(s)
    if (defer) return new Promise<ReturnType<typeof makeSentinel>>((resolve) => { defer = resolve })
    return Promise.resolve(s)
  })
  const doc = Object.assign(new EventTarget(), { visibilityState })
  vi.stubGlobal('document', doc)
  vi.stubGlobal('navigator', { wakeLock: { request } })
  return {
    doc,
    request,
    sentinels,
    deferNext: () => {
      const s = makeSentinel()
      sentinels.push(s)
      let resolvePending: (() => void) | undefined
      request.mockImplementationOnce(() => new Promise((resolve) => { resolvePending = () => resolve(s) }))
      return { sentinel: s, finish: () => resolvePending?.() }
    },
  }
}

test('acquires while active and visible, releases when hidden and reacquires on return', async () => {
  const b = browser('visible')
  const { useWakeLock } = await import('./wakeLock')

  useWakeLock(true)
  await Promise.resolve()
  expect(b.request).toHaveBeenCalledTimes(1)
  expect(b.sentinels[0]!.released).toBe(false)

  Object.assign(b.doc, { visibilityState: 'hidden' })
  b.doc.dispatchEvent(new Event('visibilitychange'))
  expect(b.sentinels[0]!.release).toHaveBeenCalledOnce()

  Object.assign(b.doc, { visibilityState: 'visible' })
  b.doc.dispatchEvent(new Event('visibilitychange'))
  await Promise.resolve()
  expect(b.request).toHaveBeenCalledTimes(2)
  expect(b.sentinels[1]!.released).toBe(false)

  cleanup?.()
  cleanup = undefined
  expect(b.sentinels[1]!.release).toHaveBeenCalledOnce()
})

test('does not request while inactive or hidden', async () => {
  const b = browser('hidden')
  const { useWakeLock } = await import('./wakeLock')

  useWakeLock(false)
  expect(b.request).not.toHaveBeenCalled()

  useWakeLock(true)
  expect(b.request).not.toHaveBeenCalled()

  Object.assign(b.doc, { visibilityState: 'visible' })
  b.doc.dispatchEvent(new Event('visibilitychange'))
  await Promise.resolve()
  expect(b.request).toHaveBeenCalledOnce()
})

test('releases a sentinel that resolves after unmount', async () => {
  const b = browser('visible')
  const pending = b.deferNext()
  const { useWakeLock } = await import('./wakeLock')

  useWakeLock(true)
  cleanup?.()
  cleanup = undefined
  pending.finish()
  await Promise.resolve()
  expect(pending.sentinel.release).toHaveBeenCalledOnce()
})
