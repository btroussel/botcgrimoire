// Phase controls float over the board only while the Storyteller needs them, and step aside
// entirely while the ring answers a pick or holds the voting controls.
import { createContext, memo, useContext, useEffect } from 'react'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useBackCloses } from './back'
import { IconButton } from './Button'
import { domElement, layerAbove } from './focus'
import { usePresence } from './motion'
import { Frieze } from './Frieze'
import { PaperTexture } from './PaperTexture'
import { hairline, headerSurface, palette, radius, scrim, shadows, space, type } from './theme'

export interface BoardPanels {
  readonly setup: ReactNode
  readonly night: ReactNode
  readonly day: ReactNode
  readonly over: ReactNode
}

export interface PanelProps {
  readonly title: string
  readonly status?: string
  readonly footer?: ReactNode
  readonly children: ReactNode
}

export const PanelVisibilityContext = createContext<{
  readonly open: boolean
  readonly onClose: () => void
  readonly closeLabel: string
} | null>(null)

// What the board offers a phase's window besides its own controls: the setup window shares the
// town from where the game starts, so the players can sit before the tokens are dealt.
export const PanelActionsContext = createContext<{
  readonly shareTown?: (() => void) | undefined
  readonly sharing: boolean // the town is shared now
  readonly chooseBluffs?: (() => void) | undefined // opens the Demon's bluffs, as the tray does
} | null>(null)

// Dealing changes the panel's buttons and height in the same update that closes it.
// Keep the outgoing rows for the fade, then let the hidden panel update as usual.
const PanelContents = memo(function PanelContents({ children }: { readonly closing: boolean; readonly children: ReactNode }) {
  return <>{children}</>
}, (_, next) => next.closing)

export const Panel = ({ title, status, children, footer }: PanelProps) => {
  const visibility = useContext(PanelVisibilityContext)
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const open = visibility?.open ?? true
  const margin = width < 600 ? space.md : space.xl
  const { mounted, windowRef, surface, backdrop } = usePresence(open)
  // Only a window that can close takes Back, as only it hears Escape.
  useBackCloses(open && !!visibility)
  useEffect(() => {
    if (!open) return
    const element = domElement(windowRef.current)
    if (!element) return
    const previous = document.activeElement
    const controls = () => Array.from(element.querySelectorAll<HTMLElement>('button, input, textarea, select, [tabindex]'))
      .filter(control => control.tabIndex >= 0 && !control.hasAttribute('disabled') && control.getClientRects().length > 0)
    controls()[0]?.focus()
    const containTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || Array.from(document.querySelectorAll('[aria-modal="true"]')).some(modal => modal !== element)) return
      const choices = controls()
      const first = choices[0]
      const last = choices.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', containTab)
    return () => {
      document.removeEventListener('keydown', containTab)
      if (previous instanceof HTMLElement && element.contains(document.activeElement)) previous.focus()
    }
  }, [open, windowRef])
  useEffect(() => {
    if (!open || !visibility) return
    const closeOnEscape = (event: KeyboardEvent) => {
      // A picker or confirmation above this window owns its own Escape handling.
      if (event.key === 'Escape' && !event.defaultPrevented && !layerAbove(domElement(windowRef.current))) visibility.onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [open, visibility, windowRef])
  return (
    <View style={[open ? styles.passThrough : styles.inert,
      styles.layer,
      { paddingLeft: insets.left + margin, paddingRight: insets.right + margin,
        paddingTop: insets.top + margin, paddingBottom: insets.bottom + margin },
      !mounted && styles.hidden,
    ]}>
      <div {...backdrop} onClick={visibility?.onClose} style={{ backgroundColor: scrim.sheet }} />
      <View ref={windowRef} {...surface} role={open ? 'dialog' : undefined} accessibilityLabel={title} accessibilityViewIsModal={open} style={[
        styles.panel,
        { width: Math.max(0, Math.min(440, width - insets.left - insets.right - margin * 2)),
          maxHeight: Math.max(120, height - insets.top - insets.bottom - margin * 2) },
      ]}>
        <PanelContents closing={!open && mounted}>
          {mounted ? <PaperTexture radius={radius.sheet} /> : null}
          <View style={[styles.header, headerSurface]}>
            {mounted ? <Frieze /> : null}
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={[type.display.title, styles.light]}>{title}</Text>
              {status ? <Text style={[type.text.small, styles.muted]}>{status}</Text> : null}
            </View>
            {visibility ? (
              <IconButton icon="close" label={visibility.closeLabel} onPress={visibility.onClose} />
            ) : null}
          </View>
          {/* Keep timers and transient feature state mounted when the controls are closed. */}
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}
            contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{mounted ? <PaperTexture /> : null}{footer}</View> : null}
        </PanelContents>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 30, alignItems: 'center', justifyContent: 'center' },
  panel: {
    flexShrink: 1,
    backgroundColor: palette.parchment, borderRadius: radius.sheet,
    borderWidth: hairline, borderColor: palette.masthead, boxShadow: shadows.sheet,
    overflow: 'hidden',
  },
  hidden: { display: 'none' },
  // box-none needs a child rule, which only a compiled style carries; inline it becomes none.
  passThrough: { pointerEvents: 'box-none' },
  inert: { pointerEvents: 'none' },
  // The sheets' header inset, corner and gutters, since both are windows over the same board.
  header: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingLeft: space.lg, paddingRight: space.sm, paddingVertical: space.sm },
  heading: { flex: 1, minWidth: 0, gap: space.xxs },
  light: { color: palette.text },
  muted: { color: palette.parchmentShade },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  body: { padding: space.lg, gap: space.md },
  footer: { flexShrink: 0, padding: space.lg, backgroundColor: palette.parchment, borderTopWidth: hairline, borderTopColor: palette.parchmentShade },
})
