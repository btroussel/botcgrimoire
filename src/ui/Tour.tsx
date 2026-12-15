// The tour's card: the board darkens a little, a light rests on one control, and a sheet of
// paper beside it names the gesture in a few words. One step at a time; a tour of several steps
// counts them in the title's corner and offers Skip beside Next. Rules in docs/ui.md#the-tour.
import { useCallback, useLayoutEffect, useState } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'

import type { Translate } from '../content'
import { Appear } from './Appear'
import { useBackCloses } from './back'
import { Button } from './Button'
import { PaperTexture } from './PaperTexture'
import { hairline, palette, radius, scrim, shadows, space, type } from './theme'
import type { PointerStep, TourStep, TourTarget } from './tourSteps'
import { isNewTo, tourSteps } from './tourSteps'

// How far the light reaches past its control, the card's widest, and its gap from the light.
const glow = 8
const cardWidth = 320
const edge = 16
const arrow = 16

interface Box { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

const boxOf = (element: Element | null | undefined): Box | undefined => {
  const rect = element?.getBoundingClientRect()
  return rect && rect.width > 0 ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : undefined
}

// A token near the upper left of the ring, where a card fits under it and the thumb is not on it.
const discBox = (): Box | undefined => {
  const discs = Array.from(document.querySelectorAll('[data-seat-disc]')).map(boxOf).filter((box): box is Box => !!box)
  const aim = { x: globalThis.innerWidth * 0.3, y: globalThis.innerHeight * 0.38 }
  const distance = (box: Box) => Math.hypot(box.x + box.width / 2 - aim.x, box.y + box.height / 2 - aim.y)
  return discs.sort((a, b) => distance(a) - distance(b))[0]
}

// The paper tabs alone, not the strip they hang on, which runs the height of the board.
const tabsBox = (): Box | undefined => {
  const tabs = Array.from(document.querySelectorAll('[data-tour="tabs"] [aria-expanded]')).map(boxOf).filter((box): box is Box => !!box)
  if (tabs.length === 0) return undefined
  const x = Math.min(...tabs.map(box => box.x))
  const y = Math.min(...tabs.map(box => box.y))
  return { x, y, width: Math.max(...tabs.map(box => box.x + box.width)) - x, height: Math.max(...tabs.map(box => box.y + box.height)) - y }
}

const selectors: Readonly<Record<'bluffs' | 'chip' | 'openTab' | 'plaque' | 'show', string>> = {
  bluffs: '#tour-bluffs',
  chip: '[data-chip]',
  openTab: '[data-tour="tabs"] [aria-expanded="true"]',
  plaque: '#tour-plaque',
  show: '[data-tour="show"]',
}

// The first character on the new game's sheet: the part of its row a tap or a long press answers.
const sheetRowBox = (): Box | undefined => boxOf(document.querySelector('[id^="script-sheet-name-"]')?.closest('[aria-pressed]'))

export const tourTargetBox = (target: TourTarget): Box | undefined =>
  target === 'disc' ? discBox() : target === 'tabs' ? tabsBox() : target === 'sheetRow' ? sheetRowBox() : boxOf(document.querySelector(selectors[target]))

const round = (target: TourTarget) => target === 'disc' || target === 'chip'

// The light: a circle round a token or a reminder, a rounded box round anything else.
const lightOf = (target: TourTarget, box: Box): Box & { readonly radius: number } => {
  if (!round(target)) return { x: box.x - glow, y: box.y - glow, width: box.width + 2 * glow, height: box.height + 2 * glow, radius: radius.sheet }
  const size = Math.max(box.width, box.height) + 2 * glow
  return { x: box.x + box.width / 2 - size / 2, y: box.y + box.height / 2 - size / 2, width: size, height: size, radius: size / 2 }
}

const textKeys = (step: TourStep, mouse: boolean) => {
  const base = `${step[0]!.toUpperCase()}${step.slice(1)}` as Capitalize<TourStep>
  const name = tourSteps[step].pointer && mouse ? `${base as Capitalize<PointerStep>}Mouse` as const : base
  return { title: `board.tour${name}Title`, body: `board.tour${name}Body` } as const
}

export interface TourProps {
  readonly steps: readonly TourStep[] // empty when no tour is showing
  readonly t: Translate
  readonly firstGameAt: number | undefined // the device's oldest game, which says what is new
  readonly onSeen: (steps: readonly TourStep[]) => void // the tour ended, finished or skipped
}

export const Tour = ({ steps, t, firstGameAt, onSeen }: TourProps) => {
  const [at, setAt] = useState(0)
  const [box, setBox] = useState<Box>()
  const [cardHeight, setCardHeight] = useState(0)
  const [viewport, setViewport] = useState({ width: globalThis.innerWidth ?? 0, height: globalThis.innerHeight ?? 0 })
  const [mouse] = useState(() => globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true)
  const step = steps[at]
  const target = step ? tourSteps[step].target : undefined
  useBackCloses(!!step && !!target)
  if (steps.length === 0 && at !== 0) setAt(0)

  // The control is measured once the board has drawn, again for each step, since two steps can
  // light the same kind of control, and whenever the window changes.
  useLayoutEffect(() => {
    if (!target) return
    // A frame without the target would flash the next card in the middle of the board.
    const measure = () => {
      setBox(tourTargetBox(target))
      setViewport({ width: globalThis.innerWidth, height: globalThis.innerHeight })
    }
    measure()
    globalThis.addEventListener('resize', measure)
    return () => globalThis.removeEventListener('resize', measure)
  }, [step, target])

  const end = useCallback(() => { setAt(0); setBox(undefined); onSeen(steps) }, [onSeen, steps])
  const next = useCallback(() => at + 1 < steps.length ? setAt(at + 1) : end(), [at, steps.length, end])

  if (!step || !target) return null
  const keys = textKeys(step, mouse)
  const title = t(keys.title)
  const single = steps.length === 1
  const last = at === steps.length - 1
  const fresh = isNewTo(step, firstGameAt)

  const width = Math.min(cardWidth, viewport.width - 2 * edge)
  const light = box ? lightOf(target, box) : undefined
  const below = !light || viewport.height - (light.y + light.height) >= cardHeight + arrow + edge
  const centre = light ? light.x + light.width / 2 : viewport.width / 2
  const left = Math.max(edge, Math.min(viewport.width - edge - width, centre - width / 2))
  const top = !light ? viewport.height / 2 - cardHeight / 2
    : below ? light.y + light.height + arrow : Math.max(edge, light.y - arrow - cardHeight)
  const pointerLeft = Math.max(radius.dialog, Math.min(width - radius.dialog - arrow, centre - left - arrow / 2))

  return (
    <Modal visible transparent animationType="none" onRequestClose={end} aria-label={title}>
      {/* Taps on the board wait until the card is answered; the light only shows where to look. */}
      <View {...({ dataSet: { shade: scrim.tour } } as object)} style={[styles.fill, styles.clip]}>
        {/* The shade is the light's own shadow spread over the whole screen, so the hole is exact. */}
        {light ? <div aria-hidden style={{ position: 'absolute', left: light.x, top: light.y, width: light.width, height: light.height,
          borderRadius: light.radius, border: `2px solid ${palette.accent}`, boxSizing: 'border-box', pointerEvents: 'none',
          boxShadow: `0 0 0 200vmax ${scrim.tour}` }} />
          : <View pointerEvents="none" style={[styles.fill, { backgroundColor: scrim.tour }]} />}
      </View>
      <View onLayout={event => setCardHeight(event.nativeEvent.layout.height)}
        style={[styles.card, { left, top, width, opacity: cardHeight > 0 ? 1 : 0 }]}>
        <PaperTexture radius={radius.dialog} />
        {light ? <View pointerEvents="none" style={[styles.pointer, below ? { top: -arrow / 2 } : { bottom: -arrow / 2 }, { left: pointerLeft }]} /> : null}
        {fresh ? <Text style={styles.seal}>{t('board.tourNew')}</Text> : null}
        <Appear key={step} from={1} style={{ gap: space.xs }}>
          <View style={styles.heading}>
            <Text style={[type.display.title, styles.title, { color: palette.ink }]}>{title}</Text>
            {single ? null : <Text style={[type.text.small, styles.count, { color: palette.inkMuted }]}>{t('board.tourCount', { n: at + 1, total: steps.length })}</Text>}
          </View>
          <Text style={[type.text.body, { color: palette.ink }]}>{t(keys.body)}</Text>
        </Appear>
        <View style={styles.actions}>
          {single ? null : <View style={styles.skip}><Button label={t('board.tourSkip')} onPress={end} variant="text" surface="paper" /></View>}
          <Button label={t(last ? 'board.tourDone' : 'board.tourNext')} onPress={next} variant="primary" surface="paper" />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  clip: { overflow: 'hidden' },
  card: { position: 'absolute', borderRadius: radius.dialog, padding: space.lg, paddingBottom: space.md, gap: space.xs,
    backgroundColor: palette.parchment, borderWidth: hairline, borderColor: palette.parchmentShade, boxShadow: shadows.sheet },
  pointer: { position: 'absolute', width: arrow, height: arrow, backgroundColor: palette.parchment, transform: [{ rotate: '45deg' }] },
  heading: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  title: { flex: 1 },
  count: { flexShrink: 0 },
  // Skip sits at the left of Next's line, its text set back to the card's edge.
  skip: { marginLeft: -space.lg, marginRight: 'auto' },
  seal: { ...type.text.label, alignSelf: 'flex-start', paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: 999,
    backgroundColor: palette.danger, color: palette.onDanger, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm, marginTop: space.xs },
})
