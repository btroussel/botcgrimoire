import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import type { ScrollViewInstance } from 'react-native'

import type { IconName } from '../../ui/icons'
import { Icon } from '../../ui/icons'
import { font, palette, space, tabular } from '../../ui/theme'

// Where a phase opens on the track: its glyph and number sit over the step that shows it.
export interface HistoryTick {
  readonly cursor: number
  readonly icon: IconName
  readonly number?: number
  readonly label: string // the phase in words, for a pointer's tooltip
}

interface Props {
  readonly value: number
  readonly max: number
  readonly ticks: readonly HistoryTick[]
  readonly onChange: (value: number) => void
  readonly label: string
  readonly valueText: string
  readonly onGrab: () => void
}

const row = 44
const glyph = 16
const digit = 8 // a bold tabular digit at 12 px, rounded up
// Below this spacing the step marks would merge into a bar, so only the phases keep theirs.
const leastStepGap = 6

export const HistorySlider = ({ value, max: range, ticks, onChange, label, valueText, onGrab }: Props) => {
  const p = palette
  const [available, setAvailable] = useState(0)
  const scroll = useRef<ScrollViewInstance>(null)
  const scrollOffset = useRef(0)
  const { widths, inset, span, width, phaseAt, steps } = useMemo(() => {
    const tickWidths = ticks.map(tick => glyph + (tick.number !== undefined ? 3 + String(tick.number).length * digit : 0))
    // The glyph sits on its step and the number runs to its right, so the right end needs the room.
    const edgeInset = Math.max(16, ...tickWidths.map(w => w - glyph / 2))
    // Marks and the thumb share one scale. Phases crowded together widen the track, which scrolls.
    let trackSpan = Math.max(1, available - 2 * edgeInset)
    ticks.forEach((tick, index) => {
      const previous = ticks[index - 1]
      if (previous && tick.cursor > previous.cursor) trackSpan = Math.max(trackSpan,
        (tickWidths[index - 1]! + space.sm) * range / (tick.cursor - previous.cursor))
    })
    const phases = new Set(ticks.map(tick => tick.cursor))
    const marks = range > 0 && trackSpan / range >= leastStepGap ? Array.from({ length: range + 1 }, (_, i) => i) : [...phases]
    return { widths: tickWidths, inset: edgeInset, span: trackSpan, width: trackSpan + 2 * edgeInset, phaseAt: phases, steps: marks }
  }, [ticks, available, range])
  const x = (cursor: number) => inset + (range > 0 ? cursor / range * span : 0)
  const active = ticks.findLast(tick => tick.cursor <= value) ?? ticks[0]
  useEffect(() => {
    const position = inset + (range > 0 ? value / range * span : 0)
    if (position < scrollOffset.current + 16 || position > scrollOffset.current + available - 16)
      scroll.current?.scrollTo({ x: Math.max(0, position - available / 2), animated: false })
  }, [value, available, inset, span, range])
  return <>
    <style href="replay-track" precedence="default">{`
      .replay-range {
        position: absolute; top: 0; height: ${row}px; margin: 0; padding: 14px 0 0; box-sizing: border-box;
        appearance: none; background: transparent; cursor: pointer; border: 0; border-radius: 4px;
      }
      .replay-range:focus-visible { outline: 2px solid ${p.accent}; outline-offset: -2px; }
      .replay-range::-webkit-slider-thumb { ${thumb} }
      .replay-range::-moz-range-thumb { ${thumb} }
      .replay-range::-moz-range-track { background: transparent; }
    `}</style>
    <View style={styles.track} onLayout={event => setAvailable(event.nativeEvent.layout.width)}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} onScroll={event => { scrollOffset.current = event.nativeEvent.contentOffset.x }} scrollEventThrottle={16}>
        <View style={{ width, height: row }}>
          <View pointerEvents="none" style={[styles.rail, { left: inset, width: span }]}>
            <View style={[styles.fill, { width: x(value) - inset }]} />
          </View>
          {/* Every step the replay can stop on, a longer brass mark where a phase opens. */}
          {steps.map(step => <View key={step} pointerEvents="none" style={[styles.step, { left: x(step) },
            phaseAt.has(step) ? { top: 24, height: 12, backgroundColor: p.accent } : { backgroundColor: p.muted }]} />)}
          {ticks.map((tick, index) => {
            const colour = active?.cursor === tick.cursor ? p.accent : p.muted
            return <View key={tick.cursor} pointerEvents="none" aria-hidden style={[styles.mark, { left: x(tick.cursor) - glyph / 2, width: widths[index] }]}>
              <Icon name={tick.icon} size={glyph} color={colour} />
              {tick.number !== undefined ? <Text style={[styles.number, tabular, { color: colour }]}>{tick.number}</Text> : null}
            </View>
          })}
          {/* The range input takes the whole row, so a tap on a phase's mark lands on that phase. */}
          <input type="range" className="replay-range" min={0} max={range} step={1} value={value} disabled={range === 0}
            aria-label={label} aria-valuetext={valueText} title={active?.label} onPointerDown={onGrab}
            onChange={event => onChange(Number(event.currentTarget.value))} style={{ left: inset - 8, width: span + 16 }} />
        </View>
      </ScrollView>
    </View>
  </>
}

const thumb = `
  appearance: none; width: 16px; height: 16px; box-sizing: border-box; border-radius: 50%;
  background: ${palette.parchment}; border: 3px solid ${palette.accent}; box-shadow: 0 1px 5px #140609aa;
`

const styles = StyleSheet.create({
  track: { minWidth: 0 },
  rail: { position: 'absolute', top: 27, height: 4, borderRadius: 2, backgroundColor: palette.line },
  fill: { height: 4, backgroundColor: palette.accent },
  mark: { position: 'absolute', top: 0, height: glyph, flexDirection: 'row', alignItems: 'center', gap: 3 },
  number: { fontFamily: font.body.bold, fontSize: 12, lineHeight: glyph },
  step: { position: 'absolute', top: 31, width: 1, height: 4 },
})
