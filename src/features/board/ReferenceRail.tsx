import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, HTMLAttributes, RefObject, SetStateAction } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import type { ViewInstance } from 'react-native'

import type { CharacterId, Script } from '../../content'
import { asCharacterId, gameText, scriptName, scriptRules } from '../../content'
import { useStore } from '../../store'
import { useBoardInteraction } from '../../ui/BoardInteraction'
import { jinxesAmong, listed, nightOrders, sheetTeams, teamLabels } from '../../store/scriptSheet'
import { focusRingProps, isHovered } from '../../ui/Button'
import { CharacterIcon } from '../../ui/CharacterIcon'
import type { SeatView } from './board'
import { referenceTabWidth } from './boardLayout'
import { domElement, layerAbove } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { PaperTexture } from '../../ui/PaperTexture'
import { Segment } from './Segment'
import { font, indexTab, palette, space, touch, type } from '../../ui/theme'
import { nightEntries, recordedCharacters, seatCharacters } from './nightReference'
import { useReferenceDrawer } from './useReferenceDrawer'
import { CharacterCard, CharacterCardLink } from './ReferenceDetails'
import { CharacterRow, NightRow, ReferenceRows, Row } from './ReferenceRows'
import { useEdits } from './useEdits'
import type { Player, RowLayout, SeatLocator } from './ReferenceRows'

export type ReferenceTab = 'characters' | 'first' | 'other'

export interface ReferenceRailProps {
  readonly locator?: SeatLocator | undefined
  readonly tab: ReferenceTab | null
  readonly onTabChange: (tab: ReferenceTab | null) => void
  readonly hasWidth: boolean
  readonly compact: boolean
  readonly widthRef: RefObject<number>
  readonly frameRef: RefObject<((width: number) => void) | undefined>
  readonly height: number
  readonly compactWidth: number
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
const noPlayers: readonly Player[] = []

type Filter = 'inPlay' | 'all'

export const ReferenceRail = memo(function ReferenceRail({ tab, onTabChange, hasWidth, compact, widthRef, frameRef, height, compactWidth, maximumWidth, dragging, dragHandlers, onResizeKey, bottomClearance, town, locator }: ReferenceRailProps) {
  const store = useStore()
  const { t, settings } = store
  // A shared town's screen cannot know what is in play, so its sheets list the whole script.
  const board = town ? undefined : store.board
  const viewport = useWindowDimensions().width
  const phone = viewport <= 480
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
  const regionRef = useRef<HTMLDivElement>(null)
  const separatorRef = useRef<HTMLDivElement>(null)
  const tabElements = useRef<HTMLDivElement>(null)
  const tabId = useId()
  const [lastTab, setLastTab] = useState<ReferenceTab>('characters')
  if (tab && tab !== lastTab) setLastTab(tab)
  const shownTab = tab ?? lastTab
  const open = tab !== null || hasWidth
  const close = useCallback(() => {
    if (tab) tabElements.current?.querySelector<HTMLElement>(`[id="${tabId}-${tab}"]`)?.focus()
    onTabChange(null)
  }, [tab, tabId, onTabChange])
  useLayoutEffect(() => {
    let lastTuck = NaN
    let lastHeading = NaN
    let lastExpansion = NaN
    let lastAria = NaN
    const apply = (value: number) => {
      const region = regionRef.current
      if (!region) return
      region.style.width = `${value}px`
      const tuck = Math.min(tabTuck, value)
      if (tuck !== lastTuck) {
        lastTuck = tuck
        tabElements.current?.style.setProperty('--ref-tuck', `${tuck}px`)
      }
      const expansion = maximumWidth <= compactWidth ? 0 : Math.max(0, Math.min(1, (value - compactWidth) / (maximumWidth - compactWidth)))
      if (expansion !== lastExpansion) {
        lastExpansion = expansion
        region.style.setProperty('--ref-expansion', String(expansion))
      }
      const heading = Math.max(0, Math.min(maximumWidth, Math.max(compactWidth, value)) - 2 * space.md - 2)
      if (heading !== lastHeading) {
        lastHeading = heading
        region.style.setProperty('--ref-heading', `${heading}px`)
      }
      const aria = Math.round(value)
      if (aria !== lastAria) {
        lastAria = aria
        separatorRef.current?.setAttribute('aria-valuenow', String(aria))
      }
    }
    frameRef.current = apply
    apply(widthRef.current)
    return () => { if (frameRef.current === apply) frameRef.current = undefined }
  }, [compactWidth, maximumWidth, frameRef, widthRef])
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
  // On the Storyteller's own board, a reminder put out from the row being read goes on the seat
  // tapped next. The paper steps aside for the tap and comes back to the same sheet.
  const interaction = useBoardInteraction()
  const edits = useEdits()
  const { append, lookingBack } = edits
  // The card says again what its row says, so the paper steps aside while the card is up and
  // comes back to the same sheet when it closes.
  const [card, setCard] = useState<CharacterId | null>(null)
  const cardBack = useRef<ReferenceTab | null>(null)
  const openCard = useCallback((id: CharacterId) => {
    cardBack.current = tab
    setCard(id)
    onTabChange(null)
  }, [tab, onTabChange])
  const closeCard = useCallback(() => {
    setCard(null)
    if (cardBack.current) onTabChange(cardBack.current)
  }, [onTabChange])
  const placeFromSheet = useCallback((id: CharacterId, reminder: string, label: string) => {
    if (!board || lookingBack) return
    const back = cardBack.current ?? tab
    setCard(null)
    onTabChange(null)
    interaction.requestSeats({
      allowed: board.seats.map(seat => seat.id),
      label: (_, name) => t('board.placeReminderOn', { reminder: label, name }),
      onDone: chosen => {
        const seat = board.seats.find(s => s.id === chosen)
        if (seat) append({ kind: 'placeToken', token: [id, reminder], seat: seat.id })
        if (back) onTabChange(back)
      },
    })
  }, [board, lookingBack, tab, onTabChange, interaction, append, t])
  const tabLabels = useMemo(() => tabs.map(value => t(tabKeys[value])), [t])
  // Pull out a fixed sheet: only its visible portion changes, never its typesetting.
  const artSize = phone ? 36 : 42
  const nameColumnWidth = phone ? 144 : identityWidth
  const row = useMemo<RowLayout>(() => ({
    phone, nameColumnWidth, artSize, compact,
    descriptionWidth: Math.max(0, maximumWidth - 2 * space.md - nameColumnWidth - space.sm - 2),
    foldWidth: Math.max(0, Math.min(compactWidth, maximumWidth) - space.md - space.sm - 1),
  }), [phone, nameColumnWidth, artSize, compact, maximumWidth, compactWidth])
  if (!script) return null

  const pickedRow = picked[shownTab]
  const sheet = shownTab === 'characters' ? 'characters' : 'night'
  const playersOf = (id: CharacterId): readonly Player[] => playersByChar.get(id) ?? noPlayers
  const detailsOf = (id: CharacterId | undefined, rowPicked: boolean) => rowPicked && id && board && text && !town
    ? <CharacterCardLink id={id} t={t} width={row.foldWidth} onOpen={openCard} />
    : undefined

  return <div style={railRoot}>
    <div ref={tabElements} data-tour="tabs" {...dragHandlers} style={{ display: 'flex', touchAction: 'none', userSelect: 'none', cursor: dragging ? 'grabbing' : 'ew-resize' }}>
    <View style={[styles.tabs, compactTabs ? styles.compactTabs : { paddingBottom: bottomClearance }]}>
      <TabLabelRuler labels={tabLabels} onMeasure={setLabelLengths} />
      {tabs.map((value, index) => {
        // The sheet is still out while it slides shut, so its tab stays joined until the paper is gone.
        const joined = hasWidth && shownTab === value
        return <Pressable {...focusRingProps()} key={value}
          nativeID={`${tabId}-${value}`}
          hitSlop={{ left: 2, right: 2 }}
          accessibilityRole="button" accessibilityLabel={t(tabKeys[value])} aria-expanded={tab === value}
          onPress={() => onTabChange(tab === value ? null : value)}
          style={[styles.tab, compactTabs ? styles.compactTab : { height: tabHeights[index] }]}>
          {state => <div style={{ ...tabFaceStyle, right: joined ? -1 : 0, left: joined ? 0 : 'var(--ref-tuck, 0px)' }}>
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
          </div>}
        </Pressable>
      })}
    </View>
    </div>
    {/* A pointer drags the drawer by its tabs or its paper, which look like things to pull, so
        the separator is for the keyboard alone: it takes no pointer and draws its bar only
        while focused. */}
    <div ref={separatorRef} role="separator" tabIndex={0} aria-orientation="vertical" aria-label={t('board.referenceResize')}
      onFocus={() => setGripFocused(true)} onBlur={() => setGripFocused(false)}
      aria-valuemin={0} aria-valuemax={Math.round(maximumWidth)} aria-valuenow={0}
      onKeyDown={onResizeKey}
      style={{ position: 'absolute', left: referenceTabWidth - 6, top: '50%', transform: 'translateY(-50%)', width: 12, height: 68, zIndex: 3,
        display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, pointerEvents: 'none' }}>
      {gripFocused ? <div style={{ width: 4, height: 52, borderRadius: 4, background: palette.accent, boxShadow: '0 0 0 3px #2c211b80' }} /> : null}
    </div>
    <div ref={regionRef} role="region" aria-label={shownTab === 'characters' ? scriptName(script, locale) : t(tabKeys[shownTab])}
      inert={!tab} aria-hidden={!tab} {...dragHandlers}
      // The paper is wider than its opening, and focus on a row would scroll the rest into view.
      onScroll={event => { event.currentTarget.scrollLeft = 0 }}
      style={{ display: 'flex', overflow: 'hidden', minHeight: 0, touchAction: 'pan-y', userSelect: 'none' }}>
    {open ? <ReferenceRows>
    <View style={[styles.paper, { width: maximumWidth }]}>
      <PaperTexture />
      {/* The filter reads as the sheet's heading on all three sheets, so its state is visible in
          words and stays in place while the rows scroll. The open tab names the sheet. A shared
          town has the whole script alone, so it has no filter. */}
      {town ? null : <View style={styles.header}>
        <div style={filterHeading}>
          <Segment accessibilityLabel={t('board.referenceFilter')}
            value={filters[sheet]} onChange={value => setFilters(previous => ({ ...previous, [sheet]: value }))}
            options={[{ value: 'inPlay', label: t('board.referenceInPlay') }, { value: 'all', label: t('board.referenceAll') }]} />
        </div>
      </View>}
      <ScrollView key={shownTab} style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]} showsVerticalScrollIndicator={false}>
        {shownTab === 'characters' ? <>
          {sheetTeams.map(team => {
            const rows = shownList.filter(row => row.team === team)
            if (!rows.length) return null
            return <View key={team} style={styles.team}>
              {/* The word alone: its colour and the gap above it already set the team apart. */}
              <div style={headingFrame}>
                <Text accessibilityRole="header" style={[type.text.label, styles.teamHeading, { color: palette.teamOnPaper[team] }]}>{teams[team]}</Text>
              </div>
              {rows.map(entry => <CharacterRow key={entry.id} layout={row} id={entry.id} team={entry.team} name={entry.name} ability={entry.ability}
                players={playersOf(entry.id)} deadLabel={t('board.dead')} picked={pickedRow === entry.id} onPick={pick}
                details={detailsOf(entry.id, pickedRow === entry.id)}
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
        </> : entries.map(entry => <NightRow key={entry.id} layout={row} locator={locator} t={t} id={entry.id} label={entry.label} character={entry.character} marker={entry.marker}
          instruction={entry.instruction} players={entry.character ? playersOf(entry.character) : noPlayers} deadLabel={t('board.dead')}
          picked={pickedRow === entry.id} onPick={pick} details={detailsOf(entry.character, pickedRow === entry.id)} />)}
      </ScrollView>
    </View>
    </ReferenceRows> : null}
    </div>
    {board && !town ? <CharacterCard id={card} board={board} locale={locale} t={t} disabled={lookingBack} onClose={closeCard} onPlace={placeFromSheet} /> : null}
  </div>
})

const railRoot = { display: 'flex', flex: 1, minHeight: 0, flexDirection: 'row' } as const
const headingFrame = { width: 'var(--ref-heading, 100%)' } as const
const filterHeading = { display: 'flex', flexDirection: 'row', width: 'var(--ref-heading, 100%)' } as const
// The tab keeps its whole touch area. The face is the paper it draws, which tucks under the
// sheet's edge while another tab is open.
const tabFaceStyle = {
  position: 'absolute', top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
  boxSizing: 'border-box', backgroundColor: palette.parchment, borderColor: palette.ink, borderStyle: 'solid',
  borderWidth: 1, borderRightWidth: 0,
  borderTopLeftRadius: paperRadius, borderBottomLeftRadius: paperRadius, boxShadow: indexTab.shadow,
} as const

const styles = StyleSheet.create({
  // Above the sheet, so the open tab can cover the sheet's border where the two join.
  tabs: { width: referenceTabWidth, alignSelf: 'stretch', justifyContent: 'center', gap: space.xs, zIndex: 1 },
  // The icon tabs start below the sheet's rounded corner, so the top one joins a straight edge.
  compactTabs: { justifyContent: 'flex-start', paddingTop: paperRadius },
  tab: { width: referenceTabWidth },
  compactTab: { width: touch, height: touch, marginLeft: referenceTabWidth - touch },
  tabPaper: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderTopLeftRadius: paperRadius - 1, borderBottomLeftRadius: paperRadius - 1, overflow: 'hidden' },
  paper: { minHeight: 0, flexShrink: 0, backgroundColor: palette.parchment, borderColor: palette.ink, borderWidth: 1,
    borderTopLeftRadius: paperRadius, borderBottomLeftRadius: paperRadius, overflow: 'hidden', boxShadow: '-4px 2px 16px #0006' },
  header: { paddingLeft: space.md, paddingVertical: space.sm, borderBottomColor: palette.parchmentShade, borderBottomWidth: 1 },
  scroll: { flex: 1, minHeight: 0 },
  content: { paddingLeft: space.md, paddingRight: space.md, width: '100%', maxWidth: 760, alignSelf: 'center' },
  team: { gap: space.xxs, marginBottom: space.sm },
  teamHeading: { paddingTop: space.md, paddingBottom: space.xxs },
  ink: { color: palette.ink },
  jinxes: { paddingTop: space.sm },
  jinxArt: { flexShrink: 0, flexDirection: 'row', gap: space.xs },
})

interface ReferenceDrawerProps {
  readonly locator?: SeatLocator | undefined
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
  bottomClearance, onTabChange, onOpen, onClose, onReserve, town, locator }: ReferenceDrawerProps) {
  const frameRef = useRef<((width: number) => void) | undefined>(undefined)
  const drawer = useReferenceDrawer(tab !== null, viewport, upright, onOpen, onClose, onReserve, frameRef)
  const overlap = useRef({ seatsRight, viewport })
  useLayoutEffect(() => { overlap.current = { seatsRight, viewport } }, [seatsRight, viewport])
  // While the paper covers seats, a tap on the board closes it. A plain tap on a seat, the reason
  // to reach past the paper, also opens that seat's menu, so it is not spent on the drawer. Any
  // other tap only closes it: a reminder, a gap, a panel's button or a seat while a vote, a pick,
  // the arrangement or another seat's menu is open would record an edit, and a tap meant to put
  // the paper away must not. The click is heard on the way down, since a pressable stops its
  // bubbling, and the drawer closes after its dispatch, so the seat cannot move under the finger
  // first. A pan, a pinch or a dragged reminder ends far from where it began and leaves it open.
  const closing = shown && tab !== null && !drawer.dragging
  useEffect(() => {
    if (!closing) return
    let pending: ReturnType<typeof setTimeout> | undefined
    let down = { x: 0, y: 0 }
    const press = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY } }
    const close = (event: MouseEvent) => {
      if (overlap.current.seatsRight <= overlap.current.viewport - drawer.widthRef.current) return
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
  }, [closing, seatTapsAct, board, onClose, drawer.widthRef])
  if (!shown) return null
  return <>
    <View style={[drawerStyles.rail, { top, right, zIndex: 5, bottom }]}>
      <ReferenceRail tab={tab} hasWidth={drawer.hasWidth} compact={drawer.compact} widthRef={drawer.widthRef} frameRef={frameRef}
        bottomClearance={bottomClearance} town={town} locator={locator}
        height={height} compactWidth={drawer.compactWidth} maximumWidth={drawer.maximum}
        dragging={drawer.dragging} dragHandlers={drawer.handlers} onResizeKey={drawer.keyboard}
        onTabChange={onTabChange} />
    </View>
  </>
})

const drawerStyles = StyleSheet.create({
  rail: { position: 'absolute' },
})
