import { useIsFocused } from 'expo-router'
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { useStore } from '../../store'
import { dayTimerBounds, dayTimerStep, remainingDayTime } from '../../store/dayTimer'
import type { DayTimer } from '../../store/dayTimer'
import { dayTimerOf } from '../../store/session'
import { IconButton } from '../../ui/Button'
import { formatElapsed } from '../../ui/elapsed'
import { freeKey, letter } from '../../ui/keys'
import { Icon } from '../../ui/icons'
import { PanelVisibilityContext } from '../../ui/Panel'
import { boardBlock, palette, radius, space, tabular, type } from '../../ui/theme'

// The reading shows whole seconds, so it wakes only when the shown second changes, pauses while
// hidden or off screen, and stops at zero when the finished state takes over.
const useRemaining = (timer: DayTimer | undefined, active: boolean) => {
  const [now, setNow] = useState(Date.now)
  const deadline = timer?.deadline
  useEffect(() => {
    if (!active || deadline === undefined) return
    let wake: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      clearTimeout(wake)
      wake = undefined
    }
    const tick = () => {
      const at = Date.now()
      setNow(at)
      const left = deadline - at
      if (left > 0) wake = setTimeout(tick, left % 1000 || 1000)
    }
    const sync = () => {
      stop()
      if (typeof document === 'undefined' || document.visibilityState === 'visible') tick()
    }
    sync()
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', sync)
    return () => {
      stop()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', sync)
    }
  }, [deadline, active])
  return timer ? remainingDayTime(timer, now) : 0
}

// T starts or pauses the day's timer, from wherever the board's focus is (the board lists it in
// its keyboard help). The summary is on the plaque all day, so the key works with the day's
// window closed too.
const timerKey = 't'

export const DayTimerSummary = () => {
  const { board, session, t, updateDayTimer } = useStore()
  const focused = useIsFocused()
  const timer = session?.game.dayTimer
  const visible = !!timer && board?.clock.phase === 'day' && session?.lookingAt === undefined
  const remaining = useRemaining(timer, focused && visible)
  // Before its first start the day's timer is the default one, which is not saved yet.
  const keyTimer = session && board?.clock.phase === 'day' && session.lookingAt === undefined ? dayTimerOf(session) : undefined
  const latest = useRef({ timer: keyTimer, on: false, updateDayTimer })
  useLayoutEffect(() => { latest.current = { timer: keyTimer, on: focused && !!keyTimer, updateDayTimer } })
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const { timer: now, on, updateDayTimer: update } = latest.current
      if (!on || !now || letter(event) !== timerKey || !freeKey(event)) return
      const left = remainingDayTime(now, Date.now())
      if (left === 0) return
      event.preventDefault()
      update(now.deadline !== undefined ? 'pause' : 'start')
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [])
  if (!visible) return null
  const time = formatElapsed(Math.ceil(remaining / 1000) * 1000)
  const paused = timer.deadline === undefined && remaining > 0
  const status = remaining === 0 ? t('day.timerFinished') : undefined
  return <View style={styles.summary}>
    <View style={styles.summaryReading}>
      <Icon name={paused ? 'pause' : 'history'} size={14} color={palette.text} />
      <Text accessibilityRole="timer" accessibilityLabel={t('day.timerSummary', { time })}
        style={[type.text.small, tabular, styles.countdown]}>{time}</Text>
    </View>
    {status ? <Text style={[type.text.small, styles.summaryStatus]}>{status}</Text> : null}
  </View>
}

export const DayTimerControls = () => {
  const { session, t, updateDayTimer } = useStore()
  const focused = useIsFocused()
  const visibility = useContext(PanelVisibilityContext)
  // Ready from the day's first moment, with no step to add it.
  const timer = session ? dayTimerOf(session) : undefined
  const active = focused && (visibility?.open ?? true) && !!timer && session?.lookingAt === undefined
  const remaining = useRemaining(timer, active)
  if (!timer || session?.lookingAt !== undefined) return null
  const running = timer.deadline !== undefined && remaining > 0
  const time = formatElapsed(Math.ceil(remaining / 1000) * 1000)
  return <View style={styles.timer}>
    {/* Reset and the start and pause control keep their own edges, so the reading sits in the
        middle and no control shifts under the thumb. Reset has nothing to do on a full timer:
        it stays in place, disabled, until the time has moved. */}
    <View style={styles.controls}>
      <IconButton surface="paper" icon="reset" label={t('day.timerReset')} disabled={!running && remaining === timer.durationMs}
        onPress={() => updateDayTimer('reset')} />
      <View style={styles.row}>
        <IconButton surface="paper" icon="minus" label={t('day.timerSubtractSeconds', { seconds: dayTimerStep(remaining, 'subtract') / 1000 })} disabled={timer.durationMs <= dayTimerBounds.shortest} onPress={() => updateDayTimer('subtractTime')} />
        <Text accessibilityRole="timer" accessibilityLabel={t('day.timerSummary', { time })}
          style={[type.text.tally, tabular, styles.reading, { color: remaining === 0 ? palette.danger : palette.ink }]}>
          {time}
        </Text>
        <IconButton surface="paper" icon="add" label={t('day.timerAddSeconds', { seconds: dayTimerStep(remaining, 'add') / 1000 })} disabled={timer.durationMs >= dayTimerBounds.longest} onPress={() => updateDayTimer('addTime')} />
      </View>
      <IconButton surface="paper" icon={running ? 'pause' : 'play'} label={t(running ? 'day.timerPause' : remaining === timer.durationMs ? 'day.timerStart' : 'day.timerResume')} disabled={remaining === 0}
        onPress={() => updateDayTimer(running ? 'pause' : 'start')} />
    </View>
    {remaining === 0 ? <Text accessibilityRole="alert" style={[type.text.strong, styles.finished]}>{t('day.timerFinished')}</Text>
      : null}
  </View>
}

const styles = StyleSheet.create({
  summary: { borderTopWidth: 1, borderTopColor: boardBlock.borderColor, paddingTop: space.xs, marginTop: space.xs },
  summaryReading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  countdown: { color: palette.text, fontSize: 12 },
  summaryStatus: { color: palette.parchment, fontSize: 12 },
  timer: { backgroundColor: palette.paperInset, borderRadius: radius.tile, padding: space.xs },
  // No gap and no wrap: the five controls take 252 of the 256 a 320 wide phone leaves the row.
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  reading: { minWidth: 76, textAlign: 'center' },
  finished: { color: palette.danger, textAlign: 'center' },
})
