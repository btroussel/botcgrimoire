import { createContext, memo, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, HTMLAttributes, ReactNode, RefObject, SetStateAction } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import type { TextStyle, ViewInstance } from 'react-native'

import type { CharacterId, NightMarker, Script, Team } from '../../content'
import { asCharacterId, character, gameText, scriptName, scriptRules } from '../../content'
import { useStore } from '../../store'
import { jinxesAmong, listed, nightOrders, sheetTeams, teamLabels } from '../../store/scriptSheet'
import { AbilityText } from '../../ui/AbilityText'
import { Art } from '../../ui/Art'
import { focusStyle, isFocused, isHovered } from '../../ui/Button'
import { CharacterIcon } from '../../ui/CharacterIcon'
import type { SeatView } from './board'
import { boardLayoutFor, referenceCompactWidth, referenceTabWidth } from './boardLayout'
import { domElement, layerAbove, useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { nightInstruction } from './nightInstruction'
import { PaperTexture } from '../../ui/PaperTexture'
import { nightMarkerArt } from '../../ui/scriptSheet/Reference'
import { RuleList } from '../../ui/scriptSheet/Rules'
import { Segment } from './Segment'
import { font, indexTab, palette, space, touch, type } from '../../ui/theme'
import { nightEntries, recordedCharacters, seatCharacters } from './nightReference'
import { useReferenceDrawer } from './useReferenceDrawer'

export type ReferenceTab = 'characters' | 'first' | 'other'

export interface ReferenceRailProps {
  readonly tab: ReferenceTab | null
  readonly onTabChange: (tab: ReferenceTab | null) => void
  readonly width: number
  readonly height: number
  readonly maximumWidth: number
  readonly dragging: boolean
  readonly dragHandlers: HTMLAttributes<HTMLDivElement>
  readonly onResizeKey: HTMLAttributes<HTMLDivElement>['onKeyDown']
  readonly bottomClearance: number // the status plaque floats over the paper's foot
  readonly town?: ReferenceTown | undefined
}

// A shared town's sheet, on a screen with no grimoire: the script, the seats as that screen draws
// them, and the moment of the game, which clears the nights' rows as the Storyteller's does.
export interface ReferenceTown {
  readonly script: Script
  readonly seats: readonly SeatView[]
  readonly moment: string
}

const tabKeys = {
  characters: 'board.referenceCharacters', first: 'board.sheetFirstNight', other: 'board.sheetOtherNights',
} as const
const markerKeys = {
  dusk: 'board.markerDusk', dawn: 'board.markerDawn', minionInfo: 'board.markerMinionInfo', demonInfo: 'board.markerDemonInfo',
} as const
const tabs = Object.keys(tabKeys) as ReferenceTab[]
// A tab's label reads bottom to top. Vertical text keeps Han, kana and Hangul upright, so every
// script is laid on its side, as Latin letters already are.
const tabLabel = { writingMode: 'vertical-rl', textOrientation: 'sideways', whiteSpace: 'nowrap', fontFamily: font.body.bold,
  fontSize: 13, letterSpacing: 1, textTransform: 'uppercase' } as const
const tabMinimum = 124
const tabPadding = space.xs // between a label's ends and its tab's

// The labels set as the tabs set them, out of sight, to tell how long each runs. A tab cannot
// size itself from the label it draws: the icon tabs draw none, and whether the labelled tabs
// fit, which decides between the two, depends on these lengths.
const TabLabelRuler = ({ labels, onMeasure }: {
  readonly labels: readonly string[]; readonly onMeasure: Dispatch<SetStateAction<readonly number[]>>
}) => {
  const ruler = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const words = [...ruler.current!.children] as HTMLElement[]
    const measure = () => {
      const lengths = words.map(word => word.offsetHeight)
      onMeasure(previous => lengths.every((length, index) => length === previous[index]) ? previous : lengths)
    }
    measure()
    // A font that loads late or another language changes the lengths.
    const observer = new ResizeObserver(measure)
    words.forEach(word => observer.observe(word))
    return () => observer.disconnect()
  }, [onMeasure])
  return <div ref={ruler} aria-hidden="true" style={{ ...tabLabel, position: 'absolute', width: 0, height: 0, overflow: 'hidden', visibility: 'hidden' }}>
    {labels.map((label, index) => <span key={index} style={{ position: 'absolute' }}>{label}</span>)}
  </div>
}

const identityWidth = 168
// How far a tab that is not open slides under the edge of the sheet.
const tabTuck = 6
// The sheet and its tabs round their outer corners alike.
const paperRadius = 7
const phoneRoleName = { fontSize: 14, lineHeight: 20 }

// One ResizeObserver shared by every row in the open reference sheet instead of one per row.
type ObserveResize = (elements: readonly HTMLElement[], onResize: () => void) => () => void
const ResizeRegistryContext = createContext<ObserveResize | undefined>(undefined)

// Descriptions begin beyond the compact opening, so the paper's edge reveals them naturally.
const ReferenceDescription = ({ expansion, width, children }: {
  readonly expansion: number; readonly width: number; readonly children: ReactNode
}) => {
  const content = useRef<HTMLDivElement>(null)
  const observe = useContext(ResizeRegistryContext)
  const [heights, setHeights] = useState({ compact: 42, full: 42 })
  useLayoutEffect(() => {
    const text = content.current
    const identity = text?.parentElement?.previousElementSibling
    if (!text || !(identity instanceof HTMLElement)) return
    const measure = () => {
      const compact = Math.max(42, identity.offsetHeight)
      const full = Math.max(compact, text.offsetHeight)
      setHeights(previous => previous.compact === compact && previous.full === full ? previous : { compact, full })
    }
    measure()
    if (observe) return observe([text, identity], measure)
    const observer = new ResizeObserver(measure)
    observer.observe(text)
    observer.observe(identity)
    return () => observer.disconnect()
  }, [observe])
  // Start at the space the identity already needs. Only the extra description height grows.
  const height = heights.compact + (heights.full - heights.compact) * expansion
  return <div aria-hidden={expansion === 0} style={{ width, boxSizing: 'border-box', flexShrink: 0, minWidth: 0, height,
    position: 'relative', overflow: 'hidden' }}>
    {/* A row that takes taps is a button, which centres its text unless told otherwise. */}
    <div ref={content} style={{ position: 'absolute', top: 0, left: space.sm, right: 0, textAlign: 'start' }}>{children}</div>
  </div>
}

// What every row shares: its place on the fixed sheet and how far the paper has opened.
interface RowLayout {
  readonly phone: boolean
  readonly nameColumnWidth: number
  readonly artSize: number
  readonly expansion: number
  readonly descriptionWidth: number
  readonly foldWidth: number // the text's width when it unfolds under a compact row
  readonly focusVisible: boolean
}

interface Player {
  readonly id: string
  readonly name: string
  readonly alive: boolean
}

const noPlayers: readonly Player[] = []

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
const Row = ({ layout, identity, text, picked, onPress }: {
  readonly layout: RowLayout
  readonly identity: ReactNode
  readonly text: ((style: TextStyle) => ReactNode) | undefined
  readonly picked: boolean
  readonly onPress: () => void
}) => {
  const compact = layout.expansion === 0
  const line = <>
    <View style={[styles.identity, { width: layout.nameColumnWidth }]}>{identity}</View>
    {text ? <ReferenceDescription expansion={layout.expansion} width={layout.descriptionWidth}>{text(type.text.body)}</ReferenceDescription> : null}
  </>
  return <View>
    {picked ? <View pointerEvents="none" style={styles.here} /> : null}
    <Pressable accessibilityRole="button" onPress={onPress}
      aria-expanded={compact && text ? picked : undefined} aria-current={picked ? 'true' : undefined}
      style={state => [styles.rowLine, focusStyle(palette, layout.focusVisible && isFocused(state), 'paper')]}>{line}</Pressable>
    {compact && picked && text ? <View style={[styles.fold, { width: layout.foldWidth }]}>{text(type.text.small)}</View> : null}
  </View>
}

const Name = ({ label, color, players, deadLabel, phone }: {
  readonly label: string; readonly color: string; readonly players: readonly Player[]; readonly deadLabel: string; readonly phone: boolean
}) => <View style={styles.names}>
  <Text style={[type.text.strong, phone ? phoneRoleName : undefined, { color }]}>{label}</Text>
  {players.length ? <Text style={[type.text.small, styles.playerNames, styles.muted]}>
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
}

const CharacterRow = memo(function CharacterRow({ layout, id, team, name, ability, rules, rulesLabel, players, deadLabel, picked, onPick }: CharacterRowProps) {
  return <Row layout={layout} picked={picked} onPress={() => onPick(id)}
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
}

const NightRow = memo(function NightRow({ layout, id: entry, label, character: id, marker, instruction, players, deadLabel, picked, onPick }: NightRowProps) {
  const parts = useMemo(() => nightInstruction(instruction).filter(part => part.kind !== 'reminder'), [instruction])
  const art = marker !== undefined ? nightMarkerArt[marker] : undefined
  const { artSize } = layout
  return <Row layout={layout} picked={picked} onPress={() => onPick(entry)}
    identity={<>
      <View style={[styles.art, { width: artSize }]}>
        {id ? <CharacterIcon id={id} size={artSize} lazy /> : art !== undefined ?
          <Art source={art} style={{ width: artSize, height: artSize }} /> : null}
      </View>
      <Name label={label} color={id ? palette.teamOnPaper[character(id).team] : palette.ink} players={players} deadLabel={deadLabel} phone={layout.phone} />
    </>}
    text={parts.length ? style => <Text style={[style, styles.ink]}>
      {parts.map((part, index) => <Text key={index} style={part.kind === 'emphasis' ? styles.emphasis : undefined}>{part.text}</Text>)}
    </Text> : undefined} />
}, sameRow)

type Filter = 'inPlay' | 'all'

export const ReferenceRail = ({ tab, onTabChange, width, height, maximumWidth, dragging, dragHandlers, onResizeKey, bottomClearance, town }: ReferenceRailProps) => {
  const store = useStore()
  const { t, settings } = store
  // A shared town's screen cannot know what is in play, so its sheets list the whole script.
  const board = town ? undefined : store.board
  const viewport = useWindowDimensions().width
  const phone = viewport <= 480
  const compactWidth = referenceCompactWidth(viewport)
  // A tab is as tall as its own label needs, so a long word in one language neither runs out of
  // its tab nor stretches the other two.
  const [labelLengths, setLabelLengths] = useState<readonly number[]>([])
  const tabHeights = tabs.map((_, index) => Math.max(tabMinimum, (labelLengths[index] ?? 0) + 2 * tabPadding))
  // The status plaque floats over the rail's foot, so the tabs fit and centre in the rest.
  const compactTabs = height - bottomClearance < tabHeights.reduce((sum, tabHeight) => sum + tabHeight, (tabs.length - 1) * space.xs)
  // A night lists who wakes, so it opens on what is in play; the characters are looked up by
  // name, a bluff as often as a seat, so they open on the whole script.
  const [filters, setFilters] = useState<{ readonly characters: Filter; readonly night: Filter }>({ characters: 'all', night: 'inPlay' })
  // The row being read on each sheet: a character or a jinx looked up, or the Storyteller's place
  // in a night. A display choice like the filter: nothing is ticked or recorded. Each sheet keeps
  // its own, and a second tap on the row takes it away.
  const [picked, setPicked] = useState<{ readonly [sheet in ReferenceTab]?: string | undefined }>({})
  const [pickedIn, setPickedIn] = useState('')
  const [gripFocused, setGripFocused] = useState(false)
  const focusVisible = useFocusVisible()
  const tabElements = useRef<HTMLDivElement>(null)
  const tabId = useId()
  const [lastTab, setLastTab] = useState<ReferenceTab>('characters')
  if (tab && tab !== lastTab) setLastTab(tab)
  const shownTab = tab ?? lastTab
  const open = tab !== null || width > 0
  const close = useCallback(() => {
    if (tab) tabElements.current?.querySelector<HTMLElement>(`[id="${tabId}-${tab}"]`)?.focus()
    onTabChange(null)
  }, [tab, tabId, onTabChange])
  useEffect(() => {
    if (!tab) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // A window, a menu or the toolbar's popover gets the first dismissal. Capture, so the
      // reference closes before the voting controls hear the key.
      if (layerAbove()) return
      event.preventDefault()
      close()
    }
    document.addEventListener('keydown', dismiss, true)
    return () => document.removeEventListener('keydown', dismiss, true)
  }, [tab, close])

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

  const script = town ? town.script : board?.script
  const locale = settings.locale
  const text = useMemo(() => (open ? gameText(locale) : undefined), [open, locale])
  const list = useMemo(() => (open && script ? listed(script, locale) : []), [open, script, locale])
  const rules = useMemo(() => (open && script ? scriptRules(script) : []), [open, script])
  const recorded = useMemo(() => (open && board ? recordedCharacters(board) : new Set<CharacterId>()), [open, board])
  const filter = (sheet: 'characters' | 'night'): Filter => (town ? 'all' : filters[sheet])
  const characterFilter = filter('characters')
  const nightFilter = filter('night')
  const shownList = useMemo(() => characterFilter === 'all' ? list : list.filter(row => recorded.has(row.id)), [characterFilter, list, recorded])
  const jinxes = useMemo(() => (open && shownTab === 'characters' ? jinxesAmong(shownList, locale) : []), [open, shownTab, shownList, locale])
  const teams = useMemo(() => teamLabels(t), [t])
  const orders = useMemo(() => (open && shownTab !== 'characters' && script
    ? nightOrders(script, list, locale, marker => t(markerKeys[marker]))
    : { first: [], other: [] }), [open, shownTab, script, list, locale, t])
  const night = shownTab === 'other' ? 'other' : 'first'
  const entries = useMemo(() => (open && shownTab !== 'characters' && text
    ? nightEntries(board, night, orders, text, nightFilter)
    : []), [open, shownTab, board, night, orders, text, nightFilter])
  const seats = board?.seats
  const townSeats = town?.seats
  // Each row names the seats holding its character: on a shared town, the ones that screen shows.
  const playersByChar = useMemo(() => {
    const map = new Map<CharacterId, Player[]>()
    const add = (id: CharacterId, player: Player) => {
      const listForChar = map.get(id)
      if (listForChar) listForChar.push(player)
      else map.set(id, [player])
    }
    if (!open) return map
    for (const seat of seats ?? []) for (const id of seatCharacters(seat)) add(id, { id: seat.id, name: seat.name, alive: seat.alive })
    for (const seat of townSeats ?? []) {
      if (seat.character && !seat.faceDown) add(asCharacterId(seat.character), { id: seat.id, name: seat.name, alive: !seat.dead })
    }
    return map
  }, [open, seats, townSeats])
  const pick = useCallback((id: string) =>
    setPicked(previous => ({ ...previous, [shownTab]: previous[shownTab] === id ? undefined : id })), [shownTab])
  // A place in one night says nothing about the next, so a new phase clears the nights' rows.
  const moment = town ? town.moment : board ? `${board.clock.night}:${board.clock.phase}` : ''
  if (moment !== pickedIn) {
    setPickedIn(moment)
    setPicked(previous => ({ characters: previous.characters }))
  }
  if (!script) return null

  // Pull out a fixed sheet: only its visible portion changes, never its typesetting.
  const artSize = phone ? 36 : 42
  const nameColumnWidth = phone ? 144 : identityWidth
  const row: RowLayout = { phone, nameColumnWidth, artSize, focusVisible,
    expansion: Math.max(0, Math.min(1, (width - compactWidth) / Math.max(1, maximumWidth - compactWidth))),
    descriptionWidth: Math.max(0, maximumWidth - 2 * space.md - nameColumnWidth - space.sm - 2),
    foldWidth: Math.max(0, Math.min(compactWidth, maximumWidth) - space.md - space.sm - 1),
  }
  const pickedRow = picked[shownTab]
  const sheet = shownTab === 'characters' ? 'characters' : 'night'
  const headingWidth = Math.max(0, Math.min(maximumWidth, Math.max(compactWidth, width)) - 2 * space.md - 2)
  const playersOf = (id: CharacterId): readonly Player[] => playersByChar.get(id) ?? noPlayers

  return <View style={styles.root}>
    <div ref={tabElements} data-tour="tabs" {...dragHandlers} style={{ display: 'flex', touchAction: 'none', userSelect: 'none', cursor: dragging ? 'grabbing' : 'ew-resize' }}>
    <View style={[styles.tabs, compactTabs ? styles.compactTabs : { paddingBottom: bottomClearance }]}>
      <TabLabelRuler labels={tabs.map(value => t(tabKeys[value]))} onMeasure={setLabelLengths} />
      {tabs.map((value, index) => {
        // The sheet is still out while it slides shut, so its tab stays joined until the paper is gone.
        const joined = width > 0 && shownTab === value
        return <Pressable key={value}
          nativeID={`${tabId}-${value}`}
          hitSlop={{ left: 2, right: 2 }}
          accessibilityRole="button" accessibilityLabel={t(tabKeys[value])} aria-expanded={tab === value}
          onPress={() => onTabChange(tab === value ? null : value)}
          style={state => [styles.tab, compactTabs ? styles.compactTab : { height: tabHeights[index] },
            focusStyle(palette, focusVisible && isFocused(state))]}>
          {state => <View style={[styles.tabFace, joined ? styles.joinedFace : { left: Math.min(tabTuck, width) }]}>
            <View style={styles.tabPaper}>
              <PaperTexture />
              {joined ? null : <View style={[StyleSheet.absoluteFill,
                { backgroundColor: isHovered(state) || state.pressed ? indexTab.hover : indexTab.wash }]} />}
            </View>
            {compactTabs ? <span title={t(tabKeys[value])} aria-hidden="true"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', width: 32, height: 32 }}>
              <Icon name={value === 'characters' ? 'script' : 'order'} size={22} color={palette.wine} />
              {value !== 'characters' ? <span style={{ position: 'absolute', right: 0, bottom: 0, fontFamily: font.body.bold,
                fontSize: 11, lineHeight: '12px', color: palette.ink }}>{value === 'first' ? '1' : '2+'}</span> : null}
            </span> : <span style={{ ...tabLabel, transform: 'rotate(180deg)', color: palette.wine }}>
              {t(tabKeys[value])}
            </span>}
          </View>}
        </Pressable>
      })}
    </View>
    </div>
    {/* A pointer drags the drawer by its tabs or its paper, which look like things to pull, so
        the separator is for the keyboard alone: it takes no pointer and draws its bar only
        while focused. */}
    <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={t('board.referenceResize')}
      onFocus={() => setGripFocused(true)} onBlur={() => setGripFocused(false)}
      aria-valuemin={0} aria-valuemax={Math.round(maximumWidth)} aria-valuenow={Math.round(width)}
      onKeyDown={onResizeKey}
      style={{ position: 'absolute', left: referenceTabWidth - 6, top: '50%', transform: 'translateY(-50%)', width: 12, height: 68, zIndex: 3,
        display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, pointerEvents: 'none' }}>
      {gripFocused ? <div style={{ width: 4, height: 52, borderRadius: 4, background: palette.accent, boxShadow: '0 0 0 3px #2c211b80' }} /> : null}
    </div>
    <div role="region" aria-label={shownTab === 'characters' ? scriptName(script, locale) : t(tabKeys[shownTab])}
      inert={!tab} aria-hidden={!tab} {...dragHandlers}
      // The paper is wider than its opening, and focus on a row would scroll the rest into view.
      onScroll={event => { event.currentTarget.scrollLeft = 0 }}
      style={{ width, display: 'flex', overflow: 'hidden', minHeight: 0, touchAction: 'pan-y', userSelect: 'none' }}>
    {open ? <ResizeRegistryContext.Provider value={observeResize}>
    <View style={[styles.paper, { width: maximumWidth }]}>
      <PaperTexture />
      {/* The filter reads as the sheet's heading on all three sheets, so its state is visible in
          words and stays in place while the rows scroll. The open tab names the sheet. A shared
          town has the whole script alone, so it has no filter. */}
      {town ? null : <View style={styles.header}>
        <View style={[styles.filter, { width: headingWidth }]}>
          <Segment accessibilityLabel={t('board.referenceFilter')}
            value={filters[sheet]} onChange={value => setFilters(previous => ({ ...previous, [sheet]: value }))}
            options={[{ value: 'inPlay', label: t('board.referenceInPlay') }, { value: 'all', label: t('board.referenceAll') }]} />
        </View>
      </View>}
      <ScrollView key={shownTab} style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]} showsVerticalScrollIndicator={false}>
        {shownTab === 'characters' ? <>
          {sheetTeams.map(team => {
            const rows = shownList.filter(row => row.team === team)
            if (!rows.length) return null
            return <View key={team} style={styles.team}>
              {/* The word alone: its colour and the gap above it already set the team apart. */}
              <Text accessibilityRole="header" style={[type.text.label, styles.teamHeading, { color: palette.teamOnPaper[team], width: headingWidth }]}>{teams[team]}</Text>
              {rows.map(entry => <CharacterRow key={entry.id} layout={row} id={entry.id} team={entry.team} name={entry.name} ability={entry.ability}
                players={playersOf(entry.id)} deadLabel={t('board.dead')} picked={pickedRow === entry.id} onPick={pick}
                {...(entry.id === 'bootlegger' ? { rules, rulesLabel: t('scripts.rules') } : {})} />)}
            </View>
          })}
          {jinxes.length && text ? <View style={styles.team}>
            <Text accessibilityRole="header" style={[type.display.title, styles.ink, styles.jinxes]}>{t('scripts.jinxes')}</Text>
            {jinxes.map(jinx => {
              const key = `${jinx.a}:${jinx.b}`
              return <Row key={key} layout={row} picked={pickedRow === key} onPress={() => pick(key)}
                identity={<View style={styles.jinxArt} accessibilityLabel={`${text.role(asCharacterId(jinx.a)).name}, ${text.role(asCharacterId(jinx.b)).name}`}>
                  <CharacterIcon id={jinx.a} size={32} lazy /><CharacterIcon id={jinx.b} size={32} lazy />
                </View>}
                text={() => <Text style={[type.text.small, styles.ink]}>{jinx.reason}</Text>} />
            })}
          </View> : null}
        </> : entries.map(entry => <NightRow key={entry.id} layout={row} id={entry.id} label={entry.label} character={entry.character} marker={entry.marker}
          instruction={entry.instruction} players={entry.character ? playersOf(entry.character) : noPlayers} deadLabel={t('board.dead')}
          picked={pickedRow === entry.id} onPick={pick} />)}
      </ScrollView>
    </View>
    </ResizeRegistryContext.Provider> : null}
    </div>
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, flexDirection: 'row' },
  // Above the sheet, so the open tab can cover the sheet's border where the two join.
  tabs: { width: referenceTabWidth, alignSelf: 'stretch', justifyContent: 'center', gap: space.xs, zIndex: 1 },
  // The icon tabs start below the sheet's rounded corner, so the top one joins a straight edge.
  compactTabs: { justifyContent: 'flex-start', paddingTop: paperRadius },
  tab: { width: referenceTabWidth },
  compactTab: { width: touch, height: touch, marginLeft: referenceTabWidth - touch },
  // The tab keeps its whole touch area. The face is the paper it draws, which tucks under the
  // sheet's edge while another tab is open.
  tabFace: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center',
    backgroundColor: palette.parchment, borderColor: palette.ink, borderWidth: 1, borderRightWidth: 0,
    borderTopLeftRadius: paperRadius, borderBottomLeftRadius: paperRadius, boxShadow: indexTab.shadow },
  // One point over the sheet's own border, so no line runs between the open tab and its paper.
  joinedFace: { right: -1 },
  tabPaper: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderTopLeftRadius: paperRadius - 1, borderBottomLeftRadius: paperRadius - 1, overflow: 'hidden' },
  paper: { minHeight: 0, flexShrink: 0, backgroundColor: palette.parchment, borderColor: palette.ink, borderWidth: 1,
    borderTopLeftRadius: paperRadius, borderBottomLeftRadius: paperRadius, overflow: 'hidden', boxShadow: '-4px 2px 16px #0006' },
  header: { paddingLeft: space.md, paddingVertical: space.sm, borderBottomColor: palette.parchmentShade, borderBottomWidth: 1 },
  filter: { flexDirection: 'row' },
  scroll: { flex: 1, minHeight: 0 },
  content: { paddingLeft: space.md, paddingRight: space.md, width: '100%', maxWidth: 760, alignSelf: 'center' },
  team: { gap: space.xxs, marginBottom: space.sm },
  teamHeading: { paddingTop: space.md, paddingBottom: space.xxs },
  rowLine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.sm },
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
  jinxes: { paddingTop: space.sm },
  jinxArt: { flexShrink: 0, flexDirection: 'row', gap: space.xs },
  crossed: { textDecorationLine: 'line-through', color: palette.inkMuted },
  emphasis: { fontFamily: font.body.bold },
})

interface ReferenceDrawerProps {
  readonly shown: boolean
  readonly tab: ReferenceTab | null
  readonly viewport: number // the board's width inside the safe insets
  readonly upright: boolean // a window no wider than it is tall, which docks the drawer sooner
  readonly board: RefObject<ViewInstance | null> // the table: seats, ring and bluffs, under the drawer
  readonly seatTapsAct: boolean // a seat tap only opens its menu: no vote, pick or arrangement is running
  readonly seatsRight: number // the right edge of the rightmost token, in board coordinates
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly height: number
  readonly bottomClearance: number
  readonly onTabChange: (tab: ReferenceTab | null) => void
  readonly onOpen: () => void
  readonly onClose: () => void
  readonly onReserve: (width: number) => void // the width the board gives up to the drawer
  readonly town?: ReferenceTown | undefined
}

// The reference and its drawer. The width changes on every frame of a slide or a drag, so it
// stays here, and the board hears only the width it gives up: below the docking minimum's width
// that never changes, so the ring and the corners are left alone while the paper moves.
export const ReferenceDrawer = memo(function ReferenceDrawer({ shown, tab, viewport, upright, seatsRight, board, seatTapsAct, top, right, bottom, height,
  bottomClearance, onTabChange, onOpen, onClose, onReserve, town }: ReferenceDrawerProps) {
  const drawer = useReferenceDrawer(tab !== null, viewport, upright, onOpen, onClose, onReserve)
  const { referenceWidth } = boardLayoutFor(viewport, drawer.width, upright)
  const overlapsSeats = seatsRight > viewport - referenceWidth
  // While the paper covers seats, a tap on the board closes it. A plain tap on a seat, the reason
  // to reach past the paper, also opens that seat's menu, so it is not spent on the drawer. Any
  // other tap only closes it: a reminder, a gap, a panel's button or a seat while a vote, a pick,
  // the arrangement or another seat's menu is open would record an edit, and a tap meant to put
  // the paper away must not. The click is heard on the way down, since a pressable stops its
  // bubbling, and the drawer closes after its dispatch, so the seat cannot move under the finger
  // first. A pan, a pinch or a dragged reminder ends far from where it began and leaves it open.
  const closing = shown && tab !== null && !drawer.dragging && overlapsSeats
  useEffect(() => {
    if (!closing) return
    let pending: ReturnType<typeof setTimeout> | undefined
    let down = { x: 0, y: 0 }
    const press = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY } }
    const close = (event: MouseEvent) => {
      const table = domElement(board.current)
      const target = event.target as Element
      if (!table?.contains(target)) return
      // A keyboard or assistive click has no pointer, so it is never a drag.
      if (event.detail > 0 && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 10) return
      // An open seat menu is a window of its own, so its rows act as ever.
      const acts = !!target.closest('[data-layer]') || (seatTapsAct && !!target.closest('[data-seat-context-target]')
        && !target.closest('[data-chip]') && !table.querySelector('[role="group"][data-layer]'))
      if (!acts) { event.stopPropagation(); event.preventDefault() }
      pending = setTimeout(onClose, 0)
    }
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('click', close, true)
    return () => {
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('click', close, true)
      clearTimeout(pending)
    }
  }, [closing, seatTapsAct, board, onClose])
  if (!shown) return null
  return <>
    <View style={[drawerStyles.rail, { top, right, zIndex: 5, bottom }]}>
      <ReferenceRail tab={tab} width={referenceWidth} bottomClearance={bottomClearance} town={town}
        height={height} maximumWidth={drawer.maximum}
        dragging={drawer.dragging} dragHandlers={drawer.handlers} onResizeKey={drawer.keyboard}
        onTabChange={onTabChange} />
    </View>
  </>
})

const drawerStyles = StyleSheet.create({
  rail: { position: 'absolute' },
})
