// The app's menus, the board's More, Start day and seat menu and the script sheet's More on a
// phone, share a burgundy surface and compact rows that grow on touch screens.
import type { ComponentProps, CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Pressable, StyleSheet, Text } from 'react-native'

import { focusRingProps, isHovered } from './Button'
import { hasPopovers, openPopover } from './focus'
import { Icon } from './icons'
import type { IconName } from './icons'
import { durationFor } from './motion'
import { boardBlock, hoverWash, motion, palette, radius, shadows, space, touch, type } from './theme'

export const menuFrame: CSSProperties = { boxSizing: 'border-box', padding: space.xs, border: `1px solid ${String(boardBlock.borderColor)}`,
  borderRadius: radius.control, background: palette.masthead, color: palette.text, boxShadow: shadows.lifted }

// A toolbar menu grows to its longest label rather than wrap one, growing away from its anchored edge.
export const menuSurface = (minWidth: number): CSSProperties => ({ ...menuFrame, position: 'fixed', margin: 0, left: 'auto',
  width: 'max-content', minWidth, maxWidth: 'calc(100vw - 16px)', overflowY: 'auto' })

// A button shrink-wraps in a block, so rows are stretched to take a tap across the whole menu. They
// reach the touch target on a phone, a small tablet or a finger-driven screen, decided in CSS so the
// first render and the seat menu's measurement of itself already agree on it.
export const menuClass = 'board-menu'
const rowCss = `.${menuClass} > [role="button"], .${menuClass} > input { width: 100%; min-height: 32px; }
@media (max-width: 599.98px), (max-height: 599.98px), (pointer: coarse) {
  .${menuClass} > [role="button"], .${menuClass} > input { min-height: ${touch}px; }
}`

export const menuStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingVertical: space.xxs, borderRadius: radius.control },
  label: { ...type.text.body, fontSize: 14, lineHeight: 20, color: palette.text, flexShrink: 1 },
  rule: { height: 1, marginHorizontal: space.xs, marginVertical: space.xxs, backgroundColor: palette.line },
})

export const MenuItem = ({ icon, label, onPress, disabled = false, armed = false }: {
  readonly icon: IconName
  readonly label: string
  readonly onPress: () => void
  readonly disabled?: boolean | undefined
  readonly armed?: boolean // its mode is on, as Arrange the seats while arranging
}) => (
  <><style href="grimoire-menu-row" precedence="default">{rowCss}</style>
  <Pressable {...focusRingProps()} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{ disabled }} onPress={onPress}
    style={state => [menuStyles.row,
      isHovered(state) && !disabled ? { backgroundColor: hoverWash.felt } : null,
      { opacity: disabled ? motion.disabledOpacity : state.pressed ? motion.pressedOpacity : 1 }]}>
    <Icon name={icon} size={18} color={armed ? palette.accent : palette.text} />
    <Text style={menuStyles.label}>{label}</Text>
  </Pressable></>
)

// The menu itself. A popover draws over the whole page wherever it stands; without popovers it stands
// at the end of the page instead, or a scroller around it would shift it and rows would cover it.
export const Menu = (props: ComponentProps<'div'>) => {
  const menu = <div {...props} popover="auto" />
  return hasPopovers || typeof document === 'undefined' ? menu : createPortal(menu, document.body)
}

const announce = (popup: HTMLDivElement, newState: 'open' | 'closed') => popup.dispatchEvent(Object.assign(new Event('toggle'), { newState }))

// What the browser does for a popover, for one that has none: a tap outside or Escape closes it.
// Its own button is left to close it as a second press.
const showWithoutPopovers = (popup: HTMLDivElement, anchor: HTMLDivElement) => {
  popup.dataset.open = ''
  announce(popup, 'open')
  const watching = new AbortController()
  const options = { capture: true, signal: watching.signal }
  popup.addEventListener('toggle', () => watching.abort(), { once: true })
  document.addEventListener('pointerdown', ({ target }) => {
    if (!(target instanceof Node && (popup.contains(target) || anchor.contains(target)))) hidePopover(popup)
  }, options)
  // Closed once every listener has heard the key, so none under the menu takes it for its own.
  document.addEventListener('keydown', ({ key }) => { if (key === 'Escape') setTimeout(() => hidePopover(popup), 0) }, options)
}

export const hidePopover = (popup: HTMLDivElement | null) => {
  if (!popup) return
  if (hasPopovers) { popup.hidePopover(); return }
  if (popup.dataset.open === undefined) return
  delete popup.dataset.open
  announce(popup, 'closed')
}

// The menu whose own button was pressed while it was open. The browser closes a popover on a press
// outside it, its button included, before the click arrives, which would open it again.
let pressedOpen: HTMLDivElement | undefined

// Opens a menu against the edge of its control nearest the board's centre: below a
// toolbar button, above the status plaque. Both align to the control's right edge; a control at
// the left of its page, as the logo on a script being composed, takes the menu from its left edge.
// A menu that would not fit under its control on a short window rises over it, as far as the top
// edge, so every row shows without scrolling the menu.
export const togglePopover = (popup: HTMLDivElement | null, anchorElement: HTMLDivElement | null,
  { above = false, left = false, reduced }: { readonly above?: boolean; readonly left?: boolean; readonly reduced: boolean }) => {
  if (!popup || !anchorElement) return
  const second = pressedOpen === popup
  pressedOpen = undefined
  if (second || popup.matches(openPopover)) { hidePopover(popup); return }
  const anchor = anchorElement.getBoundingClientRect()
  popup.style.left = left ? `${Math.max(space.xs, anchor.left)}px` : 'auto'
  popup.style.right = left ? 'auto' : `${Math.max(space.xs, window.innerWidth - anchor.right)}px`
  popup.style.top = above ? 'auto' : `${anchor.bottom + space.xs}px`
  popup.style.bottom = above ? `${window.innerHeight - anchor.top + space.xs}px` : 'auto'
  popup.style.maxHeight = `${Math.max(touch, (above ? anchor.top : window.innerHeight - anchor.bottom) - 2 * space.xs)}px`
  if (hasPopovers) popup.showPopover()
  else showWithoutPopovers(popup, anchorElement)
  anchorElement.onpointerdown = () => { pressedOpen = popup.matches(openPopover) ? popup : undefined }
  const room = window.innerHeight - 2 * space.xs
  if (!above && popup.scrollHeight > popup.clientHeight) {
    popup.style.maxHeight = `${room}px`
    popup.style.top = `${Math.max(space.xs, window.innerHeight - space.xs - Math.min(room, popup.scrollHeight))}px`
  }
  const offset = above ? 'translateY(4px)' : 'translateY(-4px)'
  popup.animate?.(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: offset }, { opacity: 1, transform: 'none' }],
    { duration: durationFor(motion.duration.release, reduced, true), easing: motion.css.ease })
  popup.querySelector<HTMLButtonElement>('[role="button"]:not([aria-disabled="true"])')?.focus()
}
