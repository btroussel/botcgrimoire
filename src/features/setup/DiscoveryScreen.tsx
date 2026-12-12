import { useIsFocused, useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import type { TextInputInstance, ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { character } from '../../content'
import { tokenArt } from '../../content/generated/art'
import type { GameId } from '../../store'
import { useStore } from '../../store'
import { Button, focusStyle, isFocused } from '../../ui/Button'
import { artFor } from '../../ui/iconArt'
import { Enter } from '../../ui/Enter'
import { domElement, useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { preloadImage } from '../../ui/preloadArt'
import { Screen } from '../../ui/Screen'
import { motion, palette, radius, space, tabular, touch, type } from '../../ui/theme'
import { Token } from '../../ui/Token'
import { useWakeLock } from '../../ui/wakeLock'
import { TokenBack } from './TokenBack'
import { TokenFlip } from './TokenFlip'
import { useLayoutViewport, useViewport } from '../../ui/Viewport'
import { canDiscover, discoveryName, discoveryPlayer } from './discovery'
import type { DiscoveryPlayer } from './discovery'
import { BagPreview, Spread } from './Spread'
import type { Lift } from './Spread'

export const DiscoveryScreen = ({ id, cursor }: { readonly id: string; readonly cursor: string }) => {
  const store = useStore()
  const router = useRouter()
  const focused = useIsFocused()
  const [missing, setMissing] = useState(false)
  const [returning, setReturning] = useState(false)
  const open = store.session?.game.id === id
  const { open: openGame, t } = store
  useEffect(() => {
    if (open || !focused) return
    let active = true
    void openGame(id as GameId).then(found => { if (active) setMissing(!found) })
    return () => { active = false }
  }, [id, open, focused, openGame])

  const leave = () => router.setParams({ discovery: '' })
  const header = { title: t('setup.discovery'), contentMax: 800 }
  const board = open ? store.board : undefined
  const permitted = board && store.session?.lookingAt === undefined && canDiscover(board)
  useWakeLock(focused && !!permitted)
  const player = permitted ? discoveryPlayer(board, cursor, store.settings.locale) : undefined

  // Only the Storyteller holds the device here, so this is the one screen with a way straight back.
  if (permitted && cursor === 'ready') return <Screen {...header} onBack={leave} backLabel={t('setup.discoveryBack')}>
    <Handoff key="ready">
      <Text accessibilityRole="header" style={[type.display.title, styles.center, { color: palette.text }]}>{t('setup.discoveryReady')}</Text>
      <Text style={[type.text.body, styles.center, { color: palette.text }]}>{t('setup.discoveryIntro')}</Text>
      <Button label={t('setup.discoveryStart', { name: board.seats[0]!.name })} variant="primary" onPress={() => router.setParams({ discovery: board.seats[0]!.id })} />
    </Handoff>
  </Screen>

  // A player may still hold the device, so the grimoire opens only from the button that warns them.
  if (permitted && (returning || cursor === 'done')) return <Screen {...header}>
    <Handoff key="return">
      <Text accessibilityRole="header" style={[type.display.title, styles.center, { color: palette.text }]}>{t(cursor === 'done' ? 'setup.discoveryComplete' : 'setup.discoveryReturn')}</Text>
      <Text style={[type.text.body, styles.center, { color: palette.text }]}>{t('setup.discoveryReturnHelp')}</Text>
      <Button label={t('setup.manualOpen')} onPress={leave} variant="primary" />
      {returning && player ? <Button label={t('setup.discoveryResume')} onPress={() => setReturning(false)} variant="text" /> : null}
    </Handoff>
  </Screen>

  if (!player) return <Screen {...header}>
    <Handoff key="unavailable">
      <Text style={[type.display.title, styles.center, { color: palette.text }]}>{
        missing ? t('board.missing') : !board ? t('common.loading') : t('setup.discoveryUnavailable')
      }</Text>
      <Button label={t('setup.discoveryBack')} onPress={leave} variant="primary" />
    </Handoff>
  </Screen>

  // A changed identity remounts covered; an ordinary rename preserves the current turn.
  return <Player key={`${player.id}:${player.character}:${player.alignment}:${store.settings.locale}`} player={player}
    title={t('setup.discovery')} t={t} onBack={() => setReturning(true)}
    onName={draft => { const event = discoveryName(player.id, player.name, draft); if (event) store.append(event) }}
    onNext={() => router.setParams({ discovery: player.next ?? 'done' })} />
}

// A phone on its side has no room for the token above the name, so the two sit side by side.
// The page decides: the keyboard shrinks only the visible view, and must not turn a portrait
// phone sideways. The window stands in until the page is first measured.
const useWide = () => {
  const window = useWindowDimensions()
  const page = useLayoutViewport()
  const width = page.width || window.width
  const height = page.height || window.height
  return { wide: width > height && height < 560, width, height }
}

// Above the name field's bottom edge, a portrait turn holds the header, the page and scene
// padding, the gap under the token and the field itself.
const aboveName = 180

export const Handoff = ({ children, tokens }: { readonly children: ReactNode; readonly tokens?: number }) => {
  const { wide, width, height } = useWide()
  const bagSize = wide ? Math.min(height - 104, width * 0.4) : Math.min(width - 48, height - 340, 380)
  return <Enter>
    <View style={[styles.scene, wide && styles.wideScene]}>
      {tokens !== undefined ? <BagPreview size={Math.max(136, bagSize)} count={tokens} />
        : <TokenBack size={wide ? Math.max(120, Math.min(200, height - 160)) : 200} />}
      <View style={[styles.details, wide && styles.wideDetails]}>{children}</View>
    </View>
  </Enter>
}

// A turn shows a player's token. In a draw the player has none yet, and picks one from the
// face-down bag first: it rises from its place to full size and turns over.
type Identity = Pick<DiscoveryPlayer, 'character' | 'alignment' | 'roleName' | 'ability'>
export type Turn = Omit<DiscoveryPlayer, keyof Identity> & (Identity | { readonly character?: undefined })

export const Player = ({ player, title, t, onName, onNext, onBack, bag }: {
  readonly player: Turn
  readonly title: string
  readonly t: ReturnType<typeof useStore>['t']
  readonly onName: (name: string) => void
  readonly onNext: () => void
  readonly onBack: () => void
  readonly bag?: { readonly free: readonly boolean[]; readonly nextName: string | undefined; readonly onTake: (at: number) => boolean }
}) => {
  const { wide, width, height } = useWide()
  const visible = useViewport().height
  const insets = useSafeAreaInsets()
  const [editing, setEditing] = useState(false)
  const upright = Math.min(360, width - 64, Math.max(280, height - 280))
  // While the name is typed, the token and the bag shrink to stay whole above the field and the
  // keyboard, and no further: a tablet has room for both, and a field that moves under the finger
  // as it is tapped loses the tap. They return to size on blur, before a reveal begins, so a turn
  // never resizes mid-flip.
  const fits = editing && visible > 0 ? visible - insets.top - aboveName : Infinity
  const size = wide ? Math.max(160, Math.min(360, height - 136, (width - 96) / 2)) : Math.max(120, Math.min(upright, fits))
  // Keep twenty tokens tappable even if a short screen must scroll to the last control.
  const available = width - insets.left - insets.right - 32
  const bagSize = wide ? Math.min((available - 24) * 0.55, height - 108)
    : Math.min(available, height - insets.top - insets.bottom - (height < 660 ? 270 : 318), 540, fits)
  const room = bag ? Math.max(270, size, bagSize) : size
  const [draft, setDraft] = useState(player.name)
  const savedName = useRef(player.name)
  const [revealed, setRevealed] = useState(false)
  const [settled, setSettled] = useState(false)
  const [drawn, setDrawn] = useState<{ readonly at: number; readonly from: Lift }>()
  const [pulling, setPulling] = useState(false)
  const mix = useRef<() => void>(null)
  const reduced = useReducedMotion()
  const turning = useRef(false)
  const input = useRef<TextInputInstance>(null)
  const token = useRef<ViewInstance>(null)
  const focusVisible = useFocusVisible()
  const face = player.character !== undefined ? player : undefined
  const choosing = !!bag && !face
  const cover = useCallback(() => { turning.current = false; setRevealed(false); setSettled(false); setDrawn(undefined); setPulling(false) }, [])
  const didSettle = useCallback(() => { turning.current = false; setSettled(true); setDrawn(undefined) }, [])

  const shown = face?.character
  const alignment = face?.alignment
  useEffect(() => {
    // Keep both layers decoded for the flip, without mounting the private face.
    if (!shown || !alignment) return
    const source = artFor(shown, character(shown).team, alignment)
    if (source) void preloadImage(source.uri)
    if (tokenArt.character_bg) void preloadImage(tokenArt.character_bg.uri)
  }, [shown, alignment])

  useEffect(() => {
    const hide = () => cover()
    const visibility = () => { if (document.hidden) hide() }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); hide() } }
    document.addEventListener('visibilitychange', visibility)
    // TextInput stops bubbling key events, including Escape while editing a name.
    document.addEventListener('keydown', escape, true)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', hide)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('keydown', escape, true)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', hide)
    }
  }, [cover])

  const saveName = () => {
    const name = draft.trim() || savedName.current
    setDraft(name)
    // Blur and the next-player action can both finish the same edit.
    if (name === savedName.current) return
    savedName.current = name
    onName(name)
  }
  const reveal = () => {
    if (revealed || turning.current || !face) return
    saveName()
    input.current?.blur()
    Keyboard.dismiss()
    turning.current = true
    setSettled(false)
    setRevealed(true)
  }
  const next = () => {
    if (!settled) return
    saveName()
    input.current?.blur()
    Keyboard.dismiss()
    cover()
    onNext()
  }
  const back = () => {
    saveName()
    if (revealed) { cover(); return }
    input.current?.blur()
    Keyboard.dismiss()
    onBack()
  }
  const take = (at: number, from: Lift) => {
    if (turning.current || !choosing) return
    saveName()
    input.current?.blur()
    Keyboard.dismiss()
    if (!bag.onTake(at)) return
    turning.current = true
    setDrawn({ at, from })
    setRevealed(true)
  }

  const name = <View style={[styles.nameField, bag && styles.drawName]}>
    <TextInput ref={input} value={draft} onChangeText={setDraft} accessibilityLabel={t('setup.discoveryName')}
      placeholder={t('setup.defaultSeat', { n: player.number })} placeholderTextColor={bag ? palette.muted : palette.inkMuted}
      autoComplete="off" autoCapitalize="words" returnKeyType="done" selectTextOnFocus
      onFocus={() => setEditing(true)}
      onBlur={() => { setEditing(false); saveName() }}
      onSubmitEditing={() => { saveName(); input.current?.blur(); if (!revealed) domElement(token.current)?.focus() }}
      style={[type.display.title, styles.center, styles.input, bag && styles.drawInput, bag && editing && styles.editing]} />
    <View pointerEvents="none" accessible={false} style={styles.editIcon}>
      <Icon name="edit" size={18} color={bag ? palette.accent : palette.inkMuted} />
    </View>
    {bag ? <div aria-hidden style={{ height: 1, background: 'linear-gradient(90deg, transparent, #ffdb9266 26%, #ffdb92ad 50%, #ffdb9266 74%, transparent)' }} /> : null}
  </View>
  const pass = bag?.nextName ? t('setup.drawNext', { name: bag.nextName }) : t(player.next ? 'setup.discoveryNext' : 'setup.discoveryFinish')
  const covered = !!bag && !!face && !revealed

  return <Screen title={title} onBack={back} backLabel={t(revealed ? 'setup.discoveryHide' : 'setup.discoveryReturn')}
    right={<Text style={[bag ? type.text.strong : type.text.small, tabular, styles.sequence, { color: palette.muted }]}>{t('setup.ofCount', { have: player.number, of: player.total })}</Text>}
    contentMax={800}>
    <Enter>
      <View style={[styles.scene, wide && styles.wideScene, bag && height < 660 && styles.compact]}>
        {bag && !wide ? name : null}
        <View style={{ width: room, height: room, alignItems: 'center', justifyContent: 'center' }}>
          {bag && (choosing || drawn) ? <Spread room={room} free={bag.free} t={t} onTake={take} onPull={setPulling} mix={mix}
            {...(drawn ? { taken: drawn.at } : {})} /> : null}
          {bag && revealed ? <Halo size={size} /> : null}
          {!choosing ? <Pressable ref={token} accessibilityRole={revealed ? 'image' : 'button'} accessibilityLabel={settled && face ? `${face.roleName}. ${face.ability}` : t('setup.discoveryReveal')}
            disabled={revealed} onPress={reveal} style={state => [{ borderRadius: size / 2 }, focusStyle(palette, isFocused(state) && focusVisible)]}>
            <TokenFlip size={size} revealed={revealed} onSettled={didSettle} {...(drawn ? { from: drawn.from } : {})}>
              {face ? <Token size={size} character={face.character} alignment={face.alignment} name={face.roleName} ability={face.ability} printName markers={false} /> : null}
            </TokenFlip>
          </Pressable> : null}
        </View>
        <View style={[styles.details, !bag && styles.playerDetails, wide && styles.wideDetails]}>
          {!bag || wide ? name : null}
          <div style={{ display: 'grid', alignItems: 'center' }}>
            {bag ? <TurnAction visible={choosing}>
              <View style={styles.instructions}>
                <div style={{ display: 'grid', alignItems: 'center', textAlign: 'center' }}>
                  <TurnAction visible={choosing && !pulling}>
                    <Text style={[type.text.body, { color: palette.text }]}>{t(reduced ? 'setup.drawHint' : 'setup.drawPull')}</Text>
                  </TurnAction>
                  <TurnAction visible={choosing && pulling}>
                    <Text style={[type.text.strong, { color: palette.accent }]}>{t('setup.drawRelease')}</Text>
                  </TurnAction>
                </div>
                {bag.free.filter(Boolean).length + (face ? 1 : 0) > 1 ?
                  <Button label={t('setup.drawMix')} icon="shuffle" onPress={() => mix.current?.()} /> : null}
              </View>
            </TurnAction> : null}
            <TurnAction visible={settled || covered}>
              {covered ? <Button label={t('setup.discoveryReveal')} icon="show" variant="primary" onPress={reveal} /> :
                <Button label={pass} variant="primary" onPress={next} disabled={!settled} />}
            </TurnAction>
          </div>
        </View>
      </View>
    </Enter>
  </Screen>
}

// Size the cell to the tallest translation so the bag stays under the finger when the hint changes.
const TurnAction = ({ visible, children }: { readonly visible: boolean; readonly children: ReactNode }) => (
  <div aria-hidden={!visible} inert={!visible} style={{ gridArea: '1 / 1', visibility: visible ? 'visible' : 'hidden',
    opacity: visible ? 1 : 0, transition: `opacity ${motion.duration.fade}ms` }}>
    {children}
  </div>
)

// The engraved ticks on the back carry out onto the velvet as the token turns.
const Halo = ({ size }: { readonly size: number }) => (
  <Enter from="reveal" pointerEvents="none" style={{ position: 'absolute', width: size, height: size }}>
    <svg aria-hidden viewBox="-100 -100 200 200" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
      <circle r="106" fill="none" stroke="#ffe0a2" strokeWidth=".5" strokeOpacity=".56" />
      {Array.from({ length: 48 }, (_, n) =>
        <path key={n} transform={`rotate(${n * 7.5})`} fill="#ffda91" opacity={n % 4 ? .45 : .9}
          d={n % 4 ? 'M0 108 .5 111 0 113 -.5 111Z' : 'M0 102Q.4 109 3 110 0.6 111 0 118Q-.6 111 -3 110Q-.4 109 0 102'} />)}
    </svg>
  </Enter>
)

const styles = StyleSheet.create({
  scene: { flex: 1, flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: space.xl, paddingVertical: space.lg },
  wideScene: { flexDirection: 'row', gap: space.xxl, paddingVertical: space.sm },
  details: { width: '100%', maxWidth: 360, flexShrink: 1, gap: space.lg },
  compact: { gap: space.md, paddingVertical: space.sm },
  drawName: { maxWidth: 280, alignSelf: 'center' },
  drawInput: { backgroundColor: 'transparent', color: palette.text, fontSize: 34, lineHeight: 40 },
  editing: { backgroundColor: '#18051266', outlineColor: palette.accent, outlineWidth: 2, outlineStyle: 'solid' },
  instructions: { alignItems: 'center', gap: space.lg, minHeight: 82, justifyContent: 'center' },
  playerDetails: { minHeight: 112, maxWidth: 320 },
  wideDetails: { width: 'auto', flexBasis: 0, flexGrow: 1 },
  center: { textAlign: 'center' },
  sequence: { paddingHorizontal: space.sm },
  nameField: { position: 'relative', width: '100%' },
  input: { minHeight: touch + space.sm, color: palette.ink, backgroundColor: palette.parchment, borderRadius: radius.control, paddingHorizontal: touch, paddingVertical: space.sm },
  editIcon: { position: 'absolute', right: space.md, top: 0, bottom: 0, justifyContent: 'center' },
})
