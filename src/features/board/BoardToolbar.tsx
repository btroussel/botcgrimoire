import { memo, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Translate } from '../../content'
import { EdgeButton } from '../../ui/EdgeButton'
import type { IconName } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { hairline, palette, radius, shadows, space } from '../../ui/theme'
import { freeKey, letter } from '../../ui/keys'
import { MenuItem, menuClass, menuStyles, menuSurface, togglePopover } from '../../ui/popover'
import { boardKeys } from './shortcuts'

export const BoardToolbar = memo(function BoardToolbar({ t, arranging, arrangeDisabled, onShow, onShortcuts, onArrange,
  onLoose, looseDisabled, onHistory, historyDisabled, onShareTown, sharing = false, over = false, onReveal, revealed = false, onEnd, onHome }: {
  readonly t: Translate
  readonly arranging: boolean
  readonly arrangeDisabled: boolean
  readonly onShow: () => void
  readonly onShortcuts?: () => void // the keyboard's help, offered where there is a mouse or trackpad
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
  // M opens More and puts the focus on its first item, so the arrows and Enter go on from there.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (letter(event) !== boardKeys.more || !freeKey(event)) return
      event.preventDefault()
      togglePopover(menu.current, trigger.current, { reduced })
      menu.current?.querySelector<HTMLElement>('[role="button"]:not([disabled]):not([aria-disabled="true"])')?.focus()
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [reduced])
  // A keyboard comes with a mouse or a trackpad far more often than with a touch screen alone,
  // and a phone's menu has no room for an item it cannot use.
  const [keyboard] = useState(() => globalThis.matchMedia?.('(any-pointer: fine)').matches === true)
  const choose = (action: () => void) => {
    menu.current?.hidePopover()
    trigger.current?.querySelector<HTMLButtonElement>('[role="button"]')?.focus()
    action()
  }
  const item = ({ icon, label, action, disabled = false, armed = false }: {
    icon: IconName; label: string; action: () => void; disabled?: boolean; armed?: boolean }) =>
    <MenuItem icon={icon} label={label} onPress={() => choose(action)} disabled={disabled} armed={armed} />
  return <>
    <View style={styles.edge}>
      {over ? null : <EdgeButton icon="show" label={t('board.show')} onPress={onShow} />}
      <div ref={trigger}>
        <EdgeButton icon="more" label={t('common.more')} onPress={() => togglePopover(menu.current, trigger.current, { reduced })} expanded={menuOpen} armed={arranging} />
      </div>
    </View>
    <div ref={menu} popover="auto" role="group" aria-label={t('common.more')}
      onToggle={(event) => setMenuOpen(event.newState === 'open')} className={menuClass} style={menuSurface(176)}>
      {over ? <>
        {onShareTown ? item({ icon: 'share', label: t('town.share'), action: onShareTown, armed: sharing }) : null}
        {onReveal ? item({ icon: 'show', label: t('board.revealAll'), action: onReveal, disabled: revealed }) : null}
      </> : <>
        {item({ icon: 'addSeat', label: t('board.arrangeSeats'), action: onArrange, disabled: arrangeDisabled, armed: arranging })}
        {item({ icon: 'add', label: t('board.looseTitle'), action: onLoose, disabled: looseDisabled })}
        {item({ icon: 'history', label: t('common.history'), action: onHistory, disabled: historyDisabled })}
        {onShortcuts && keyboard ? item({ icon: 'letters', label: t('board.shortcutsTitle'), action: onShortcuts }) : null}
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
  edge: { flexDirection: 'row', alignItems: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
})
