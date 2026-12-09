import { memo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Translate } from '../../content'
import { EdgeButton } from '../../ui/EdgeButton'
import type { IconName } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { hairline, palette, radius, shadows, space } from '../../ui/theme'
import { MenuItem, menuClass, menuStyles, menuSurface, togglePopover } from '../../ui/popover'

export const BoardToolbar = memo(function BoardToolbar({ t, arranging, arrangeDisabled, onShow, onArrange,
  onLoose, looseDisabled, onHistory, historyDisabled, onShareTown, sharing = false, over = false, onReveal, revealed = false, onEnd, onHome, arrange }: {
  readonly t: Translate
  readonly arranging: boolean
  // While the seats are arranged their controls take the corner: the turns, Back to the circle
  // once a seat is laid out, and Done in brass, the one way out. Nothing sits on the ring.
  readonly arrange?: {
    readonly onTurn: ((direction: 'clockwise' | 'counterclockwise') => void) | undefined
    readonly onBackToCircle: (() => void) | undefined
    readonly onDone: () => void
    readonly size?: ReactNode // the token size, on a board on its side, whose foot holds seats
  }
  readonly arrangeDisabled: boolean
  readonly onShow: () => void
  readonly onArrange: () => void
  readonly onLoose: () => void
  readonly looseDisabled: boolean
  readonly onHistory: () => void
  readonly historyDisabled: boolean // nothing is recorded yet
  readonly onShareTown?: (() => void) | undefined // opens the window that puts the town on other screens
  readonly sharing?: boolean // the town is shared now
  readonly over?: boolean // a finished game: More alone, holding only what the table is shown
  readonly onReveal?: () => void
  readonly revealed?: boolean // the grimoire is already turned up
  readonly onEnd: () => void
  readonly onHome: () => void
}) {
  const trigger = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const reduced = useReducedMotion()
  const choose = (action: () => void) => {
    menu.current?.hidePopover()
    trigger.current?.querySelector<HTMLButtonElement>('[role="button"]')?.focus()
    action()
  }
  const item = ({ icon, label, action, disabled = false, armed = false }: {
    icon: IconName; label: string; action: () => void; disabled?: boolean; armed?: boolean }) =>
    <MenuItem icon={icon} label={label} onPress={() => choose(action)} disabled={disabled} armed={armed} />
  return <>
    {arranging && arrange ? <View nativeID="arrange-tools" style={styles.edge}>
      {arrange.onTurn ? <>
        <EdgeButton icon="turnLeft" label={t('board.turnCounterclockwise')} onPress={() => arrange.onTurn?.('counterclockwise')} />
        <EdgeButton icon="turnRight" label={t('board.turnClockwise')} onPress={() => arrange.onTurn?.('clockwise')} />
      </> : null}
      {arrange.onBackToCircle ? <EdgeButton icon="circle" label={t('board.backToCircle')} onPress={arrange.onBackToCircle} /> : null}
      {arrange.size ? <>
        {arrange.onTurn || arrange.onBackToCircle ? <View style={styles.rule} /> : null}
        {arrange.size}
      </> : null}
      {arrange.onTurn || arrange.onBackToCircle || arrange.size ? <View style={styles.rule} /> : null}
      <EdgeButton icon="check" label={t('common.done')} onPress={arrange.onDone} brass />
    </View> : <View style={styles.edge}>
      {over ? null : <EdgeButton icon="show" label={t('board.show')} onPress={onShow} />}
      <div ref={trigger}>
        <EdgeButton icon="more" label={t('common.more')} onPress={() => togglePopover(menu.current, trigger.current, { reduced })} expanded={menuOpen} armed={arranging} />
      </div>
    </View>}
    <div ref={menu} popover="auto" aria-label={t('common.more')}
      onToggle={(event) => setMenuOpen(event.newState === 'open')} className={menuClass} style={menuSurface(176)}>
      {over ? <>
        {onShareTown ? item({ icon: 'share', label: t('town.share'), action: onShareTown, armed: sharing }) : null}
        {onReveal ? item({ icon: 'show', label: t('board.revealAll'), action: onReveal, disabled: revealed }) : null}
      </> : <>
        {item({ icon: 'addSeat', label: t('board.arrangeSeats'), action: onArrange, disabled: arrangeDisabled, armed: arranging })}
        {item({ icon: 'add', label: t('board.looseTitle'), action: onLoose, disabled: looseDisabled })}
        {item({ icon: 'history', label: t('common.history'), action: onHistory, disabled: historyDisabled })}
        {/* Opened once a game, so it stays out of the edge. */}
        {onShareTown ? item({ icon: 'share', label: t('town.share'), action: onShareTown, armed: sharing }) : null}
        {/* Leaving the game sits apart from the tools for the board. */}
        <View style={menuStyles.rule} />
        {/* The pennant that marks a game's end on the replay's timeline. */}
        {item({ icon: 'flag', label: t('board.endGame'), action: onEnd })}
        {item({ icon: 'home', label: t('common.home'), action: onHome })}
      </>}
    </div>
  </>
})
const styles = StyleSheet.create({
  rule: { width: hairline, alignSelf: 'stretch', marginVertical: space.xs, marginHorizontal: space.xxs, backgroundColor: palette.inkMuted },
  edge: { flexDirection: 'row', alignItems: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
})
