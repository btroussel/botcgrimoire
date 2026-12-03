import { afterEach, expect, test, vi } from 'vitest'

// Each hook call hands its store to React; here it is kept so the test can subscribe like React.
const stores: { subscribe: (onChange: () => void) => () => void; read: () => boolean }[] = []
const effects: (() => void)[] = []
const timing = vi.fn(() => ({ start: vi.fn(), stop: vi.fn() }))
vi.mock('react', () => ({
  useEffect: (effect: () => void) => { effects.push(effect) },
  useRef: (initial: unknown) => ({ current: initial }),
  useState: (value: unknown) => [typeof value === 'function' ? (value as () => unknown)() : value, () => {}],
  useSyncExternalStore: (subscribe: (onChange: () => void) => () => void, read: () => boolean) => {
    stores.push({ subscribe, read })
    return read()
  },
}))
vi.mock('react-native', () => ({
  Animated: {
    Value: class { interpolate() { return {} } },
    timing,
  },
}))
vi.mock('./theme', () => ({ motion: { duration: { fade: 120, mark: 160 }, ease: () => 0, easeIn: () => 0 } }))
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); stores.length = 0; effects.length = 0; timing.mockClear() })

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

test('usePresence does not start an animation while mounted closed', async () => {
  const { usePresence } = await import('./motion')
  const state = usePresence(false)
  expect(state.mounted).toBe(false)
  effects.forEach(effect => effect())
  expect(timing).not.toHaveBeenCalled()
})
