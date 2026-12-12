import { useIsFocused } from 'expo-router'
import { useContext, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { useStore } from '../../store'
import { dayTimerBounds, dayTimerStep, remainingDayTime } from '../../store/dayTimer'
import type { DayTimer } from '../../store/dayTimer'
import { dayTimerOf } from '../../store/session'
import { useFocusVisible } from '../../ui/focus'
import { focusStyle, IconButton, isFocused, isHovered } from '../../ui/Button'
import { formatElapsed } from '../../ui/elapsed'
import { Icon } from '../../ui/icons'
import { PanelVisibilityContext } from '../../ui/Panel'
import { boardBlock, hoverWash, motion, palette, radius, space, tabular, touch, type } from '../../ui/theme'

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

export const DayTimerSummary = ({ interactive = false }: { readonly interactive?: boolean }) => {
  const { board, session, t, updateDayTimer } = useStore()
  const focused = useIsFocused()
  const focusVisible = useFocusVisible()
  // Only the Storyteller sees the suggested time before starting or adjusting it.
  const timer = interactive && session ? dayTimerOf(session) : session?.game.dayTimer
  const visible = !!timer && board?.clock.phase === 'day' && session?.lookingAt === undefined
  const remaining = useRemaining(timer, focused && visible)
  if (!visible) return null
  const time = formatElapsed(Math.ceil(remaining / 1000) * 1000)
  const paused = timer.deadline === undefined && remaining > 0
  const status = remaining === 0 ? t('day.timerFinished') : undefined
  if (interactive) {
    const running = !paused && remaining > 0
    const seconds = dayTimerStep(0, 'add') / 1000
    const action = status ? t('day.timerAddSeconds', { seconds })
      : t(running ? 'day.timerPause' : remaining === timer.durationMs ? 'day.timerStart' : 'day.timerResume')
    return <View style={styles.quick}>
      <View style={styles.summaryReading}>
        {time.length <= 5 && !status ? <Icon name="timer" size={16} color={palette.accent} /> : null}
        <Text accessibilityRole="timer" accessibilityLabel={t('day.timerSummary', { time })}
          style={[type.text.tally, tabular, styles.quickTime, status && styles.expired]}>{time}</Text>
      </View>
      <View style={[styles.key, running && styles.pause, status && styles.lastCall]}>
        {status ? <Text style={[type.text.strong, styles.extra]}>{t('day.timerStep', { step: `+${seconds}` })}</Text>
          : <Icon name={running ? 'pause' : 'play'} size={18} color={running ? palette.text : palette.wine} />}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={action}
        onPress={() => updateDayTimer(status ? 'lastCall' : running ? 'pause' : 'start')}
        style={state => [StyleSheet.absoluteFill, styles.hit, (state.pressed || isHovered(state)) && styles.hover,
          focusStyle(palette, focusVisible && isFocused(state))]} />
    </View>
  }
  return <View style={styles.summary}>
    <View style={styles.summaryReading}>
      <Icon name={paused ? 'pause' : 'timer'} size={14} color={palette.text} />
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
  const focusVisible = useFocusVisible()
  const timer = session ? dayTimerOf(session) : undefined
  const active = focused && (visibility?.open ?? true) && !!timer && session?.lookingAt === undefined
  const remaining = useRemaining(timer, active)
  if (!timer || session?.lookingAt !== undefined) return null
  const running = timer.deadline !== undefined && remaining > 0
  const time = formatElapsed(Math.ceil(remaining / 1000) * 1000)
  const step = (add: boolean) => {
    const seconds = dayTimerStep(remaining, add ? 'add' : 'subtract') / 1000
    const label = t('day.timerStep', { step: `${add ? '+' : '−'}${seconds}` })
    const disabled = add ? timer.durationMs >= dayTimerBounds.longest : timer.durationMs <= dayTimerBounds.shortest
    return <Pressable accessibilityRole="button" disabled={disabled}
      accessibilityLabel={t(add ? 'day.timerAddSeconds' : 'day.timerSubtractSeconds', { seconds })}
      onPress={() => updateDayTimer(add ? 'addTime' : 'subtractTime')}
      style={state => [styles.step, disabled && styles.disabled, (state.pressed || isHovered(state)) && styles.stepHover,
        focusStyle(palette, focusVisible && isFocused(state), 'paper')]}>
      <Text style={[type.text.strong, tabular, styles.increment, label.length > 5 && styles.longStep]}>{label}</Text>
    </Pressable>
  }
  return <View style={styles.timer}>
    {/* Reset and the start and pause control keep their own edges, so the reading sits in the
        middle and no control shifts under the thumb. Reset has nothing to do on a full timer:
        it stays in place, disabled, until the time has moved. */}
    <View style={styles.controls}>
      <IconButton surface="paper" icon="reset" label={t('day.timerReset')} disabled={!running && remaining === timer.durationMs}
        onPress={() => updateDayTimer('reset')} />
      <View style={styles.row}>
        {step(false)}
        <Text accessibilityRole="timer" accessibilityLabel={t('day.timerSummary', { time })}
          style={[type.text.tally, tabular, styles.reading, time.length > 5 && styles.hour, { color: remaining === 0 ? palette.danger : palette.ink }]}>
          {time}
        </Text>
        {step(true)}
      </View>
      <IconButton surface="paper" icon={running ? 'pause' : 'play'} label={t(running ? 'day.timerPause' : remaining === timer.durationMs ? 'day.timerStart' : 'day.timerResume')} disabled={remaining === 0}
        onPress={() => updateDayTimer(running ? 'pause' : 'start')} />
    </View>
    {remaining === 0 ? <Text accessibilityRole="alert" style={[type.text.strong, styles.finished]}>{t('day.timerFinished')}</Text>
      : null}
  </View>
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1,
    borderTopColor: boardBlock.borderColor, minHeight: touch + 1, paddingLeft: space.sm, paddingRight: space.xs },
  quickTime: { fontSize: 22, lineHeight: 26, color: palette.text },
  expired: { color: palette.accent },
  key: { minWidth: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.tile, backgroundColor: palette.parchment },
  pause: { backgroundColor: palette.line },
  lastCall: { backgroundColor: palette.accent, paddingHorizontal: space.xs },
  extra: { color: palette.onAccent, fontSize: 14 },
  hit: { borderRadius: boardBlock.borderRadius },
  hover: { backgroundColor: hoverWash.felt },
  step: { width: touch, minHeight: touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.tile },
  increment: { fontSize: 14, color: palette.wine },
  longStep: { fontSize: 12, letterSpacing: -0.4 },
  disabled: { opacity: motion.disabledOpacity },
  stepHover: { backgroundColor: hoverWash.paper },
  summary: { borderTopWidth: 1, borderTopColor: boardBlock.borderColor, paddingTop: space.xs, marginTop: space.xs },
  summaryReading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  countdown: { color: palette.text, fontSize: 12 },
  summaryStatus: { color: palette.parchment, fontSize: 12 },
  timer: { backgroundColor: palette.paperInset, borderRadius: radius.tile, padding: space.xs },
  // No gap and no wrap: the five controls take 252 of the 256 a 320 wide phone leaves the row.
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  reading: { minWidth: 76, textAlign: 'center', fontSize: 26 },
  hour: { fontSize: 20 },
  finished: { color: palette.danger, textAlign: 'center' },
})
