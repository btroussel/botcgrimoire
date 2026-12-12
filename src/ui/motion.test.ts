import { afterEach, expect, test, vi } from 'vitest'

// Each hook call hands its store to React; here it is kept so the test can subscribe like React.
const stores: { subscribe: (onChange: () => void) => () => void; read: () => boolean }[] = []
const effects: (() => void)[] = []
const update = vi.fn()
vi.mock('react', () => ({
  useLayoutEffect: (effect: () => void) => { effects.push(effect) },
  useRef: (initial: unknown) => ({ current: initial }),
  useState: (value: unknown) => [typeof value === 'function' ? (value as () => unknown)() : value, update],
  useSyncExternalStore: (subscribe: (onChange: () => void) => () => void, read: () => boolean) => {
    stores.push({ subscribe, read })
    return read()
  },
}))
vi.mock('./theme', () => ({ motion: { duration: { fade: 100 } } }))
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); stores.length = 0; effects.length = 0; update.mockClear() })

test('every reader shares one media query and follows its changes', async () => {
  const query = Object.assign(new EventTarget(), { matches: false })
  const matchMedia = vi.fn(() => query)
  vi.stubGlobal('window', { matchMedia })
  const { useReducedMotion } = await import('./motion')

  expect([useReducedMotion(), useReducedMotion(), useReducedMotion()]).toEqual([false, false, false])
  const heard = stores.map(() => vi.fn())
  const stops = stores.map((store, i) => store.subscribe(heard[i]!))
  expect(matchMedia).toHaveBeenCalledOnce()
  expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')

  query.matches = true
  query.dispatchEvent(new Event('change'))
  for (const listener of heard) expect(listener).toHaveBeenCalledOnce()
  expect(stores.map(store => store.read())).toEqual([true, true, true])

  stops.forEach(stop => stop())
  query.dispatchEvent(new Event('change'))
  for (const listener of heard) expect(listener).toHaveBeenCalledOnce()
})

test('without a browser, motion is not reduced', async () => {
  const { useReducedMotion } = await import('./motion')
  expect(useReducedMotion()).toBe(false)
  expect(() => stores[0]!.subscribe(() => {})()).not.toThrow()
})

test('a reduced turn fades each half without waiting for the other seats', async () => {
  const { turnToken } = await import('./motion')
  const animate = vi.fn()
  const disc = { animate } as unknown as HTMLElement
  turnToken(disc, true, true, 600)
  turnToken(disc, false, true)
  expect(animate).toHaveBeenNthCalledWith(1, [{ opacity: 1 }, { opacity: 0 }], expect.objectContaining({ delay: 0, duration: 50 }))
  expect(animate).toHaveBeenNthCalledWith(2, [{ opacity: 0 }, { opacity: 1 }], expect.objectContaining({ delay: 0, duration: 50 }))
})

test('a window mounted closed schedules no unmount', async () => {
  const { usePresence } = await import('./motion')
  const state = usePresence(false)
  expect(state.mounted).toBe(false)
  effects.forEach(effect => effect())
  await Promise.resolve()
  expect(update).not.toHaveBeenCalled()
})
