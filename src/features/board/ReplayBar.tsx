import { useEffect, useMemo, useState } from 'react'
import { Text } from 'react-native'
import { useStore } from '../../store'
import { phaseMarks } from '../../store/replay'
import { Icon } from '../../ui/icons'
import { grain } from '../../ui/InkTexture'
import { Sheet } from '../../ui/Sheet'
import { feltFoot, font, hoverWash, palette, radius, touch, type } from '../../ui/theme'
import { HistorySlider } from './HistorySlider'
import { phaseIcon } from './ReplayCaption'
import { marksOnSteps } from './replay'
import type { ReplayStep } from './replay'

// On a narrow board the phase and the caption sit above the controls.
const stacked = (width: number) => width < 720
export const replayBarHeight = (width: number) => stacked(width) ? 104 : 68
const stepMs = 2000

interface Props {
  readonly steps: readonly ReplayStep[]
  readonly at: number
  readonly width: number
  readonly bottom: number
  readonly focused: boolean
}

export const ReplayBar = ({ steps, at, width, bottom, focused }: Props) => {
  const { session, t, lookAt, settings } = useStore()
  const [playing, setPlaying] = useState(false)
  const [details, setDetails] = useState(false)
  const log = session?.game.log
  const ticks = useMemo(() => marksOnSteps(phaseMarks(log ?? []), steps).map(({ at, mark }) => ({
    cursor: at, icon: phaseIcon[mark.phase],
    label: mark.phase === 'over' ? t('history.tickOver') : mark.phase === 'setup' ? t('history.phaseSetup')
      : t(mark.phase === 'night' ? 'history.phaseNight' : 'history.phaseDay', { n: mark.night }),
    ...mark.phase === 'night' || mark.phase === 'day' ? { number: mark.night } : {},
  })), [log, steps, t])
  const time = useMemo(() => new Intl.DateTimeFormat(settings.locale, { timeStyle: 'short' }), [settings.locale])
  const step = steps[at]!
  const next = steps[at + 1]
  const current = ticks.findLast(tick => tick.cursor <= at) ?? ticks[0]!
  const when = log?.[step.cursor - 1]?.recordedAt
  const changes = step.changes.map(change => t(change.key, change.values))
  const description = t('history.step', { phase: current.label, n: at + 1, total: steps.length })

  // Only an explicit press starts playback. Never advance a board under a hidden tab or a sheet.
  if (playing && (!next || !focused)) setPlaying(false)
  useEffect(() => {
    if (!playing || !next || !focused) return
    const pause = () => setPlaying(false)
    document.addEventListener('visibilitychange', pause)
    const timer = setTimeout(() => lookAt(next.cursor), stepMs)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, next, focused, lookAt])

  const seek = (index: number) => {
    setPlaying(false)
    const target = steps[index]
    if (target) lookAt(target.cursor)
  }
  const playLabel = t(playing ? 'history.pauseReplay' : 'history.playReplay')
  return (
    <div className="replay-bar" data-stacked={stacked(width)} style={{ height: replayBarHeight(width) + bottom, paddingBottom: bottom }}>
      <ReplayStyles />
      <div className="replay-controls">
        <button type="button" aria-label={t('history.previous')} title={t('history.previous')} disabled={!at} onClick={() => seek(at - 1)}>
          <Icon name="back" size={23} color={palette.text} />
        </button>
        <button type="button" className="replay-play" disabled={steps.length < 2} aria-label={playLabel} title={playLabel}
          onClick={() => {
            if (!next && !playing) lookAt(steps[0]!.cursor)
            setPlaying(!playing)
          }}>
          <Icon name={playing ? 'pause' : 'play'} size={22} color={palette.wine} />
        </button>
        <button type="button" aria-label={t('history.next')} title={t('history.next')} disabled={!next} onClick={() => seek(at + 1)}>
          <Icon name="chevronRight" size={23} color={palette.text} />
        </button>
      </div>
      <HistorySlider value={at} max={steps.length - 1} ticks={ticks} onChange={seek} onGrab={() => setPlaying(false)}
        label={t('history.slider')} valueText={description} />
      <label className="replay-phase" data-long={current.label.length > 8}>
        {current.label.length <= 8 ? <Icon name={current.icon} size={19} color={palette.accent} /> : null}
        <span aria-hidden>{current.label}</span>
        <Icon name="chevronDown" size={16} color={palette.muted} />
        <select aria-label={t('history.jumpToPhase')} value={at} onPointerDown={() => setPlaying(false)}
          onKeyDown={() => setPlaying(false)} onChange={event => seek(Number(event.target.value))}>
          {/* Between markers the current phase must still be a choice to restart it. */}
          {at !== current.cursor ? <option value={at} hidden disabled>{description}</option> : null}
          {ticks.map(tick => <option key={tick.cursor} value={tick.cursor}>{tick.label}</option>)}
        </select>
      </label>
      <div className="replay-caption" aria-live="polite">
        <div className="replay-position" role="group" aria-label={description}>
          {at + 1} / {steps.length}
          {when !== undefined && Number.isFinite(new Date(when).getTime()) ? <time> · {time.format(when)}</time> : null}
        </div>
        {changes.length ? <>
          <span className="replay-change">{changes[0]}{changes.length > 1 ? ` · ${t('history.moreChanges', { count: changes.length - 1 })}` : ''}</span>
          <button type="button" aria-label={t('history.stepDetails')} title={t('history.stepDetails')} aria-haspopup="dialog"
            onClick={() => { setPlaying(false); setDetails(true) }}>
            <Icon name="chevronUp" size={18} color={palette.muted} />
          </button>
        </> : null}
      </div>
      <Sheet visible={details} onClose={() => setDetails(false)} title={t('history.stepDetails')} closeLabel={t('common.close')}>
        <Text style={[type.text.strong, { color: palette.wine }]}>{description}</Text>
        {changes.map((change, i) => <Text key={i} style={[type.text.body, { color: palette.ink }]}>{change}</Text>)}
      </Sheet>
    </div>
  )
}

const ReplayStyles = () => <style href="grimoire-replay" precedence="default">{replayCss}</style>

const replayCss = `
  .replay-bar {
    position: relative; flex: none; box-sizing: border-box; display: grid; align-items: center; grid-template-columns: auto minmax(0, 1fr) auto minmax(180px, 25%);
    column-gap: 12px; padding: 0 max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left));
    background: linear-gradient(to top, ${feltFoot}, transparent 24px), ${grain}, linear-gradient(${palette.feltRaised}, ${palette.felt});
    border-top: 1px solid ${palette.line};
    box-shadow: 0 -3px 14px #12060b55; color: ${palette.text}; font: 16px/20px ${font.body.regular};
  }
  .replay-bar[data-stacked="true"] { grid-template-columns: auto minmax(0, 1fr); column-gap: 6px; padding-inline: max(8px, env(safe-area-inset-left)) max(8px, env(safe-area-inset-right)); }
  .replay-bar[data-stacked="true"] :is(.replay-phase, .replay-caption) { grid-row: 1; }
  .replay-controls { display: flex; }
  .replay-bar button, .replay-phase {
    display: flex; align-items: center; justify-content: center; position: relative; cursor: pointer;
    box-sizing: border-box; height: ${touch}px; padding: 0; border: 0; border-radius: ${radius.control}px;
    background: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation;
  }
  .replay-controls button { width: ${touch}px; border-radius: 50%; }
  .replay-bar button:disabled { opacity: .4; cursor: default; }
  .replay-bar button:enabled:hover, .replay-phase:hover { background: ${hoverWash.felt}; }
  .replay-bar button:enabled:active { opacity: .7; }
  .replay-bar button:focus-visible, .replay-phase:focus-within { outline: 2px solid ${palette.accent}; outline-offset: 1px; }
  .replay-controls .replay-play { background: ${grain}, ${palette.parchment}; box-shadow: 0 2px 6px #16061088; }
  .replay-controls .replay-play:enabled:hover { background: ${palette.text}; }
  .replay-phase {
    gap: 6px; padding: 0 8px; border: 1px solid ${palette.line}; background: #210e1966;
    font: 20px/24px ${font.display.semibold}; max-width: 154px;
  }
  .replay-phase[data-long="true"] { font: 16px/20px ${font.body.bold}; padding-inline: 5px; gap: 4px; }
  .replay-phase span { overflow-wrap: anywhere; min-width: 0; }
  .replay-phase select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 16px; }
  .replay-caption { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; min-height: ${touch}px; padding-inline: 8px 26px; min-width: 0; }
  .replay-caption:not(:has(button)) { padding-right: 0; }
  .replay-position { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: ${palette.accent}; font: 14px/19px ${font.body.bold}; font-variant-numeric: tabular-nums; }
  .replay-position time { color: ${palette.muted}; font-family: ${font.body.regular}; }
  .replay-change { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .replay-caption button { position: absolute; inset: 0; width: 100%; justify-content: flex-end; padding-right: 4px; }
`
