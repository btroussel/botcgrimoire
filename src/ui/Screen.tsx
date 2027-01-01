// A single sheet from edge to edge. Only the text column has a maximum width.
// The navigation pages have room for the full landscape. Editors keep just the title bar.
import { useLayoutEffect } from 'react'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { usePhone } from './breakpoint'
import { IconButton } from './Button'
import { InkTexture } from './InkTexture'
import { PaperTexture } from './PaperTexture'
import { PageVelvet } from './Velvet'
import { Frieze } from './Frieze'
import { useViewport } from './Viewport'
import { gutter, layout, motion, palette, space, touch, type } from './theme'

export interface ScreenProps {
  readonly surface?: 'felt' | 'paper' | 'village'
  readonly title?: string
  readonly children: ReactNode
  readonly onBack?: () => void // draws the back arrow; the route decides where back goes
  readonly backLabel?: string // the arrow's accessibility label, from t('common.back')
  readonly right?: ReactNode // a corner control on the header's right: settings, print, share
  readonly scroll?: boolean // false for a screen that lays out its own scrolling
  readonly contentMax?: number
}

export const Screen = ({ title, children, onBack, backLabel, right, scroll = true, surface = 'felt', contentMax = layout.contentMax }: ScreenProps) => {
  const p = palette
  const insets = useSafeAreaInsets()
  const viewport = useViewport()
  const pad = usePhone() ? gutter.phone : gutter.tablet
  const paper = surface !== 'felt'
  const village = surface === 'village' && (!viewport.height || viewport.height >= 540)
  const hasHeader = title !== undefined || onBack !== undefined || right !== undefined
  const safe = { paddingLeft: insets.left, paddingRight: insets.right }
  const header = hasHeader ? (
    <View style={[safe, { paddingTop: insets.top, backgroundColor: palette.masthead }]}>
      <Frieze full={village} actions={!!right} />
      <InkTexture />
      <View style={[styles.header, { maxWidth: contentMax, paddingHorizontal: space.sm }, village && styles.skyline]}>
        {onBack ? <IconButton icon="back" label={backLabel ?? ''} onPress={onBack} /> : null}
        <Text accessibilityRole={title ? 'header' : undefined} style={[village ? type.display.page : type.display.title,
          styles.title, { marginLeft: onBack ? 0 : space.sm }]} numberOfLines={village ? 2 : 1}>
          {title ?? ''}
        </Text>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  ) : null
  // Non-scrolling sheets own their row gutters and footer.
  const inset = paper && !scroll ? 0 : pad
  const content = (
    <View style={[styles.content, scroll ? styles.scrollContent : styles.fill, {
      maxWidth: contentMax, paddingHorizontal: inset, paddingBottom: insets.bottom + inset,
      paddingTop: hasHeader ? (paper ? inset : space.sm) : insets.top + inset,
    }]}>
      {children}
    </View>
  )
  return (
    <PageEnter>
      <View style={[styles.root, { maxHeight: viewport.height || undefined, top: viewport.top, backgroundColor: paper ? p.parchment : p.felt }]}>
        {paper ? <PaperTexture page /> : <PageVelvet />}
        {header}
        <View style={[styles.fill, safe]}>
          {scroll ? (
            <ScrollView style={styles.fill} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
              {content}
            </ScrollView>
          ) : content}
        </View>
      </View>
    </PageEnter>
  )
}

// Fade the paper and its header together over the felt. A header fading over bare paper
// flashes light behind the phone's status icons. CSS runs on the static export too.
// The export's controls do nothing until React hydrates them, and a tap then is lost: hydration
// runs inside it and the measured layout moves the control from under the finger. So they look
// disabled and take no taps until the root is marked, while the text keeps its full strength.
const enterCss = `
.grimoire-screen { animation: grimoire-screen-in ${motion.duration.mark}ms ${motion.css.ease} backwards; }
@keyframes grimoire-screen-in { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .grimoire-screen { animation-duration: ${motion.duration.fade}ms; } }
@media print { .grimoire-screen { animation: none; } }
#root:not([data-hydrated]) .grimoire-screen :is(a, button, label, [role="button"]) {
  opacity: ${motion.disabledOpacity} !important; pointer-events: none !important;
}
`
const pageFrame = { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0 } as const

// The fade for a page that lays itself out, as the board does: a flex column that fills its parent.
// Each route draws it inside its own Suspense boundary, which React hydrates after the layouts
// around it, so its effect is the moment the page has handlers. The mark lasts the visit; as a
// layout effect it also lands before a page drawn without an export first paints.
export const PageEnter = ({ children }: { readonly children: ReactNode }) => {
  useLayoutEffect(() => { document.getElementById('root')?.setAttribute('data-hydrated', '') }, [])
  return <>
    <style href="grimoire-screen" precedence="default">{enterCss}</style>
    <div className="grimoire-screen" style={pageFrame}>{children}</div>
  </>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  scroll: { flexGrow: 1 },
  scrollContent: { flexGrow: 1, flexShrink: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touch,
    paddingVertical: space.sm,
    width: '100%',
    maxWidth: layout.contentMax,
    alignSelf: 'center',
  },
  skyline: { paddingTop: space.lg, paddingBottom: space.xxl * 2, minHeight: 140 },
  title: { flex: 1, color: palette.text },
  right: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  content: {
    gap: space.md,
    width: '100%',
    maxWidth: layout.contentMax,
    alignSelf: 'center',
  },
})
