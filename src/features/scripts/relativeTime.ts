// When a saved script was last edited, in words: relative while the gap still means something to
// a Storyteller, the locale's date past a week, when the gap is what matters and not its exact
// size.
import type { Locale, Translate } from '../../content'


const minute = 60_000
const hour = 60 * minute
const dayMs = 24 * hour

// When the next relative-time label can change: every minute while under an hour old, every hour
// while under a week, and never once every timestamp is shown as a calendar date.
export const nextRelativeTick = (timestamps: readonly number[], now: number): number | undefined => {
  let step: number | undefined
  for (const then of timestamps) {
    const gap = Math.max(0, now - then)
    if (gap < hour) return minute - (gap % minute)
    if (gap < 7 * dayMs) {
      const wait = hour - (gap % hour)
      if (step === undefined || wait < step) step = wait
    }
  }
  return step
}

// The time rows are described at, ticking only while visible and shaped for useSyncExternalStore
// so no render reads the clock itself.
export const minuteClock = {
  now: (): number => Math.floor(Date.now() / minute) * minute,
  subscribe: (onTick: () => void, intervalFor?: (now: number) => number | undefined): (() => void) => {
    let wake: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      clearTimeout(wake)
      wake = undefined
    }
    const arm = () => {
      stop()
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      const wait = intervalFor ? intervalFor(Date.now()) : minute
      if (wait === undefined) return
      wake = setTimeout(() => {
        onTick()
        arm()
      }, wait)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onTick()
        arm()
      } else {
        stop()
      }
    }
    arm()
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    }
  },
}

export const relativeTime = (then: number, now: number, t: Translate, locale: Locale): string => {
  const gap = Math.max(0, now - then)
  if (gap < minute) return t('common.justNow')
  if (gap < hour) return t('common.minutesAgo', { count: Math.floor(gap / minute) })
  if (gap < dayMs) return t('common.hoursAgo', { count: Math.floor(gap / hour) })
  if (gap < 7 * dayMs) return t('common.daysAgo', { count: Math.floor(gap / dayMs) })
  const date = new Date(then)
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleDateString(locale, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}
