import type { RefObject } from 'react'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { CharacterId } from '../../content'
import { communityArt } from '../../content/generated/art'
import { countUse } from '../../store'
import { focusStyle, IconButton, isFocused, isHovered } from '../../ui/Button'
import { useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { InkTexture } from '../../ui/InkTexture'
import { PaperTexture } from '../../ui/PaperTexture'
import { PageEnter } from '../../ui/Screen'
import { Village } from '../../ui/Village'
import { Token } from '../../ui/Token'
import { useLayoutViewport } from '../../ui/Viewport'
import { focusRing, font, hoverWash, motion, palette, radius, shadows, space, touch, type, velvetPanel } from '../../ui/theme'
import { About } from './About'
import { JoinTown } from './JoinTown'
import { NewsSheet } from './News'
import { useHome } from './useHome'

// The fan's own measures; a short window draws it smaller rather than pushing the actions off.
const fan = { width: 250, height: 194 }

export const HomeScreen = () => {
  const home = useHome()
  const { t } = home
  // The static export has no window, so the first render must draw the regular layout the export
  // drew, or hydration fails; the size is read once the page is live.
  const { width, height: windowHeight } = useLayoutViewport()
  const insets = useSafeAreaInsets()
  const height = windowHeight - insets.top - insets.bottom
  const measured = width > 0
  // On its side the phone gives each half to one column. The smallest windows still
  // reserve room for the main actions, with no second line under the navigation labels.
  const beside = width >= 900 || (width > windowHeight && width >= 520 && height < 600)
  const narrow = measured && (width < 360 || (beside && width < 720))
  const join = !measured || height >= (home.current ? (beside ? 382 : 578) : (beside ? 344 : 530))
  const badge = !measured || height >= (beside ? 554 : 702)
  const compact = measured && height < (beside ? 595 : width < 380 ? 822 : 775)
  const cramped = measured && height < (beside ? 470 : 640)
  // A translation or a long game name can take another line. Measure the space left by
  // the actions so that only the fan shrinks, and never its tap targets.
  const [skyHeight, setSkyHeight] = useState(0)
  const fanScale = Math.min(1.38, width / (beside ? 965 : 460), skyHeight / fan.height)
  // The deal waits for the fan's art to decode, so on a first visit the tokens never fly in as
  // empty discs with their art arriving mid-flight. A failed image still lets the deal start.
  // It also waits for the saved games, which decide the fan's size on a short window.
  const visit = home.artwork?.visit
  const ready = home.ready
  const artwork = useRef<HTMLDivElement>(null)
  const [dealt, setDealt] = useState<number>()
  useEffect(() => {
    if (visit === undefined || !ready) return
    let live = true
    const images = [...(artwork.current?.querySelectorAll('img') ?? [])]
    void Promise.all(images.map(image => image.decode().catch(() => {}))).then(() => { if (live) setDealt(visit) })
    return () => { live = false }
  }, [visit, ready])
  const about = useRef<HTMLDialogElement>(null)
  const openAbout = useCallback(() => { countUse('home.about'); about.current?.showModal() }, [])
  // The prompt waits for the saved games, so a device that has played never sees it, and for
  // the deal, so it never lands on the tokens mid-flight. Followed or dismissed, it is gone for
  // the visit; the button beside the badge still opens the card.
  const [nudge, setNudge] = useState(true)
  const nudging = nudge && home.newcomer && ready && dealt !== undefined
  const followNudge = useCallback(() => { setNudge(false); countUse('home.about'); about.current?.showModal() }, [])
  const dismissNudge = useCallback(() => setNudge(false), [])
  const newGame = <HeroButton label={t('common.newGame')} onPress={home.newGame} quiet={home.current !== undefined}
    narrow={narrow || cramped} dense={cramped} />
  return (
    <PageEnter>
      <style>{entranceCss}</style>
      <div className={beside ? 'home-cover side-by-side' : 'home-cover'}>
        <div className="home-identity">
          <div className="home-sky">
            <Village cover />
            <View style={styles.art} onLayout={event => setSkyHeight(event.nativeEvent.layout.height)}>
              {home.artwork && <HomeFan characters={home.artwork.characters} visit={home.artwork.visit} dealt={dealt === visit}
                scale={fanScale} artworkRef={artwork} />}
            </View>
          </div>
          <InkTexture />
          <View style={[styles.name, cramped && styles.nameTight]}>
            <Text accessibilityRole="header" style={[styles.title, (width < 760 || compact) && styles.compactTitle, narrow && styles.tightTitle,
              cramped && styles.crampedTitle]}>{t('common.appName')}</Text>
            {!cramped && (
              <svg aria-hidden width="184" height="18" viewBox="-92 -9 184 18" fill={palette.accent}>
                <path d="M-91 0L-25-.85-19 0-25 .85ZM91 0L25-.85 19 0 25 .85Z" />
                <path d="M-14-2.5L-12 0l-2 2.5-2-2.5ZM14-2.5L16 0l-2 2.5-2-2.5Z" />
                <path d="M1-7A7.2 7.2 0 1 0 7 3.5 6.5 6.5 0 0 1 1-7ZM5-6Q5-3 8-3 5-3 5 0 5-3 2-3 5-3 5-6Z" />
              </svg>
            )}
          </View>
        </div>
        <div className="home-paper">
          <PaperTexture page />
          {/* The actions wait for the saved games, so the next action is never New game for a moment
              and then Resume under a finger. They hold their place meanwhile and rise in once known. */}
          <div className={home.ready ? 'home-actions home-rise' : 'home-actions'} style={{
            gap: cramped ? 4 : compact ? 8 : 14, visibility: home.ready ? 'visible' : 'hidden',
          }}>
            {home.current ? <HeroButton label={t('common.resumeGame')} detail={home.current.detail}
              accessibilityLabel={`${t('common.resumeGame')}, ${home.current.a11y}`} onPress={home.resume} narrow={narrow || cramped} dense={cramped} /> : newGame}
            {home.current ? newGame : null}
            <View>
              {join ? <NavItem icon="village" title={t('town.joinTitle')} hint={t('town.joinHint')} onPress={home.joinTown} compact={compact} dense={cramped} divided dialog /> : null}
              <NavItem icon="scroll" title={t('common.scripts')} hint={t('common.scriptsHint')} onPress={home.openScripts} compact={compact} dense={cramped} divided />
              <NavItem icon="archive" title={t('common.history')} onPress={home.openHistory} compact={compact} dense={cramped} divided />
              <NavItem icon="settings" title={t('common.settings')} onPress={home.openSettings} compact={compact} dense={cramped} />
            </View>
            {/* A first visit can read what the app is from the badge's row, so Home grows no taller. */}
            {badge ? <View style={styles.badgeRow}>
              <Rule top />
              <Image source={communityArt['ccc-parchment']} style={styles.badge} resizeMode="contain"
                accessibilityRole="image" accessibilityLabel={t('common.unofficial')} />
              {/* The card says what the app is, to anyone. Someone who has played can also say how it
                  went, and the card keeps only its glyph so the row still fits a phone. Where the row
                  has no room at all, the feedback is still in Settings. */}
              <BadgeButton icon="info" label={t('home.about')} onPress={openAbout} iconOnly={narrow || !home.newcomer} dialog />
              {home.newcomer ? null : <BadgeButton icon="mail" label={t('common.feedback')} onPress={home.openFeedback} iconOnly={narrow} />}
            </View> : null}
          </div>
        </div>
      </div>
      {/* Not on the export's first render, which has no address to read. */}
      <JoinTown visible={measured && home.joining} t={t} onJoin={home.enterTown} onClose={home.closeJoin} />
      {nudging ? <Nudge label={t('home.nudge')} closeLabel={t('common.close')} onFollow={followNudge} onDismiss={dismissNudge} beside={beside} /> : null}
      {/* Out of the column, so it costs Home no height at any size. A first visit's prompt takes
          the top of the screen for itself. */}
      {measured && ready && !(nudge && home.newcomer) ? <div className={beside ? 'home-news home-news-beside' : 'home-news'}>
        <NewsChip label={t('home.news')} onPress={home.openNews} />
      </div> : null}
      <NewsSheet visible={home.newsOpen} t={t} locale={home.locale} onClose={home.closeNews} />
      <About t={t} dialog={about} />
    </PageEnter>
  )
}

interface HomeFanProps {
  readonly characters: readonly CharacterId[]
  readonly visit: number
  readonly dealt: boolean
  readonly scale: number
  readonly artworkRef: RefObject<HTMLDivElement | null>
}

// Home stays mounted behind the board and hears every edit there; the tokens are the costly
// part, so they draw again only when the fan itself changes.
const HomeFan = memo(function HomeFan({ characters, visit, dealt, scale, artworkRef }: HomeFanProps) {
  return (
    <View aria-hidden pointerEvents="none" style={{ width: fan.width * scale, height: fan.height * scale }}>
      <div key={visit} ref={artworkRef} className={dealt ? 'home-artwork home-dealt' : 'home-artwork'} style={{ transform: `scale(${scale})` }}>
        {characters.map((character, index) => (
          <div key={character} className={`home-token home-token-${index}`}>
            <Token character={character} size={index === 2 ? 151 : 122} />
          </div>
        ))}
      </div>
    </View>
  )
})

interface HeroButtonProps {
  readonly label: string
  readonly onPress: () => void
  readonly detail?: string
  readonly accessibilityLabel?: string
  readonly quiet?: boolean
  readonly narrow?: boolean // a smaller label and no chevron in a narrow column
  readonly dense?: boolean // the shortest windows: down to the touch target
}

// The play triangle always starts or resumes play. A plus opens a second game.
const HeroButton = memo(function HeroButton({ label, onPress, detail, accessibilityLabel, quiet, narrow, dense }: HeroButtonProps) {
  const focusVisible = useFocusVisible()
  const ink = quiet ? palette.wine : palette.text
  const centered = !quiet && !detail
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}
    style={state => [styles.hero, quiet && styles.heroQuiet, dense && styles.heroDense, centered && styles.heroCentered,
      { backgroundColor: quiet ? (isHovered(state) ? hoverWash.paper : 'transparent') : palette.wine,
        opacity: state.pressed ? motion.pressedOpacity : !quiet && isHovered(state) ? 0.9 : 1 },
      focusStyle(palette, isFocused(state) && focusVisible, 'paper'),
    ]}>
    {!quiet && <InkTexture stamp radius={radius.control} />}
    <View style={!centered && styles.heroIcon}><Icon name={quiet ? 'add' : 'play'} color={ink} size={quiet || dense ? 26 : 28} /></View>
    <View style={centered ? styles.heroLabel : styles.heroText}>
      <Text style={[quiet || narrow || detail ? type.display.title : type.display.page, { color: ink }, centered && styles.centeredTitle]}>{label}</Text>
      {detail ? <Text style={[type.text.small, { color: palette.text }]} numberOfLines={dense ? 1 : 2}>{detail}</Text> : null}
    </View>
    {quiet && !narrow ? <Icon name="chevronRight" color={ink} size={19} /> : null}
  </Pressable>
})

interface NavItemProps {
  readonly icon: IconName
  readonly title: string
  readonly hint?: string
  readonly onPress: () => void
  readonly divided?: boolean
  readonly compact?: boolean // the title alone, where height is short
  readonly dense?: boolean // the shortest windows: down to the touch target
  readonly dialog?: boolean // opens a window over Home rather than another screen
}

const NavItem = memo(function NavItem({ icon, title, hint, onPress, divided, compact, dense, dialog }: NavItemProps) {
  const p = palette
  const focusVisible = useFocusVisible()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-haspopup={dialog ? 'dialog' : undefined}
      onPress={onPress}
      style={(state) => [
        styles.navItem,
        hint && styles.navItemHint,
        compact && styles.navItemCompact,
        dense && styles.navItemDense,
        { backgroundColor: isHovered(state) ? hoverWash.paper : 'transparent', opacity: state.pressed ? motion.pressedOpacity : 1 },
        // Drawn inside the row, since the shared surface clips anything outside it.
        isFocused(state) && focusVisible ? [focusStyle(p, true, 'paper'), { outlineOffset: -(focusRing.width + focusRing.offset) }] : null,
      ]}
    >
      {divided && <Rule />}
      <View style={styles.heroIcon}><Icon name={icon} color={p.wine} size={compact ? 27 : 32} /></View>
      <View style={styles.navText}>
        <Text style={[type.display.title, { color: p.ink }]}>{title}</Text>
        {compact || !hint ? null : <Text style={[type.text.detail, { color: p.inkMuted }]}>{hint}</Text>}
      </View>
      <Icon name="chevronRight" color={p.inkMuted} size={19} />
    </Pressable>
  )
})

const Rule = ({ top = false }: { readonly top?: boolean }) => (
  <svg aria-hidden width="100%" height="2" viewBox="0 0 360 2" preserveAspectRatio="none"
    style={{ position: 'absolute', left: 0, [top ? 'top' : 'bottom']: 0, pointerEvents: 'none' }}>
    <path d="M0 1 71 .45 218 .7 329 .46 360 1 299 1.23 134 1.55 26 1.34Z" fill={palette.fieldEdge} />
  </svg>
)

interface BadgeButtonProps {
  readonly icon: IconName
  readonly label: string
  readonly onPress: () => void
  readonly iconOnly: boolean // the narrowest phones keep the glyph, so the row still fits beside the badge
  readonly dialog?: boolean // opens a dialog rather than another screen
}

const BadgeButton = memo(function BadgeButton({ icon, label, onPress, iconOnly, dialog }: BadgeButtonProps) {
  const focusVisible = useFocusVisible()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-haspopup={dialog ? 'dialog' : undefined} onPress={onPress}
      style={(state) => [styles.about, { backgroundColor: isHovered(state) ? hoverWash.paper : 'transparent', opacity: state.pressed ? motion.pressedOpacity : 1 },
        focusStyle(palette, isFocused(state) && focusVisible, 'paper')]}>
      <Icon name={icon} color={palette.wine} size={21} />
      {iconOnly ? null : <Text style={[type.text.small, { color: palette.inkMuted }]}>{label}</Text>}
    </Pressable>
  )
})

// Above the decorative fan, clear of the actions.
const NewsChip = memo(function NewsChip({ label, onPress }: { readonly label: string; readonly onPress: () => void }) {
  const focusVisible = useFocusVisible()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-haspopup="dialog" onPress={onPress}
      style={(state) => [styles.newsChip, { backgroundColor: isHovered(state) ? velvetPanel.backgroundColor : 'transparent', opacity: state.pressed ? motion.pressedOpacity : 1 },
        focusStyle(palette, isFocused(state) && focusVisible)]}>
      <Icon name="news" color={palette.text} size={20} />
      <Text style={[type.text.small, { color: palette.text }]}>{label}</Text>
    </Pressable>
  )
})

interface NudgeProps {
  readonly label: string
  readonly closeLabel: string
  readonly onFollow: () => void
  readonly onDismiss: () => void
  readonly beside: boolean // over the fan's column, clear of the actions beside it
}

// A first visit's prompt, at the top of the screen over the decorative fan, so it covers no control.
const Nudge = memo(function Nudge({ label, closeLabel, onFollow, onDismiss, beside }: NudgeProps) {
  const focusVisible = useFocusVisible()
  return (
    <div className={beside ? 'home-nudge home-nudge-beside' : 'home-nudge'}>
      <View style={[styles.nudge, { borderColor: velvetPanel.borderColor }]}>
        <InkTexture radius={touch / 2} />
        <Pressable accessibilityRole="button" aria-haspopup="dialog" onPress={onFollow}
          style={(state) => [styles.nudgeFollow, { backgroundColor: isHovered(state) ? hoverWash.felt : 'transparent', opacity: state.pressed ? motion.pressedOpacity : 1 },
            focusStyle(palette, isFocused(state) && focusVisible)]}>
          <Icon name="info" color={palette.text} size={20} />
          <Text style={[type.text.small, styles.nudgeLabel]}>{label}</Text>
        </Pressable>
        <IconButton icon="close" label={closeLabel} onPress={onDismiss} surface="felt" />
      </View>
    </div>
  )
})

const styles = StyleSheet.create({
  art: { zIndex: 1, flex: 1, alignSelf: 'stretch', justifyContent: 'flex-end', alignItems: 'center' },
  title: { fontFamily: font.display.semibold, fontSize: 58, lineHeight: 62, textAlign: 'center', color: palette.text,
    textShadowColor: `${palette.accent}99`, textShadowOffset: { width: 0, height: 1.5 }, textShadowRadius: 0 },
  compactTitle: { fontSize: 50, lineHeight: 54 },
  tightTitle: { fontSize: 42, lineHeight: 46 },
  crampedTitle: { fontSize: 36, lineHeight: 40 },
  name: { alignItems: 'center', gap: space.xxs, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.lg },
  nameTight: { paddingVertical: space.sm },
  hero: { width: '100%', minHeight: 64, flexDirection: 'row', alignItems: 'center',
    gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: radius.control },
  heroCentered: { justifyContent: 'center' },
  heroLabel: { flexShrink: 1 },
  centeredTitle: { textAlign: 'center' },
  heroQuiet: { minHeight: touch, paddingVertical: space.xs },
  heroDense: { minHeight: touch, paddingVertical: space.xs, paddingHorizontal: space.sm, gap: space.sm },
  heroIcon: { width: 40, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  heroText: { flex: 1, minWidth: 0, gap: space.xxs },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.md,
    paddingRight: space.xs, paddingVertical: space.sm, minHeight: 72 },
  navItemHint: { minHeight: 82 },
  navItemCompact: { minHeight: 52 },
  navItemDense: { minHeight: touch, paddingVertical: space.xxs, paddingLeft: space.sm, gap: space.sm },
  navText: { flex: 1, minWidth: 0, gap: space.xxs },
  newsChip: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.sm, paddingRight: space.md, borderRadius: radius.control },
  // As wide as the column, its contents centred, so a crowded row squeezes the badge instead of
  // growing past the column's edges.
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, paddingTop: space.sm },
  // A long word beside it, such as Norwegian's Tilbakemelding on a 360-point phone, shrinks the
  // badge a little rather than the buttons, which keep their touch size and whole words.
  badge: { width: 110, height: 43, flexShrink: 1, minWidth: 80, mixBlendMode: 'multiply' },
  about: { minHeight: touch, minWidth: touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.sm, borderRadius: radius.control },
  nudge: { flexDirection: 'row', alignItems: 'center', maxWidth: 420, flexShrink: 1, minWidth: 0, borderRadius: touch / 2, borderWidth: 1, backgroundColor: palette.felt, boxShadow: shadows.card },
  nudgeFollow: { flexShrink: 1, minWidth: 0, minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: space.xs, borderRadius: touch / 2 },
  nudgeLabel: { flexShrink: 1, minWidth: 0, color: palette.text },
})

// The two side tokens open out from behind the front one. The actions never wait on the art.
const fanTime = motion.duration.deal + 2 * motion.duration.dealStagger
const entranceCss = `
.home-cover { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: auto; background: ${palette.felt}; }
.home-identity { container-type: inline-size; position: relative; display: flex; flex-direction: column; flex: 1; min-height: 0; min-width: 0; align-items: center; justify-content: center; }
.home-sky {
  display: flex; position: relative; width: 100%; box-sizing: border-box; flex: 1; min-height: 0; justify-content: center; align-items: flex-end;
  padding-top: calc(57px + env(safe-area-inset-top));
}
.home-sky .home-village {
  height: min(100% + 24px, 68cqw, 480px);
  mask-image: linear-gradient(transparent, black 13%);
}
.home-paper { position: relative; display: flex; flex-shrink: 0; justify-content: center; background: ${palette.parchment}; }
.home-actions {
  box-sizing: border-box; display: flex; flex-direction: column; position: relative; width: 100%; max-width: 500px;
  padding: clamp(8px,2vh,20px) max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) 16px;
}
.home-cover.side-by-side { flex-direction: row; }
.side-by-side .home-paper { flex: 1 0 50%; min-width: 0; align-items: safe center; }
.side-by-side .home-actions { padding-top: max(8px,env(safe-area-inset-top)); padding-bottom: max(8px, env(safe-area-inset-bottom)); }
.side-by-side .home-identity { flex: 1 0 50%; }
.side-by-side .home-sky { max-height: min(28vw, 360px); }
.side-by-side .home-sky .home-village { mask-image: linear-gradient(transparent,black 22%); }

.home-artwork { position: relative; flex: none; width: ${fan.width}px; height: ${fan.height}px; transform-origin: top left; }
.home-artwork:not(.home-dealt) { visibility: hidden; }
.home-token { position: absolute; transform: rotate(var(--angle)); animation: home-token-deal ${motion.duration.deal}ms ${motion.css.travel} backwards paused; }
.home-dealt .home-token { animation-play-state: running; }
.home-token-0 { left: 0; top: 9px; --offset: 32px; --angle: -15deg; }
.home-token-1 { right: 0; top: 0; --offset: -32px; --angle: 16deg; animation-delay: ${motion.duration.dealStagger}ms; }
.home-token-2 { left: 49px; top: 44px; --offset: 0px; --angle: -3deg; animation-delay: ${2 * motion.duration.dealStagger}ms; }
.home-rise { animation: home-rise ${motion.duration.sheetIn}ms ${motion.css.ease} backwards; }
@keyframes home-token-deal {
  from { opacity: 0; transform: translate(var(--offset), 16px) rotate(0deg) scale(.94); }
  to { opacity: 1; transform: translate(0, 0) rotate(var(--angle)) scale(1); }
}
@keyframes home-rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
/* The first visit's prompt drops in once the tokens have landed. */
.home-nudge {
  position: absolute; top: calc(env(safe-area-inset-top) + ${space.sm}px); left: 0; right: 0; z-index: 2;
  display: flex; justify-content: center; padding: 0 ${space.sm}px; pointer-events: none;
  animation: home-nudge-in ${motion.duration.sheetIn}ms ${motion.css.ease} ${fanTime}ms backwards;
}
.home-nudge > * { pointer-events: auto; min-width: 0; flex-shrink: 1; }
.home-nudge-beside { right: 50%; padding-left: max(8px,env(safe-area-inset-left)); }
@keyframes home-nudge-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
@keyframes home-fade { from { opacity: 0; } to { opacity: 1; } }
/* Centre the bell over the tokens, including in the two-column layout. */
.home-news {
  position: absolute; top: calc(env(safe-area-inset-top) + 4px); left: 50%; transform: translateX(-50%); z-index: 2; width: max-content;
  animation: home-fade ${motion.duration.fade}ms linear backwards;
}
.home-news-beside { left: 25%; }
@media (prefers-reduced-motion: reduce) {
  .home-token { animation: none; }
  .home-rise, .home-nudge { animation: home-fade ${motion.duration.fade}ms linear backwards; }
}
`
