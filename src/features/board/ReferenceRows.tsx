import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { TextStyle } from 'react-native'

import type { SeatId } from '../../engine'
import type { CharacterId, NightMarker, Team, Translate } from '../../content'
import { character } from '../../content'
import { AbilityText } from '../../ui/AbilityText'
import { Art } from '../../ui/Art'
import { focusRingProps, isHovered } from '../../ui/Button'
import { CharacterIcon } from '../../ui/CharacterIcon'
import { nightMarkerArt } from '../../ui/scriptSheet/Reference'
import { RuleList } from '../../ui/scriptSheet/Rules'
import { font, palette, space, touch, type } from '../../ui/theme'
import { nightInstruction } from './nightInstruction'

const phoneRoleName = { fontSize: 14, lineHeight: 20 }

// One ResizeObserver shared by every row in the open reference sheet instead of one per row.
type ObserveResize = (elements: readonly HTMLElement[], onResize: () => void) => () => void
const ResizeRegistryContext = createContext<ObserveResize | undefined>(undefined)

// Descriptions begin beyond the compact opening, so the paper's edge reveals them naturally.
// The drawer drives `--ref-expansion` directly on its root so rows never re-render while sliding.
const ReferenceDescription = ({ compact, width, children }: {
  readonly compact: boolean; readonly width: number; readonly children: ReactNode
}) => {
  const content = useRef<HTMLDivElement>(null)
  const observe = useContext(ResizeRegistryContext)
  const [heights, setHeights] = useState({ compact: 42, full: 42 })
  useLayoutEffect(() => {
    const text = content.current
    const identity = text?.parentElement?.previousElementSibling
    if (!text || !(identity instanceof HTMLElement)) return
    const measure = () => {
      const nextCompact = Math.max(42, identity.offsetHeight)
      const full = Math.max(nextCompact, text.offsetHeight)
      setHeights(previous => previous.compact === nextCompact && previous.full === full ? previous : { compact: nextCompact, full })
    }
    measure()
    if (observe) return observe([text, identity], measure)
    const observer = new ResizeObserver(measure)
    observer.observe(text)
    observer.observe(identity)
    return () => observer.disconnect()
  }, [observe])
  // Start at the space the identity already needs. Only the extra description height grows.
  const height = heights.full === heights.compact
    ? heights.compact
    : `calc(${heights.compact}px + ${heights.full - heights.compact}px * var(--ref-expansion, 0))`
  return <div aria-hidden={compact} style={{ width, boxSizing: 'border-box', flexShrink: 0, minWidth: 0, height,
    position: 'relative', overflow: 'hidden' }}>
    {/* A row that takes taps is a button, which centres its text unless told otherwise. */}
    <div ref={content} style={{ position: 'absolute', top: 0, left: space.sm, right: 0, textAlign: 'start' }}>{children}</div>
  </div>
}

// What every row shares: its place on the fixed sheet and whether the paper is still compact.
export interface RowLayout {
  readonly phone: boolean
  readonly nameColumnWidth: number
  readonly artSize: number
  readonly compact: boolean
  readonly descriptionWidth: number
  readonly foldWidth: number // the text's width when it unfolds under a compact row
}

export interface SeatLocator {
  readonly preview: (ids: readonly SeatId[]) => void
  readonly find: (id: SeatId) => void
}

export interface Player {
  readonly id: SeatId
  readonly name: string
  readonly alive: boolean
}

// Each row redraws only when its own text, players or the paper's opening change.
const samePlayers = (a: readonly Player[], b: readonly Player[]) =>
  a === b || (a.length === b.length && a.every((player, i) => player.id === b[i]!.id && player.name === b[i]!.name && player.alive === b[i]!.alive))
const sameLayout = (a: RowLayout, b: RowLayout) => (Object.keys(a) as (keyof RowLayout)[]).every(key => a[key] === b[key])
const sameRow = <P extends { readonly layout: RowLayout; readonly players: readonly Player[] }>(a: P, b: P) =>
  (Object.keys(a) as (keyof P)[]).every(key => key === 'players' ? samePlayers(a.players, b.players)
    : key === 'layout' ? sameLayout(a.layout, b.layout) : a[key] === b[key])

// One row on every sheet: the art and the name, and the text beside them once the paper is out.
// Spacing alone sets the rows apart: a line under each was a stub while the paper showed names
// and made a table of the open sheet. The row last tapped lies under the wash, and while the paper
// shows names only its text unfolds under its name: one ability is read without the paper
// covering the board.
export const Row = ({ layout, identity, text, picked, onPress, rowLabel, details }: {
  readonly rowLabel?: string | undefined
  readonly details?: ReactNode // under the row being read, whatever the paper's opening
  readonly layout: RowLayout
  readonly identity: ReactNode
  readonly text: ((style: TextStyle) => ReactNode) | undefined
  readonly picked: boolean
  readonly onPress: () => void
}) => {
  const compact = layout.compact
  const line = <>
    <View style={[styles.identity, { width: layout.nameColumnWidth }]}>{identity}</View>
    {text ? <ReferenceDescription compact={compact} width={layout.descriptionWidth}>{text(type.text.body)}</ReferenceDescription> : null}
  </>
  return <View>
    {picked ? <View pointerEvents="none" style={styles.here} /> : null}
    {/* A player name needs its own button. Put the row's button behind the paper in that case,
        leaving the full column of artwork and the title available to open the instruction. */}
    <View>
      <Pressable {...focusRingProps('paper')} accessibilityRole="button" onPress={onPress} accessibilityLabel={rowLabel}
        aria-expanded={compact && text ? picked : undefined} aria-current={picked ? 'true' : undefined}
        style={rowLabel ? StyleSheet.absoluteFill : styles.rowLine}>
        {rowLabel ? null : line}
      </Pressable>
      {rowLabel ? <View style={[styles.rowLine, styles.linked]}>{line}</View> : null}
    </View>
    {compact && picked && text ? <View style={[styles.fold, { width: layout.foldWidth }]}>{text(type.text.small)}</View> : null}
    {picked && details ? details : null}
  </View>
}

const Name = ({ label, color, players, deadLabel, phone, links, nightSize }: {
  readonly nightSize?: number
  readonly links?: ReactNode
  readonly label: string; readonly color: string; readonly players: readonly Player[]; readonly deadLabel: string; readonly phone: boolean
}) => <View style={[styles.names, nightSize && !players.length ? { minHeight: nightSize, justifyContent: 'center' } : null]}>
  <Text aria-hidden={!!links} style={[type.text.strong, phone ? phoneRoleName : undefined, { color },
    nightSize && players.length ? { lineHeight: nightSize / 2 } : null]}>{label}</Text>
  {links ? <View style={styles.links}>{links}</View> : players.length ? <Text style={[type.text.small, nightSize ? { lineHeight: nightSize / 2 } : styles.playerNames, styles.muted]}>
    {players.map((seat, index) => <Text key={seat.id}>
      {index ? ', ' : ''}
      <Text style={!seat.alive ? styles.crossed : undefined}
        accessibilityLabel={seat.alive ? seat.name : `${seat.name}, ${deadLabel}`}>
        {seat.name}
      </Text>
    </Text>)}
  </Text> : null}
</View>

interface CharacterRowProps {
  readonly layout: RowLayout
  readonly id: string
  readonly team: Team
  readonly name: string
  readonly ability: string
  readonly rules?: readonly string[] | undefined // the Bootlegger's homebrew rules, read after its ability as on the sheet
  readonly rulesLabel?: string | undefined
  readonly players: readonly Player[] // the seats holding, shown or granted this character
  readonly deadLabel: string
  readonly picked: boolean
  readonly onPick: (id: string) => void
  readonly details?: ReactNode // given to the picked row alone, so the others keep their memo
}

export const CharacterRow = memo(function CharacterRow({ layout, id, team, name, ability, rules, rulesLabel, players, deadLabel, picked, onPick, details }: CharacterRowProps) {
  return <Row layout={layout} picked={picked} onPress={() => onPick(id)} details={details}
    identity={<>
      <View style={[styles.art, { width: layout.artSize }]}>
        <CharacterIcon id={id} team={team} size={layout.artSize} lazy />
      </View>
      <Name label={name} color={palette.teamOnPaper[team]} players={players} deadLabel={deadLabel} phone={layout.phone} />
    </>}
    text={style => <>
      <Text style={[style, styles.ink]}><AbilityText text={ability} /></Text>
      {rules?.length && rulesLabel ? <RuleList label={rulesLabel} rules={rules} text={style} p={palette} /> : null}
    </>} />
}, sameRow)

interface NightRowProps {
  readonly locator: SeatLocator | undefined
  readonly t: Translate
  readonly layout: RowLayout
  readonly id: string
  readonly label: string
  readonly character: CharacterId | undefined
  readonly marker: NightMarker | undefined
  readonly instruction: string
  readonly players: readonly Player[]
  readonly deadLabel: string
  readonly picked: boolean
  readonly onPick: (id: string) => void
  readonly details?: ReactNode // given to the picked row alone, so the others keep their memo
}

export const NightRow = memo(function NightRow({ layout, locator, t, id: entry, label, character: id, marker, instruction, players, deadLabel, picked, onPick, details }: NightRowProps) {
  const parts = useMemo(() => nightInstruction(instruction).filter(part => part.kind !== 'reminder'), [instruction])
  const art = marker !== undefined ? nightMarkerArt[marker] : undefined
  const { artSize } = layout
  const links = locator && players.length ? players.map(player =>
    <Pressable {...focusRingProps('paper')} key={player.id} accessibilityRole="button"
      accessibilityLabel={t('board.findSeat', { name: player.alive ? player.name : `${player.name}, ${deadLabel}` })}
      onPress={() => locator.find(player.id)}
      style={styles.find}>
      {state => <Text style={[type.text.small, styles.muted, { lineHeight: artSize / 2 }, (isHovered(state) || state.pressed) && styles.hover,
        !player.alive && styles.crossed]}>{player.name}</Text>}
    </Pressable>) : null
  return <div onPointerEnter={event => {
    if (event.pointerType === 'mouse') locator?.preview(players.map(player => player.id))
  }} onPointerLeave={event => {
    if (event.pointerType === 'mouse') locator?.preview([])
  }}>
    <Row layout={layout} picked={picked} onPress={() => onPick(entry)} rowLabel={links ? label : undefined} details={details}
      identity={<>
        <View style={[styles.art, { width: artSize }]}>
          {id ? <CharacterIcon id={id} size={artSize} lazy /> : art !== undefined ?
            <Art source={art} style={{ width: artSize, height: artSize }} /> : null}
        </View>
        <Name label={label} color={id ? palette.teamOnPaper[character(id).team] : palette.ink} links={links}
          players={players} deadLabel={deadLabel} phone={layout.phone} nightSize={artSize} />
      </>}
      text={parts.length ? style => <Text style={[style, styles.ink]}>
        {parts.map((part, index) => <Text key={index} style={part.kind === 'emphasis' ? styles.emphasis : undefined}>{part.text}</Text>)}
      </Text> : undefined} />
  </div>
}, sameRow)

export const ReferenceRows = ({ children }: { readonly children: ReactNode }) => {
  // One shared ResizeObserver for all description rows while the sheet is open.
  const resizeCallbacks = useRef(new Map<Element, () => void>())
  const resizeObserver = useRef<ResizeObserver | undefined>(undefined)
  useEffect(() => () => {
    resizeObserver.current?.disconnect()
    resizeObserver.current = undefined
    resizeCallbacks.current.clear()
  }, [])
  const observeResize = useCallback<ObserveResize>((elements, onResize) => {
    if (!resizeObserver.current) {
      resizeObserver.current = new ResizeObserver(entries => {
        const fired = new Set<() => void>()
        for (const entry of entries) {
          const cb = resizeCallbacks.current.get(entry.target)
          if (cb && !fired.has(cb)) { fired.add(cb); cb() }
        }
      })
    }
    const observer = resizeObserver.current
    for (const el of elements) {
      resizeCallbacks.current.set(el, onResize)
      observer.observe(el)
    }
    return () => {
      for (const el of elements) {
        resizeCallbacks.current.delete(el)
        observer.unobserve(el)
      }
    }
  }, [])
  return <ResizeRegistryContext.Provider value={observeResize}>{children}</ResizeRegistryContext.Provider>
}

const styles = StyleSheet.create({
  rowLine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.sm },
  linked: { pointerEvents: 'none', paddingTop: space.xs, paddingBottom: 0 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs },
  find: { pointerEvents: 'auto', flexGrow: 1, maxWidth: '100%', minWidth: touch, minHeight: touch },
  hover: { color: palette.wine, textDecorationLine: 'underline' },
  fold: { paddingBottom: space.sm },
  // The row being read. The wash covers the whole row, so the text being read is marked with its
  // name, and reaches into the sheet's margin, so the art and text keep their column.
  here: { position: 'absolute', top: space.xxs, bottom: space.xxs, left: -space.sm, right: -space.sm, borderRadius: 6,
    backgroundColor: palette.paperPressed },
  identity: { flexShrink: 0, flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  art: { minHeight: 36, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  names: { flex: 1, minWidth: 0 },
  playerNames: { marginTop: space.xxs },
  ink: { color: palette.ink },
  muted: { color: palette.inkMuted },
  crossed: { textDecorationLine: 'line-through', color: palette.inkMuted },
  emphasis: { fontFamily: font.body.bold },
})
