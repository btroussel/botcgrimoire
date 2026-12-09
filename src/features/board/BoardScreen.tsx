// References reserve board width only when there is room for both. On smaller screens
// the paper overlays the board, without shrinking the seating circle to an unusable strip.
import type { ComponentType, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { emptySeat, scriptName } from '../../content'
import type { EventId, SeatId } from '../../engine'
import type { Chapter } from '../../store/chronicle'
import { BoardInteractionProvider, useBoardInteraction } from '../../ui/BoardInteraction'
import { referenceTabWidth } from './boardLayout'
import { Button } from '../../ui/Button'
import { EdgeButton } from '../../ui/EdgeButton'
import { BoardCard } from './BoardCard'
import { Confirm } from '../../ui/Confirm'
import { Empty } from '../../ui/Empty'
import { layerAbove } from '../../ui/focus'
import type { BoardPanels } from '../../ui/Panel'
import { PanelVisibilityContext } from '../../ui/Panel'
import { PageEnter, Screen } from '../../ui/Screen'
import { usePhone } from '../../ui/breakpoint'
import { hairline, palette, radius, seatMetrics, shadows, space, tokenSize, type } from '../../ui/theme'
import type { Size } from '../../ui/theme'
import { Token } from '../../ui/Token'
import { Velvet } from '../../ui/Velvet'
import { useLayoutViewport } from '../../ui/Viewport'
import { useWakeLock } from '../../ui/wakeLock'
import { looseChoices } from './board'
import { BluffPicker, BoardBluffs } from './BoardBluffs'
import { evilLearnsTeam } from './nightReference'
import { BoardToolbar } from './BoardToolbar'
import { LooseCharacters } from './LooseCharacters'
import { PhasePlaque } from './PhasePlaque'
import { NoteEditor } from './NoteEditor'
import type { NoteTarget } from './NoteEditor'
import { ReminderPicker } from './ReminderPicker'
import { ReplayBar, replayBarHeight } from './ReplayBar'
import { ReferenceDrawer } from './ReferenceRail'
import type { ReferenceTab } from './ReferenceRail'
import { boardGeometry, centrePanelWidth, tokenStripHeight, toolbarHeight } from './boardGeometry'
import { ArrangeControls, hintRoom } from './ArrangeControls'
import { TokenSize, TokenSizeSlider, tokenSizeFloor } from './TokenSize'
import { centreSpot, isFree, layoutPositions, toPlace } from './freeLayout'
import type { Point } from './freeLayout'
import { centreBoxes } from './ringLayout'
import type { RingGeometry } from './ringLayout'
import { edits } from './seat'
import { SeatRing } from './SeatRing'
import { TokenStrip } from './TokenStrip'
import { useBoard } from './useBoard'
import { useEdits } from './useEdits'
import { EndGame } from './EndGame'
import { VictoryAnnouncement } from './VictoryAnnouncement'
import { watchSpectators } from '../../store/spectators'
import type { GameId } from '../../store'
import { countInGame, useStore } from '../../store'
import { ShareTown, useTownShare } from './ShareTown'
import { GameOverActions, actionsRoom, revealHintRoom } from './GameOverActions'
import { fitsUnder } from './victory'

export interface BoardHistoryProps {
  readonly visible: boolean
  readonly chapters: readonly Chapter[]
  readonly onClose: () => void
}

export interface BoardScreenProps {
  readonly id: string // the game id the route was given
  readonly replay?: boolean
  readonly openSetup?: boolean // the board opens with its setup window up, as after discovery
  readonly deal?: boolean // the game was dealt just before it opened, so the ring deals it
  readonly panels: BoardPanels // each phase's node renders its own Panel into the slot
  readonly timer?: ReactNode
  readonly History: ComponentType<BoardHistoryProps> // the window History in More opens
}

// A ring holds at most twenty seats, so arranging a full one offers no add-seat markers.
const maxSeats = 20
// The result never runs wider than this, however much room the ring leaves.
const resultWidth = 560
// The vote controls' height with a two-line title, which a laid-out room must leave clear at its
// middle before they go there rather than dock at the foot.
const votePanelHeight = 200
const noSeats: readonly SeatId[] = []

// Undo, the toolbar, the plaque and the bluffs hold the four corners of a live board. Replay has
// no undo, so its corner keeps the ornament, and Exit replay stands where the toolbar was.
const replayOrnaments = ['topLeft'] as const
const noOrnaments = [] as const
// A landscape board this tall has room for the bluff tray's title; a phone on its side does not.
const tallBoard = 600
// Docked actions take the foot from the bluffs and the plaque, which stay measured where they
// were, so the ring does not move as the game ends.
const aside = { 'aria-hidden': true, pointerEvents: 'none' } as const
// The script's characters or a night's order, opened beside the board by the Storyteller; the
// night's own opening at dusk is not counted.
const countReference = (tab: ReferenceTab) => countInGame(tab === 'characters' ? 'board.scriptSheet' : 'board.nightOrder')
// A control measured again at the same size keeps the board's layout as it was.
const sameSize = (next: Size) => (previous: Size) => previous.width === next.width && previous.height === next.height ? previous : next

export const BoardScreen = (props: BoardScreenProps) => (
  <BoardInteractionProvider>
    <Board {...props} />
  </BoardInteractionProvider>
)

const Board = ({ id, replay = false, openSetup = false, deal = false, panels, timer, History }: BoardScreenProps) => {
  const [historyOpen, setHistoryOpen] = useState(false)
  const b = useBoard(id, replay, historyOpen)
  // The town shared with other screens follows the game for as long as the board is open.
  const share = useTownShare(id as GameId)
  const shared = share.town !== undefined
  const [shareOpen, setShareOpen] = useState(false)
  // Asking for the window is asking to share: the code is there as it opens.
  const startShare = share.start
  const openShare = useCallback(() => {
    if (!shared) countInGame('town.share')
    startShare()
    setShareOpen(true)
  }, [startShare, shared])
  const e = useEdits()
  const interaction = useBoardInteraction()
  const insets = useSafeAreaInsets()
  const window = useLayoutViewport()
  const phone = usePhone()
  const p = palette
  const t = b.t
  const [bluffsOpen, setBluffsOpen] = useState(false)
  // Opened from the not-in-play phrase, the drawer is on the way to a card, so its Show leads.
  const [bluffsToShow, setBluffsToShow] = useState(false)
  const openBluffs = useCallback((toShow: boolean) => { countInGame('board.bluffsWindow'); setBluffsToShow(toShow); setBluffsOpen(true) }, [])
  const openBluffsFromTray = useCallback(() => openBluffs(false), [openBluffs])
  const closeBluffs = useCallback(() => setBluffsOpen(false), [])
  const [looseOpen, setLooseOpen] = useState(false)
  const closeLoose = useCallback(() => setLooseOpen(false), [])
  const closeHistory = useCallback(() => setHistoryOpen(false), [])
  const [referenceTab, setReferenceTab] = useState<ReferenceTab | null>(null)
  const [phaseOpen, setPhaseOpen] = useState(openSetup)
  const closePhase = useCallback(() => setPhaseOpen(false), [])
  const [toolbarSize, setToolbarSize] = useState({ width: 260, height: 50 })
  const [exitSize, setExitSize] = useState({ width: 120, height: 44 })
  // A first guess at the tray, its title included where it shows, so the first fit is the last.
  const [bluffsSize, setBluffsSize] = useState({ width: 190, height: window.width > window.height && window.height < tallBoard ? 62 : 76 })
  const [clockHeight, setClockHeight] = useState(68)
  const lastReferenceTab = useRef<ReferenceTab>('characters')
  const tableView = useRef<ViewInstance>(null)
  useEffect(() => { if (referenceTab) lastReferenceTab.current = referenceTab }, [referenceTab])
  const openReference = useCallback(() => { countReference(lastReferenceTab.current); setReferenceTab(lastReferenceTab.current); setPhaseOpen(false) }, [])
  const closeReference = useCallback(() => setReferenceTab(null), [])
  const changeReference = useCallback((tab: ReferenceTab | null) => { if (tab) countReference(tab); setReferenceTab(tab); setPhaseOpen(false) }, [])
  // The drawer keeps its sliding width to itself and reports only what it takes from the board,
  // which changes on screens wide enough to yield space; on a narrower one the board never redraws.
  const [reservedWidth, setReservedWidth] = useState(referenceTabWidth)
  const [confirmHome, setConfirmHome] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [reminderTarget, setReminderTarget] = useState<SeatId | undefined>(undefined)
  const closeReminder = useCallback(() => setReminderTarget(undefined), [])
  const [noteTarget, setNoteTarget] = useState<NoteTarget | undefined>(undefined)
  const writeNoteFromReminder = useCallback((seat: SeatId) => { setReminderTarget(undefined); setNoteTarget({ kind: 'new', seat }) }, [])
  const [arranging, setArranging] = useState(false)
  // A seat picked up by a tap while arranging, waiting for the tap that says where it goes.
  const [chosenSeat, setChosenSeat] = useState<SeatId | undefined>(undefined)
  if (!arranging && chosenSeat !== undefined) setChosenSeat(undefined)
  // Picked up from its menu to swap characters, so the next tap trades tokens and moves no one.
  const [trading, setTrading] = useState(false)
  if (chosenSeat === undefined && trading) setTrading(false)
  const trade = useCallback((seat: SeatId) => { setTrading(true); setChosenSeat(seat) }, [])
  const choosingSeats = !!interaction.pick || !!interaction.seatAction
  const { pick, cancelRequest } = interaction
  const hasCenterPanel = !!interaction.centerPanel
  const [hadCenterPanel, setHadCenterPanel] = useState(hasCenterPanel)
  if (hadCenterPanel !== hasCenterPanel) {
    setHadCenterPanel(hasCenterPanel)
    if (hasCenterPanel) { setReferenceTab(null); setPhaseOpen(false) }
  }
  const phase = b.board?.clock.phase
  const nightNumber = b.board?.clock.night
  const phaseKey = b.lookingBack ? undefined : `${phase}:${nightNumber}`
  const [referencePhase, setReferencePhase] = useState(phaseKey)
  if (referencePhase !== phaseKey) {
    // Open the matching reference once when a new night begins.
    setReferencePhase(phaseKey)
    if (phase === 'night' && !b.lookingBack) {
      setReferenceTab(nightNumber === 1 ? 'first' : 'other')
      setPhaseOpen(false)
    }
  }
  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (layerAbove()) return
      if (pick) {
        cancelRequest()
        return
      }
      setReferenceTab(null)
      if (!choosingSeats) setPhaseOpen(false)
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [choosingSeats, pick, cancelRequest])
  // Ctrl or Cmd with Z undoes. In a field the keys keep to its text, and under a window they do
  // nothing, so an edit never changes behind what is being read.
  const { undo } = b
  useEffect(() => {
    if (!undo) return
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'z') return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (layerAbove()) return
      event.preventDefault()
      undo()
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [undo])
  // A pick on the ring, such as a nomination's nominee, ends on a click off the seats, so a touch
  // screen with no Escape can always let it go.
  useEffect(() => {
    if (!pick) return
    const cancelOutside = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-seat-context-target]')) return
      cancelRequest()
    }
    document.addEventListener('click', cancelOutside, true)
    return () => document.removeEventListener('click', cancelOutside, true)
  }, [pick, cancelRequest])
  // Arranging the seats ends on a click anywhere but its own controls, in the toolbar's corner, and
  // the seats, or Escape.
  // Either first puts down a seat that a tap picked up, or closes a seat's menu.
  const picked = chosenSeat !== undefined
  useEffect(() => {
    if (!arranging) return
    const stop = () => picked ? setChosenSeat(undefined) : setArranging(false)
    const menuOpen = () => document.querySelector('[data-seat-menu], [role="alertdialog"]') !== null
    const cancelOutside = (event: MouseEvent) => {
      // Keep the controls mounted until their press has recorded its edit, and the arrangement
      // open behind a seat's menu or the question its Remove asks.
      if (event.target instanceof Element && event.target.closest('[id^="seat-insertion-"], #ring-turn, #arrange-tools, #token-size, [data-seat-context-target], [data-seat-menu], [aria-modal="true"], [role="dialog"], [role="alertdialog"]')) return
      if (!menuOpen()) stop()
    }
    // A dragged seat hears Escape first and goes back where it was.
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !menuOpen()) stop()
    }
    document.addEventListener('click', cancelOutside, true)
    document.addEventListener('keydown', cancelOnEscape)
    return () => {
      document.removeEventListener('click', cancelOutside, true)
      document.removeEventListener('keydown', cancelOnEscape)
    }
  }, [arranging, picked])

  const availableWidth = window.width - insets.left - insets.right
  const availableHeight = Math.max(0, window.height - insets.top - insets.bottom - (b.lookingBack ? replayBarHeight : 0))
  const landscape = window.width > window.height
  const live = !b.lookingBack
  const seatCount = b.view?.seats.length ?? 0
  const stripCount = b.view ? b.view.loose.length + b.view.grants.length : 0
  // The tokens' size the person chose, or the one the slider holds while it moves.
  const { settings, setSettings } = useStore()
  const [sizeDraft, setSizeDraft] = useState<number>()
  const tokenCap = Math.max(tokenSizeFloor, sizeDraft ?? settings.tokenSize ?? seatMetrics.maximum)
  const fitted = useMemo(() => ({ width: availableWidth, height: availableHeight, landscape, live,
    reserved: live ? reservedWidth : 0, toolbar: live ? toolbarSize : exitSize, bluffs: bluffsSize, clockHeight, seats: seatCount, strip: stripCount }),
  [availableWidth, availableHeight, landscape, live, reservedWidth, toolbarSize, exitSize, bluffsSize, clockHeight, seatCount, stripCount])
  const measures = useMemo(() => ({ ...fitted, tokenCap }), [fitted, tokenCap])
  const opened = useMemo(() => boardGeometry(measures), [measures])
  // The token size's slider ends at the largest token that fits.
  const largestToken = useMemo(() => arranging ? boardGeometry(fitted).ring.size : seatMetrics.maximum, [arranging, fitted])
  // Where the seats are drawn: laid out as the room, or on the circle. Keep the same array
  // reference across edits that do not move any seat so ring layout memos stay warm.
  const placesKey = b.view?.seats.map(seat => (seat.place ? `${seat.place.x},${seat.place.y}` : '')).join(';') ?? ''
  const seatsForPlaces = b.view?.seats
  const places = useMemo(() => seatsForPlaces?.map(seat => seat.place) ?? [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placesKey])
  const free = isFree(places)
  const placed = useCallback((at: RingGeometry) => free ? { ...at, positions: layoutPositions(at, places, seatMetrics) } : at, [free, places])
  // A finished game's actions go under the result where the middle holds them both. On a phone,
  // in thumb reach, or where the middle is too small, they dock at the foot, and a board on its
  // side then gives its foot up to them as a portrait one always does.
  const over = b.board?.clock.phase === 'over' && !b.lookingBack
  const winner = b.board?.clock.phase === 'over' ? b.board.result?.winner : undefined
  // A finished game offers the reveal only while a spectator window is open on it, so a board
  // nobody is watching stays as any finished game.
  const [watched, setWatched] = useState(false)
  useEffect(() => {
    if (!over) return
    const stop = watchSpectators(id, setWatched)
    return () => { stop(); setWatched(false) }
  }, [id, over])
  // Screens following a shared town are watching too.
  const revealing = over && (watched || shared)
  const resultRoom = useMemo(() => revealing ? { width: actionsRoom.width, height: actionsRoom.height + revealHintRoom } : actionsRoom, [revealing])
  const actionsCentred = useMemo(() => over && !!winner && !phone
    && fitsUnder(centreBoxes(placed(opened.ring), seatMetrics, resultWidth), resultRoom), [over, winner, phone, placed, opened, resultRoom])
  const actionsDocked = over && !actionsCentred
  const footDocked = actionsDocked && landscape
  const geometry = useMemo(() => footDocked ? boardGeometry({ ...measures, foot: true }) : opened, [footDocked, measures, opened])
  const ring = useMemo(() => placed(geometry.ring), [placed, geometry.ring])
  const resultBoxes = useMemo(() => centreBoxes(ring, seatMetrics, resultWidth), [ring])
  // A laid-out room may have a seat in its middle, so the vote goes where none is, or to the foot.
  const panelAt = useMemo(() => {
    if (!free) return undefined
    const width = centrePanelWidth(ring.band.width, ring.size)
    return centreSpot(centreBoxes(ring, seatMetrics, width), width, votePanelHeight)
  }, [free, ring])
  // The arrangement's line stands in the middle where that is clear of names, else docks at the
  // foot over the bluffs and the plaque, which arranging does not need: a laid-out room may have a
  // seat in its middle, and smaller tokens draw the circle tighter.
  const [turnSize, setTurnSize] = useState<Size>()
  const turnAt = useMemo(() => turnSize
    ? centreSpot(centreBoxes(ring, seatMetrics, ring.band.width), turnSize.width, turnSize.height + 2 * hintRoom) : undefined,
  [turnSize, ring])
  const turnDocked = turnSize !== undefined && turnAt === undefined
  const seatsRight = free ? Math.max(-Infinity, ...ring.positions.map(at => at.x + ring.size / 2)) : geometry.seatsRight
  const boardScript = b.board?.script
  const hasLooseChoices = useMemo(() => (boardScript ? looseChoices(boardScript).length > 0 : false), [boardScript])
  const panelVisibility = useMemo(
    () => ({ open: !pick && !hasCenterPanel && (phaseOpen || choosingSeats), onClose: closePhase, closeLabel: t('common.close') }),
    [pick, hasCenterPanel, phaseOpen, choosingSeats, closePhase, t],
  )
  const { append, appendAll, board: edited } = e
  const addReminder = useCallback((seat: SeatId) => setReminderTarget(seat), [])
  const removeReminder = useCallback((placedBy: EventId) => append(edits.removeToken(placedBy)), [append])
  const moveReminder = useCallback((placedBy: EventId, to: SeatId) => {
    const move = edited ? edits.moveToken(edited, placedBy, to) : []
    if (move.length > 0) appendAll(move)
  }, [edited, appendAll])
  const editNote = useCallback((placedBy: EventId) => setNoteTarget({ kind: 'placed', placedBy }), [])
  // The toolbar keeps the same handlers from render to render, so an edit leaves it alone.
  // The eye opens the blank card: its phrases are the cards about no seat, and anything else is
  // written or typed in tokens on it.
  const { showCard } = interaction
  const openShow = useCallback(() => { countInGame('board.showCard'); showCard({ words: '', characters: [] }) }, [showCard])
  const openLoose = useCallback(() => setLooseOpen(true), [])
  const openHistory = useCallback(() => { countInGame('board.history'); setHistoryOpen(true) }, [])
  const openEnd = useCallback(() => setEndOpen(true), [])
  const askHome = useCallback(() => setConfirmHome(true), [])
  // The spectator view opens in a window of its own, which the Storyteller drags to the screen
  // the table watches. The window keeps one name, so asking again, in this game or the next,
  // loads the game into the window already on that screen.
  const openSpectators = useCallback(() => { countInGame('town.spectator'); globalThis.open?.(`/game/${encodeURIComponent(id)}?view=spectator`, 'botc-spectator') }, [id])
  // A second window needs a desktop to drag it on. A device with only a touch screen shows one
  // page at a time, and mirroring it would put the grimoire on the table's screen.
  const [secondWindow] = useState(() => globalThis.matchMedia?.('(any-pointer: fine)').matches === true)
  const { reveal } = b
  const revealSeat = useCallback((seat: SeatId) => reveal([seat]), [reveal])
  const revealRest = useCallback(() => reveal('all'), [reveal])
  const revealBluffs = useCallback(() => reveal('bluffs'), [reveal])
  // One mode places new seats, turns the ring and moves single seats to where the players sat
  // down, after the draw or later, so the table can be laid out in one pass.
  const toggleArrange = useCallback(() => {
    setArranging(!arranging)
    if (!arranging) {
      cancelRequest()
      setPhaseOpen(false)
    }
  }, [arranging, cancelRequest])
  const stopArranging = useCallback(() => setArranging(false), [])
  const updateTurnSize = useCallback((size: Size) =>
    setTurnSize(previous => previous && previous.width === size.width && previous.height === size.height ? previous : size), [])

  // A locked phone mid-night is worse than a bright one. Hold the lock only while a live game is
  // on screen and active, and release it once the game ends, enters replay or loses focus.
  useWakeLock(b.focused && !b.missing && !!b.board && !b.lookingBack && b.board.clock.phase !== 'over')

  if (b.missing) {
    return (
      <Screen title={t('common.appName')} onBack={b.goHome} backLabel={t('common.back')}>
        <Empty message={t('board.missing')} actionLabel={t('common.home')} onAction={b.goHome} />
      </Screen>
    )
  }
  const board = b.board
  const view = b.view
  if (!board || !view) {
    return (
      <Screen title={t('common.appName')} >
        <Text style={[type.text.body, { color: p.muted }]}>{t('common.loading')}</Text>
      </Screen>
    )
  }

  const { columnWidth, statusHeight, utilitiesHeight, utilitiesWidth, clockWidth, topBandHeight } = geometry
  const hasUtilities = stripCount > 0
  // An upright phone always docks the vote at its foot, so its keys are under the thumbs in every
  // game whatever the table's size, and its status band is tall enough that no seat is covered.
  const panelDocked = !!interaction.centerPanel && ((phone && !landscape) || (free ? panelAt === undefined : geometry.panelDocks))
  const dockWidth = Math.min(440, availableWidth - 2 * space.sm)
  // While arranging, the token size takes the foot of an upright board, in thumb reach. The bluffs
  // and the plaque step aside, as arranging needs neither, so the compact panel has the foot to
  // itself. A board on its side has seats along its foot, so its slider joins the turns in the
  // toolbar's corner instead.
  const sizeDocked = arranging && live && !hasCenterPanel && !landscape
  // On its side, a line with no room in the ring's middle docks as one slim strip under the seats,
  // the bluffs and the plaque stepping aside too; a laid-out room's strip covers the whole foot.
  const lineDocked = arranging && live && !hasCenterPanel && landscape && turnDocked && seatCount > 1
  const slimLine = lineDocked && !free
  const footAside = actionsDocked || sizeDocked || slimLine
  // The tokens follow the thumb, and letting go keeps the size for the device.
  const sizeSlider = (width?: number) => <TokenSizeSlider label={t('board.tokenSize')} resetLabel={t('board.tokenSizeAuto')}
    chosen={(sizeDraft ?? settings.tokenSize ?? Infinity) < Math.floor(largestToken)} value={ring.size} largest={largestToken}
    onChange={setSizeDraft} onCommit={size => {
      setSizeDraft(undefined)
      if (size !== settings.tokenSize) setSettings({ tokenSize: size })
    }} {...(width !== undefined ? { width, titled: true } : {})} />
  const arrangeLine = chosenSeat !== undefined
    ? t(trading ? 'board.arrangeTrading' : 'board.arrangeChosen', { name: board.seats.find(seat => seat.id === chosenSeat)?.name ?? '' })
    : t('board.arrangeHint')

  const grantLabel = (from: string | undefined) => from ?? t('board.storyteller')
  const grantA11y = (characterId: string, from: string | undefined) =>
    from === undefined
      ? t('board.grantOwn', { character: e.name(characterId) })
      : t('board.grantFrom', { character: e.name(characterId), name: from })

  // In a laid-out room a seat added or moved into a gap sits between its new neighbours, unless
  // both are on the circle, where it takes its place on the circle too.
  const betweenPlaced = (gap: number) => [board.seats[gap - 1], board.seats[gap % seatCount]].some(seat => seat?.place)
  const addSeat = (at: number, spot: Point) => {
    if (seatCount >= maxSeats) return
    let nextNumber = seatCount + 1
    while (board.seats.some(seat => seat.name === t('setup.defaultSeat', { n: nextNumber }))) nextNumber++
    const add = edits.addSeat(t('setup.defaultSeat', { n: nextNumber }), at, emptySeat, 'good')
    e.appendAll(add.kind === 'addSeat' && betweenPlaced(at) ? [add, edits.placeSeat(add.seat, toPlace(spot, ring.band))] : [add])
  }
  const turnSeats = (direction: 'clockwise' | 'counterclockwise') => {
    const edit = edits.turnSeats(board.seats.map(seat => seat.id), direction)
    if (edit && live) e.appendAll(edits.keepSpots(board, [edit]))
  }
  // Onto another seat the two swap; into a gap the seat takes that place.
  const moveSeat = (seat: SeatId, to: SeatId | number, spot?: Point) => {
    const ids = board.seats.map(s => s.id)
    if (!live) return
    if (typeof to !== 'number') {
      const swap = edits.swapSeats(ids, seat, to)
      if (swap.length > 0) e.appendAll(edits.keepSpots(board, swap))
      return
    }
    const insert = edits.insertSeat(ids, seat, to)
    if (!insert) return
    const placed = betweenPlaced(to) && spot ? [edits.placeSeat(seat, toPlace(spot, ring.band))]
      : board.seats.find(s => s.id === seat)?.place ? [edits.placeSeat(seat)] : []
    e.appendAll([insert, ...placed])
  }
  const placeSeat = (seat: SeatId, at: Point) => { if (live) e.append(edits.placeSeat(seat, toPlace(at, ring.band))) }
  const backToCircle = () => {
    const back = edits.backToCircle(board)
    if (back.length > 0 && live) e.appendAll(back)
  }

  // After the ending a tap on a token shows it to the spectators, once, and its ring goes.
  const unrevealed = live && over ? view.seats.filter(seat => !b.revealed.includes(seat.id)).map(seat => seat.id) : noSeats
  // The bluffs the Storyteller saved go up the same way, from the tray.
  const bluffsHidden = live && over && view.bluffs.length > 0 && !b.bluffsRevealed
  const revealHint = revealing ? unrevealed.length > 0 || bluffsHidden ? t('board.revealHint') : '' : undefined
  const phaseAction = live && !over
  const toolbar = <BoardToolbar t={t}
    arranging={arranging} onArrange={toggleArrange}
    {...(arranging ? { arrange: { onTurn: seatCount > 1 ? turnSeats : undefined, onBackToCircle: free ? backToCircle : undefined, onDone: stopArranging,
      ...(landscape && live && !hasCenterPanel ? { size: sizeSlider(200) } : {}) } } : {})}
    arrangeDisabled={seatCount >= maxSeats && (seatCount < 2 || hasCenterPanel)}
    onShow={openShow}
    onLoose={openLoose} looseDisabled={!hasLooseChoices}
    onHistory={openHistory} historyDisabled={!b.hasHistory} onEnd={openEnd} onHome={askHome}
    onShareTown={live ? openShare : undefined} sharing={shared}
    over={over} onReveal={revealRest} revealed={unrevealed.length === 0 && !bluffsHidden}
    />
  // A finished game leaves nothing to resume, so its Home leaves without asking.
  const actions = <GameOverActions t={t} hint={revealHint} onPlayAgain={b.playAgain} onReplay={b.enterReplay} onHome={b.goHome} />

  const table = (
    <View
      style={[
        styles.column,
        {
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: b.lookingBack ? 0 : insets.bottom,
        },
      ]}
    >
      <View style={{ width: columnWidth, height: availableHeight }}>
        <View style={{ height: topBandHeight }} />
        {hasUtilities ? <View pointerEvents="box-none" style={[styles.utilitiesOverlay, { width: utilitiesWidth, top: toolbarHeight }]}>
          <TokenStrip previousLabel={t('board.previousTokens')} nextLabel={t('board.nextTokens')}>
            {view.loose.map((c, i) => (
              <Token
                key={`${c}-${i}`}
                size={52}
                character={c}
                printName name={e.name(c)}
                accessibilityLabel={t('board.inPlay', { name: e.name(c) })}
                {...(live ? { onPress: openLoose } : {})}
              />
            ))}
            {view.grants.map((g) => (
              <View key={g.key} style={styles.grant} accessibilityLabel={grantA11y(g.character, g.from)}>
                <Token size={tokenSize.corner} character={g.character} printName name={e.name(g.character)} />
                <Text style={[type.text.label, styles.grantName, { color: p.text }]} numberOfLines={1}>
                  {grantLabel(g.from)}
                </Text>
              </View>
            ))}
          </TokenStrip>
        </View> : null}

        <View style={{ paddingTop: geometry.fitted ? 0 : utilitiesHeight }}>
          <View style={styles.ring}>
            <SeatRing seats={view.seats} band={geometry.band} geometry={ring} free={free} obstacles={geometry.obstacles} t={t} readOnly={b.lookingBack}
              {...(b.replay ? { lit: b.replay.steps[b.replay.at]!.seats } : {})}
              {...(turnAt ? { turnAt } : {})} turnDocked={turnDocked} onTurnSize={updateTurnSize}
              panelDocked={panelDocked} {...(panelAt ? { panelAt } : {})} deal={deal} showCards={live && !over}
              {...(live && revealing ? { unrevealed, onReveal: revealSeat } : {})}
              {...(live ? { onAddReminder: addReminder, onRemoveReminder: removeReminder, onEditNote: editNote } : {})}
              {...(reminderTarget !== undefined ? { ringed: reminderTarget } : {})}
              {...(live && !arranging ? { onMoveReminder: moveReminder } : {})} {...(arranging && live && seatCount < maxSeats ? { onGap: addSeat } : {})}
              {...(arranging && live && !hasCenterPanel ? { onArrangeDone: stopArranging,
                ...(seatCount > 1 ? { onMoveSeat: moveSeat, onPlaceSeat: placeSeat,
                onChooseSeat: setChosenSeat, onTrade: trade, trading, ...(chosenSeat !== undefined ? { chosenSeat } : {}) } : {}) } : {})} />
          </View>
          {winner ? <VictoryAnnouncement winner={winner} label={t(winner === 'good' ? 'board.goodWins' : 'board.evilWins')}
            boxes={resultBoxes} band={ring.band} left={(columnWidth - geometry.band.width) / 2}
            {...(actionsCentred ? { actions: { node: actions, room: resultRoom } } : {})}
            top={geometry.fitted ? 0 : utilitiesHeight} /> : null}
        </View>

        <View pointerEvents="box-none" style={[styles.statusBand, { height: statusHeight, width: columnWidth }]}>
          <View onLayout={event => {
            const { width, height } = event.nativeEvent.layout
            setBluffsSize(sameSize({ width, height }))
          }} {...(footAside ? aside : {})} style={footAside ? styles.aside : null}>
            {/* A small game deals no bluffs, but ones already saved stay where they can be seen. */}
            {evilLearnsTeam(board) || view.bluffs.length > 0
              ? <BoardBluffs bluffs={view.bluffs} boardWidth={availableWidth} clockWidth={clockWidth} canEdit={live} titled={!landscape || availableHeight >= tallBoard} onOpen={openBluffsFromTray}
                onReveal={revealing && bluffsHidden ? revealBluffs : undefined} />
              : null}
          </View>
        </View>


      </View>
    </View>
  )

  return (
    <PageEnter>
      <View style={[styles.root, { backgroundColor: p.felt }]} accessibilityLabel={scriptName(board.script, b.locale)}>
        <Velvet colour={b.boardColour} ornaments={live ? noOrnaments : replayOrnaments} />
        <View ref={tableView} style={[styles.root, styles.row]}>
          {table}
        </View>
        <View onLayout={event => setClockHeight(event.nativeEvent.layout.height)} {...(footAside ? aside : {})}
          style={[styles.clockCorner, { right: insets.right + space.md, bottom: insets.bottom + space.md + (b.lookingBack ? replayBarHeight : 0) },
            footAside ? styles.aside : null]}>
          <PhasePlaque t={t} windowOpen={phaseAction && (phaseOpen || choosingSeats)}
            clock={{ width: clockWidth,
              // A result on the velvet says the game is over; an older ending without one needs saying here.
              phase: over && !winner ? b.phaseLabel
                : b.statusPhase === 'setup' ? t('board.setup') : t(b.statusPhase === 'day' ? 'board.day' : 'board.night', { n: board.clock.night }),
              timer: !b.lookingBack && board.clock.phase === 'day' ? timer : null,
              phaseIcon: b.statusPhase === 'setup' ? 'setup' : b.statusPhase === 'day' ? 'sun' : 'order',
              aliveLabel: t('board.aliveCount', { alive: board.seats.filter((seat) => seat.alive).length, total: seatCount }),
              ...(b.elapsedStartedAt !== undefined ? { startedAt: b.elapsedStartedAt } : { elapsedMs: b.elapsedMs ?? 0 }) }}
            onPhase={phaseAction && board.clock.phase !== 'night' ? () => {
              if (pick) cancelRequest()
              if (!phaseOpen && board.clock.phase === 'day') countInGame('day.sheet')
              setPhaseOpen(!phaseOpen)
              setReferenceTab(null)
            } : undefined}
            diedTonight={b.view?.diedTonight.flatMap(id => b.view?.seats.filter(seat => seat.id === id)
              .map(seat => ({ name: seat.name, character: seat.characterName })) ?? [])}
            onStartDay={phaseAction && board.clock.phase === 'night' ? () => {
              cancelRequest()
              e.append({ kind: 'phase', to: 'day' })
              setReferenceTab(null)
              setPhaseOpen(false)
            } : undefined} />
        </View>
        {panelDocked && live ? <View pointerEvents="box-none" style={[styles.dockedPanel, {
          left: insets.left + (availableWidth - dockWidth) / 2, width: dockWidth, bottom: insets.bottom + space.xs }]}>
          {interaction.centerPanel}
        </View> : null}
        {/* The arrangement's line docks with it when the middle has no room for that line. */}
        {sizeDocked ? <TokenSize label={t('board.tokenSize')} slider={sizeSlider()}
          {...(turnDocked && seatCount > 1 ? { hint: arrangeLine } : {})}
          style={[styles.dockedPanel, { left: insets.left + (availableWidth - dockWidth) / 2, width: dockWidth, bottom: insets.bottom + space.xs }]} /> : null}
        {lineDocked
          ? <ArrangeControls docked={{ height: slimLine ? 0 : statusHeight - space.xs }} hint={arrangeLine}
          style={[styles.dockedPanel, { left: insets.left + (availableWidth - dockWidth) / 2, width: dockWidth, bottom: insets.bottom + space.xs }]} /> : null}
        {actionsDocked ? <GameOverActions t={t} docked hint={revealHint} onPlayAgain={b.playAgain} onReplay={b.enterReplay} onHome={b.goHome}
          style={[styles.dockedPanel, styles.dockedActions, { left: insets.left, right: insets.right, bottom: insets.bottom + space.md }]} /> : null}
        {/* A finished game offers what it has under the result. Its corner keeps More only where a
            spectator view can be had or is open, or the town is shared, for those and the reveal. */}
        {live && (!over || secondWindow || watched || shared) ? <View onLayout={event => {
          const { width, height } = event.nativeEvent.layout
          setToolbarSize(sameSize({ width, height }))
        }}
          style={[styles.floatingToolbar, { top: insets.top + space.md, right: insets.right + space.md }]}>{toolbar}</View> : null}
        {/* Alone in its corner, away from Show a card and More: nothing puts an undone action
            back, so a tap aimed at another control must never land here. */}
        {live ? <View style={[styles.floatingToolbar, styles.undo, { top: insets.top + space.md, left: insets.left + space.md }]}>
          <EdgeButton icon="undo" label={t('common.undo')} onPress={() => undo?.()} disabled={!undo} />
        </View> : null}
        {/* Mounted in replay too, hidden, so the drawer remembers its position for the board session. */}
        <ReferenceDrawer shown={live} tab={referenceTab} viewport={availableWidth} upright={!landscape} seatsRight={seatsRight} board={tableView}
          seatTapsAct={!choosingSeats && !arranging}
          top={insets.top + toolbarHeight} right={insets.right} bottom={insets.bottom + space.sm}
          height={window.height - insets.top - insets.bottom - toolbarHeight - space.sm} bottomClearance={clockHeight + space.md}
          onTabChange={changeReference} onOpen={openReference} onClose={closeReference} onReserve={setReservedWidth} />
        {live ? <PanelVisibilityContext.Provider value={panelVisibility}>
          {panels[board.clock.phase]}
        </PanelVisibilityContext.Provider> : null}
        {b.lookingBack ? <>
          <View onLayout={event => {
            const { width, height } = event.nativeEvent.layout
            setExitSize(sameSize({ width, height }))
          }} style={[styles.replayControls, { top: insets.top + space.md, right: insets.right + space.md }]}>
            <Button label={t('history.exitReplay')} onPress={b.returnToPresent} variant="text" />
          </View>
          {b.replay ? <ReplayBar steps={b.replay.steps} at={b.replay.at} bottom={insets.bottom} /> : null}
        </> : null}

        <ReminderPicker target={reminderTarget} onClose={closeReminder} onWriteNote={writeNoteFromReminder} />
        <NoteEditor target={noteTarget} onClose={() => setNoteTarget(undefined)} />
        <BluffPicker board={board} bluffs={view.bluffs} canEdit={live} showFirst={bluffsToShow} visible={bluffsOpen} onClose={closeBluffs} />
        <LooseCharacters board={board} disabled={b.lookingBack} visible={looseOpen} onClose={closeLoose} />
        <History visible={historyOpen && live} chapters={b.chapters} onClose={closeHistory} />
        <ShareTown visible={shareOpen && live} share={share} seats={view.seats} t={t}
          onOpenWindow={secondWindow ? openSpectators : undefined} onClose={() => setShareOpen(false)} />
        <EndGame visible={endOpen} t={t} window={window}
          onClose={() => setEndOpen(false)} onEnd={winner => {
            if (b.lookingBack || over) return
            e.append({ kind: 'endGame', winner })
            setEndOpen(false)
            setPhaseOpen(false)
            setReferenceTab(null)
            interaction.cancelRequest()
            interaction.setSeatAction(undefined)
          }} />
        <Confirm
          visible={confirmHome}
          title={t('board.goHomeTitle')}
          message={t('board.goHomeMessage')}
          confirmLabel={t('board.goHomeConfirm')}
          cancelLabel={t('common.cancel')}
          onConfirm={() => {
            setConfirmHome(false)
            b.goHome()
          }}
          onCancel={() => setConfirmHome(false)}
        />
        {interaction.card ? <BoardCard spec={interaction.card} bluffs={view.bluffs} onBluffs={() => openBluffs(true)} /> : null}
      </View>
    </PageEnter>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Above the reference, so the first tap on a toolbar control acts while the paper is out.
  floatingToolbar: { position: 'absolute', zIndex: 6 },
  // The toolbar's frame around one control.
  undo: { padding: space.xxs, borderRadius: radius.control, backgroundColor: palette.ink, borderWidth: hairline,
    borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  row: { flexDirection: 'row' },
  column: { flex: 1, minWidth: 0 },
  ring: { alignItems: 'center' },
  replayControls: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: space.sm, zIndex: 2 },
  // Loose characters and grants remain on the board; their picker lives in More.
  utilitiesOverlay: { position: 'absolute', right: space.md, height: tokenStripHeight, zIndex: 1, flexDirection: 'row', alignItems: 'center' },
  // The band along the foot holds the bluffs outside the ring; the geometry sets its height.
  statusBand: { position: 'absolute', left: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-end', paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm },
  // The plaque holds the phase control, so it stays above an open reference like the toolbar.
  clockCorner: { position: 'absolute', zIndex: 6 },
  // Over the bluffs and clock while a vote runs; neither is needed until it ends.
  dockedPanel: { position: 'absolute', zIndex: 7 },
  dockedActions: { alignItems: 'center' },
  aside: { opacity: 0 },
  grant: { alignItems: 'center', width: tokenSize.corner + space.xl },
  grantName: { textAlign: 'center', width: tokenSize.corner + space.xl },
})
