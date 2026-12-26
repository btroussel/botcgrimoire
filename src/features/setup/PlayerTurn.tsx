// The screens of a draw a player holds: the bag and their token, and the cover shown while the device
// changes hands.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import type { TextInputInstance, ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { character } from '../../content'
import { tokenArt } from '../../content/generated/art'
import type { useStore } from '../../store'
import { useBackStep } from '../../ui/back'
import { Button, focusRingProps } from '../../ui/Button'
import { artFor } from '../../ui/iconArt'
import { Enter } from '../../ui/Enter'
import { domElement } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { preloadImage } from '../../ui/preloadArt'
import { Screen } from '../../ui/Screen'
import { motion, palette, radius, space, tabular, touch, type } from '../../ui/theme'
import { Token } from '../../ui/Token'
import { TokenBack } from './TokenBack'
import { TokenFlip } from './TokenFlip'
import { useLayoutViewport, useViewport } from '../../ui/Viewport'
import type { DrawPlayer } from './draw'
import { BagPreview, Spread } from './Spread'
import type { Lift } from './Spread'

// Back where it must do nothing.
export const stay = () => {}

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
    <View style={[styles.scene, wide && styles.wideScene, !!tokens && height < 680 && styles.compact]}>
      {tokens !== undefined ? <BagPreview size={Math.max(136, bagSize)} count={tokens} />
        : <TokenBack size={wide ? Math.max(120, Math.min(200, height - 160)) : 200} />}
      <View style={[styles.details, wide && styles.wideDetails]}>{children}</View>
    </View>
  </Enter>
}

// The player picks a token from the face-down bag: it rises from its place to full size and turns
// over. One who hid theirs and still holds the device can turn it up again.
export const Player = ({ player, title, t, onName, onNext, onBack, bag }: {
  readonly player: DrawPlayer
  readonly title: string
  readonly t: ReturnType<typeof useStore>['t']
  readonly onName: (name: string) => void
  readonly onNext: () => void
  readonly onBack: () => void
  readonly bag: {
    readonly free: readonly boolean[]
    readonly nextName: string | undefined
    readonly shake: boolean
    readonly onTake: (at: number) => boolean
  }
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
  const room = Math.max(270, size, bagSize)
  const [draft, setDraft] = useState(player.name)
  const savedName = useRef(player.name)
  const [revealed, setRevealed] = useState(false)
  const [settled, setSettled] = useState(false)
  const [drawn, setDrawn] = useState<{ readonly at: number; readonly from: Lift }>()
  const [pulling, setPulling] = useState(false)
  const [hasMotion, setHasMotion] = useState(false)
  const onMotion = useCallback(() => setHasMotion(true), [])
  const reduced = useReducedMotion()
  const turning = useRef(false)
  const input = useRef<TextInputInstance>(null)
  const token = useRef<ViewInstance>(null)
  const face = 'character' in player ? player : undefined
  const choosing = !face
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
  useBackStep(back)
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

  const name = <View style={styles.nameField}>
    <TextInput ref={input} value={draft} onChangeText={setDraft} accessibilityLabel={t('setup.drawName')}
      placeholder={t('setup.defaultSeat', { n: player.number })} placeholderTextColor={palette.muted}
      autoComplete="off" autoCapitalize="words" returnKeyType="done" selectTextOnFocus
      onFocus={() => setEditing(true)}
      onBlur={() => { setEditing(false); saveName() }}
      onSubmitEditing={() => { saveName(); input.current?.blur(); if (!revealed) domElement(token.current)?.focus() }}
      style={[type.display.title, styles.center, styles.input, editing && styles.editing]} />
    <View pointerEvents="none" accessible={false} style={styles.editIcon}>
      <Icon name="edit" size={18} color={palette.accent} />
    </View>
    <div aria-hidden style={{ height: 1, background: 'linear-gradient(90deg, transparent, #ffdb9266 26%, #ffdb92ad 50%, #ffdb9266 74%, transparent)' }} />
  </View>
  const pass = bag.nextName ? t('setup.drawNext', { name: bag.nextName }) : t('setup.drawFinish')
  const covered = !!face && !revealed

  return <Screen title={title} onBack={back} backLabel={t(revealed ? 'setup.drawHide' : 'setup.drawReturn')}
    right={<Text style={[type.text.strong, tabular, styles.sequence, { color: palette.muted }]}>{t('setup.ofCount', { have: player.number, of: player.total })}</Text>}
    contentMax={800}>
    <Enter>
      <View style={[styles.scene, wide && styles.wideScene, height < 660 && styles.compact]}>
        {wide ? null : name}
        <View style={{ width: room, height: room, alignItems: 'center', justifyContent: 'center' }}>
          {choosing || drawn ? <Spread room={room} free={bag.free} t={t} onTake={take} onPull={setPulling} onMotion={bag.shake ? onMotion : undefined}
            {...(drawn ? { taken: drawn.at } : {})} /> : null}
          {!choosing ? <Pressable {...focusRingProps()} ref={token} accessibilityRole={revealed ? 'image' : 'button'} accessibilityLabel={settled && face ? `${face.roleName}. ${face.ability}` : t('setup.drawReveal')}
            disabled={revealed} onPress={reveal} style={{ borderRadius: size / 2 }}>
            <TokenFlip size={size} revealed={revealed} onSettled={didSettle} {...(drawn ? { from: drawn.from } : {})}>
              {face ? <Token size={size} character={face.character} alignment={face.alignment} name={face.roleName} ability={face.ability} printName markers={false} /> : null}
            </TokenFlip>
          </Pressable> : null}
        </View>
        <View style={[styles.details, wide && styles.wideDetails]}>
          {wide ? name : null}
          <div style={{ display: 'grid', alignItems: 'center' }}>
            <TurnAction visible={choosing}>
              <View style={styles.instructions}>
                <div style={{ display: 'grid', alignItems: 'center', textAlign: 'center' }}>
                  <TurnAction visible={choosing && !pulling}>
                    <Text style={[type.text.body, { color: palette.text }]}>{t(reduced ? 'setup.drawHint' : 'setup.drawPull')}</Text>
                  </TurnAction>
                  <TurnAction visible={choosing && pulling}>
                    <Text style={[type.text.strong, { color: palette.accent }]}>{t('setup.drawRelease')}</Text>
                  </TurnAction>
                </div>
                {!reduced && bag.free.filter(Boolean).length + (face ? 1 : 0) > 1 ?
                  <TurnAction visible={choosing && !pulling && hasMotion}>
                    <Text style={[type.text.small, styles.center, { color: palette.muted }]}>{t('setup.drawShakeHint')}</Text>
                  </TurnAction> : null}
              </View>
            </TurnAction>
            <TurnAction visible={settled || covered}>
              {covered ? <Button label={t('setup.drawReveal')} icon="show" variant="primary" onPress={reveal} /> :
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

const styles = StyleSheet.create({
  scene: { flex: 1, flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: space.xl, paddingVertical: space.lg },
  wideScene: { flexDirection: 'row', gap: space.xxl, paddingVertical: space.sm },
  details: { width: '100%', maxWidth: 360, flexShrink: 1, gap: space.lg },
  compact: { gap: space.md, paddingVertical: space.sm },
  editing: { backgroundColor: '#18051266', outlineColor: palette.accent, outlineWidth: 2, outlineStyle: 'solid' },
  instructions: { alignItems: 'center', gap: space.xs, minHeight: touch, justifyContent: 'center' },
  wideDetails: { width: 'auto', flexBasis: 0, flexGrow: 1 },
  center: { textAlign: 'center' },
  sequence: { paddingHorizontal: space.sm },
  nameField: { position: 'relative', width: '100%', maxWidth: 280, alignSelf: 'center' },
  input: { minHeight: touch + space.sm, color: palette.text, backgroundColor: 'transparent', fontSize: 34, lineHeight: 40, borderRadius: radius.control, paddingHorizontal: touch, paddingVertical: space.sm },
  editIcon: { position: 'absolute', right: space.md, top: 0, bottom: 0, justifyContent: 'center' },
})
