// The art alone: a character's icon on whatever sits behind it, no disc, no shadow, no ring.
// One rule: the tint is the side the viewer is meant to see and nothing else says it, so this
// piece draws the file iconArt.ts picks for that side. Whoever places it draws the rest.
import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'

import type { Team } from '../content'
import { asCharacterId, character, homebrewVersion, subscribeHomebrew } from '../content'
import { characterArt } from '../content/generated/art'
import { evilCopiesVersion, subscribeEvilCopies } from './evilCopies'
import type { IconImage, IconTint } from './iconArt'
import { artFor } from './iconArt'
import { durationFor, useReducedMotion } from './motion'
import { motion, tokenMaterial } from './theme'

export interface CharacterIconProps {
  readonly id: string // a character id; an id the content does not know draws its team's generic icon
  readonly size: number

  readonly tint?: IconTint // own when omitted
  readonly team?: Team // the fallback icon and the own tint; read from the content record when omitted
  readonly sideless?: boolean // the art with its colour taken out, where the side must not show
  readonly lazy?: boolean // long on-screen lists only; board tokens and printed sheets load eagerly
  readonly style?: StyleProp<ViewStyle>
}

const subscribeNothing = () => () => {}
const zero = () => 0

// A saved homebrew character can change its image under the same id, so the registry is read here.
// Bundled official characters never come from homebrew or generated evil tints, so they skip both.
export const useHomebrew = (skip = false): number =>
  useSyncExternalStore(skip ? subscribeNothing : subscribeHomebrew, skip ? zero : homebrewVersion, zero)

// An evil copy that becomes ready redraws whoever asked for it.
export const useEvilCopies = (skip = false): number =>
  useSyncExternalStore(skip ? subscribeNothing : subscribeEvilCopies, skip ? zero : evilCopiesVersion, zero)

export const CharacterIcon = memo(function CharacterIcon({ id, size, tint = 'own', team, sideless = false, lazy = false, style }: CharacterIconProps) {
  const bundled = id in characterArt
  useHomebrew(bundled)
  useEvilCopies(bundled)
  const resolvedTeam = team ?? character(asCharacterId(id)).team
  const source = artFor(id, resolvedTeam, tint)
  const reduced = useReducedMotion()
  // The same character turning to its other side keeps the old art on top and fades it out, so the
  // change is seen; a different character just replaces the art, so lists never flicker.
  const [drawn, setDrawn] = useState({ id, source })
  const [leaving, setLeaving] = useState<IconImage | undefined>(undefined)
  if (drawn.id !== id || drawn.source !== source) {
    setLeaving(drawn.id === id ? drawn.source : undefined)
    setDrawn({ id, source })
  }
  const leavingImage = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const image = leavingImage.current
    if (!image) return
    const run = image.animate([{ opacity: 1 }, { opacity: 0 }],
      // An even curve: the house ease is nearly done in a third of the time, which reads as a snap here.
      { duration: durationFor(motion.duration.tint, reduced, true), easing: 'ease-in-out', fill: 'forwards' })
    run.onfinish = () => setLeaving(undefined)
    return () => run.cancel()
  }, [leaving, reduced])
  const box = { display: 'block', width: size, height: size, objectFit: 'contain', ...(sideless ? { filter: tokenMaterial.sideless } : {}) } as const
  return (
    <View style={[{ width: size, height: size }, null, style]} accessible={false}>
      {/* A browser image needs no loading state or background-image copy. Its box stays fixed while it decodes. */}
      {source !== undefined ? (
        <img src={source.uri} width={size} height={size} alt="" draggable={false} loading={lazy ? 'lazy' : 'eager'} decoding={lazy ? 'async' : 'sync'} style={box} />
      ) : null}
      {leaving !== undefined && leaving !== source ? (
        <img ref={leavingImage} src={leaving.uri} width={size} height={size} alt="" draggable={false} style={{ ...box, position: 'absolute', top: 0, left: 0 }} />
      ) : null}
    </View>
  )
})
