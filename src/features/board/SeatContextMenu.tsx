import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import type { Alignment, Translate } from '../../content'
import { useBackCloses } from '../../ui/back'
import { focusRingProps, isHovered } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { durationFor, useReducedMotion } from '../../ui/motion'
import { hoverWash, motion, palette, space, type } from '../../ui/theme'
import type { Size } from '../../ui/theme'
import { useViewport } from '../../ui/Viewport'
import { MenuItem, menuClass, menuFrame, menuStyles } from '../../ui/popover'
import type { Point, SeatMenuPlace, SeatMenuRoom } from './seatMenu'
import type { SeatCard } from './show'

export const SeatContextMenu = ({ seatId, name, alignment, dead, ghostVote, anchor, place, width, t, onClose, onShowCard, onReminder, onCharacter, onAlignment, onSwapCharacters, onMove, onNominate, onCallExile, onRemove, onRename, onLife, onGhostVote, onBlock, blocked = false }: {
  readonly seatId: string // the seat whose token takes focus back when the menu closes
  readonly name: string
  readonly alignment: Alignment
  readonly dead: boolean
  readonly ghostVote: boolean
  readonly anchor: Point // the token's centre, where the menu grows from
  readonly place: (menu: Size, room: SeatMenuRoom) => SeatMenuPlace // where the menu goes, given its measured size
  readonly width: number
  readonly t: Translate
  readonly onClose: () => void
  readonly onShowCard?: (kind: SeatCard) => void // set on a seat with a token, which a card about its player starts from
  readonly onReminder?: () => void
  // In play the menu edits the seat; while the seats are arranged it offers what lays out the
  // table instead: the swap of two characters, a move by taps, and removal.
  readonly onCharacter?: () => void
  readonly onAlignment?: () => void
  readonly onSwapCharacters?: () => void
  readonly onMove?: () => void // a keyboard or screen reader's way to move a seat, which a drag does by hand
  readonly onNominate?: () => void
  readonly onCallExile?: () => void
  readonly onRemove?: () => void // none on a player's own grimoire, whose seats are the Storyteller's
  readonly onRename: (name: string) => void
  readonly onLife?: () => void // none on a player's own grimoire, whose deaths are the Storyteller's
  readonly onGhostVote?: () => void
  // By day the Storyteller can put a player on the block, or take them off, with no vote counted.
  readonly onBlock?: () => void
  readonly blocked?: boolean
}) => {
  const menu = useRef<HTMLDivElement>(null)
  useBackCloses(true)
  const viewport = useViewport()
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(name)
  const editing = useRef(false)
  // Show a card turns the menu in place to the cards about this player, and focus follows.
  const [cards, setCards] = useState(false)
  const turned = useRef(false)
  const showLabel = useRef('')
  const placeRef = useRef(place)
  useLayoutEffect(() => {
    showLabel.current = t('board.show')
    placeRef.current = place
  })
  const saveName = () => {
    if (!editing.current) return
    editing.current = false
    setRenaming(false)
    const next = draft.trim()
    if (next && next !== name) onRename(next)
  }
  const reduced = useReducedMotion()
  useLayoutEffect(() => {
    if (!turned.current) { turned.current = true; return }
    // Turned, the focus goes to Back; turned back, to Show a card, where the user came from.
    const show = cards ? undefined : menu.current?.querySelector<HTMLElement>(`[role="button"][aria-label="${CSS.escape(showLabel.current)}"]`)
    ;(show ?? menu.current?.querySelector<HTMLElement>('[role="button"]'))?.focus({ preventScroll: true })
  }, [cards])
  // Placed from its measured size whenever the menu's items, bounds or anchor change, within the
  // part of the band the screen shows. Typing a rename does not resize the input row, so keystrokes
  // skip re-measuring. The cards turn it in place: shorter, it still fits where it was.
  const hasShow = !!onShowCard
  const hasReminder = !!onReminder
  const hasNominate = !!onNominate
  const hasExile = !!onCallExile
  const hasBlock = !!onBlock
  useLayoutEffect(() => {
    if (cards) return
    const element = menu.current
    const parent = element?.offsetParent
    if (!element || !(parent instanceof HTMLElement)) return
    const size = { width: element.offsetWidth, height: element.offsetHeight }
    const band = parent.getBoundingClientRect()
    const { left, top } = placeRef.current(size, {
      left: Math.max(0, viewport.left - band.left), top: Math.max(0, viewport.top - band.top),
      right: Math.min(band.width, viewport.left + viewport.width - band.left),
      bottom: Math.min(band.height, viewport.top + viewport.height - band.top),
    })
    element.style.left = `${left}px`
    element.style.top = `${top}px`
    const inside = (value: number, length: number) => Math.max(0, Math.min(length, value))
    element.style.transformOrigin = `${inside(anchor.x - left, size.width)}px ${inside(anchor.y - top, size.height)}px`
  }, [cards, viewport.left, viewport.top, viewport.width, viewport.height, width, anchor.x, anchor.y,
    name, dead, ghostVote, alignment, renaming, hasShow, hasReminder, hasNominate, hasExile, hasBlock, blocked, t])
  useLayoutEffect(() => {
    const element = menu.current
    element?.animate?.(reduced ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'scale(0.975)' }, { opacity: 1, transform: 'none' }],
    { duration: durationFor(motion.duration.mark, reduced, true), easing: motion.css.ease })
    // Keyboard focus moves into the menu and back to its seat when the menu closes from within.
    element?.querySelector<HTMLElement>('[role="button"]:not([aria-disabled="true"])')?.focus({ preventScroll: true })
    return () => {
      if (element?.contains(document.activeElement)) {
        document.querySelector<HTMLElement>(`[data-seat-context-target="${seatId}"] [role="button"]`)?.focus({ preventScroll: true })
      }
    }
    // Only the first paint arrives; later renders keep the menu still.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const outside = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element) || menu.current?.contains(target)) return
      // A tap on another token moves the menu there, so that token handles it.
      if (target.closest('[data-seat-context-target]')) return
      onClose()
    }
    const escape = (event: KeyboardEvent) => {
      // Marked as handled, since the menu may be gone before a later listener checks for it.
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); event.stopPropagation(); onClose() }
    }
    document.addEventListener('click', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('click', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [onClose])
  type Action = { label: string; icon: IconName; run: () => void }
  const actions: Action[] = [
    // First: You are, the card shown to every player on the first night, is then three taps.
    ...(onShowCard ? [{ label: t('board.show'), icon: 'show' as const, run: () => setCards(true) }] : []),
    ...(onReminder ? [{ label: t('board.addReminder'), icon: 'add' as const, run: onReminder }] : []),
    // By day the next most repeated, and the only way to a nomination.
    ...(onNominate ? [{ label: t('board.nominate'), icon: 'nominate' as const, run: onNominate }] : []),
    ...(onCallExile ? [{ label: t('board.callExile'), icon: 'nominate' as const, run: onCallExile }] : []),
    ...(onBlock ? [{ label: t(blocked ? 'board.takeOffBlock' : 'board.putOnBlock'), icon: 'skull' as const, run: onBlock }] : []),
  ]
  const edits: Action[] = [
    ...(onCharacter ? [{ label: t('board.changeCharacter'), icon: 'character' as const, run: onCharacter }] : []),
    ...(onAlignment ? [{ label: t(alignment === 'good' ? 'board.makeEvil' : 'board.makeGood'), icon: 'alignment' as const, run: onAlignment }] : []),
    ...(onSwapCharacters ? [{ label: t('board.swapCharacters'), icon: 'swap' as const, run: onSwapCharacters }] : []),
    ...(onMove ? [{ label: t('board.moveSeat'), icon: 'players' as const, run: onMove }] : []),
    ...(onLife ? [{ label: t(dead ? 'board.markAlive' : 'board.markDead'), icon: dead ? 'sun' as const : 'skull' as const, run: onLife }] : []),
    ...(dead && onGhostVote ? [{ label: t(ghostVote ? 'board.spendGhostVote' : 'board.restoreGhostVote'), icon: 'vote' as const, run: onGhostVote }] : []),
  ]
  const row = (item: Action) =>
    <MenuItem key={item.label} icon={item.icon} label={item.label} onPress={item.run} />

  return <div ref={menu} role="group" aria-label={name} data-layer data-seat-menu className={menuClass} style={{ ...menuFrame, position: 'absolute', width,
    maxHeight: Math.max(0, viewport.height - space.sm * 2), overflowY: 'auto', zIndex: 30 }}>
    {cards && onShowCard ? <>
      {row({ label: t('common.back'), icon: 'back', run: () => setCards(false) })}
      {row({ label: t('board.youAre'), icon: 'show', run: () => onShowCard('youAre') })}
      {row({ label: t('board.cardThisPlayerIs'), icon: 'show', run: () => onShowCard('thisPlayerIs') })}
    </> : <>
      {renaming ? <TextInput autoFocus selectTextOnFocus value={draft} onChangeText={setDraft}
        maxLength={80} accessibilityLabel={t('board.playerName')} returnKeyType="done"
        onBlur={saveName} onSubmitEditing={saveName}
        onKeyPress={event => {
          if (event.nativeEvent.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            editing.current = false
            setRenaming(false)
          }
        }}
        style={[type.text.strong, styles.nameInput]} />
        : <Pressable {...focusRingProps()} accessibilityRole="button" accessibilityLabel={t('board.renamePlayer')}
          onPress={() => { setDraft(name); editing.current = true; setRenaming(true) }}
          style={state => [menuStyles.row, isHovered(state) ? { backgroundColor: hoverWash.felt } : null]}>
          <Text numberOfLines={1} style={[type.text.strong, styles.heading]}>{name}</Text>
          <Icon name="edit" size={16} color={palette.parchmentShade} />
        </Pressable>}
      {actions.map(row)}
      {actions.length && edits.length ? <View style={menuStyles.rule} /> : null}
      {edits.map(row)}
      {/* Removal sits apart from the toggles above it, since it asks before it acts. */}
      {onRemove ? <>
        <View style={menuStyles.rule} />
        {row({ label: t('board.removeSeat'), icon: 'trash', run: onRemove })}
      </> : null}
    </>}
  </div>
}

const styles = StyleSheet.create({
  heading: { color: palette.parchmentShade, flexShrink: 1, fontSize: 14, lineHeight: 20 },
  nameInput: { color: palette.text, minWidth: 0, paddingHorizontal: space.xs, paddingVertical: space.xxs,
    borderBottomWidth: 1, borderBottomColor: palette.accent },
})
