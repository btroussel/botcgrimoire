// Which file a character's icon is on a side, apart from drawing it: the good or the evil file, the
// single file for a Fabled or Loric, and the team's generic icon when a character has no art of
// its own. A homebrew character's embedded image counts as its own art, and a good one with no
// evil icon is drawn evil through a made copy (evilTint.ts).
import type { Alignment, HomebrewArt, Team } from '../content'
import { homebrewArt, homebrewOf, teamSide } from '../content'
import type { CharacterArt } from '../content/generated/art'
import { characterArt } from '../content/generated/art'
import { evilCopy } from './evilCopies'

// `own` is the side the character's team plays.
export type IconTint = Alignment | 'own'

export interface IconImage {
  readonly uri: string
}

const ownArt = (id: string): CharacterArt | HomebrewArt | undefined => {
  const bundled = characterArt[id]
  if (bundled) return bundled
  const h = homebrewOf(id)
  return h ? homebrewArt(h) : undefined
}

// A good homebrew character's own icon when it has no evil one: the image an evil copy is made of.
const goodOnly = (id: string): IconImage | undefined => {
  if (characterArt[id]) return undefined
  const h = homebrewOf(id)
  if (!h || teamSide(h.team) !== 'good') return undefined
  const art = homebrewArt(h)
  return art && !art.evil ? (art.good ?? art.single) : undefined
}

// The file to draw, or nothing when even the team has no generic icon (it always has one today).
// An evil copy still being made draws the good icon until it is ready.
export const artFor = (id: string, team: Team, tint: IconTint): IconImage | undefined => {
  const art = ownArt(id) ?? characterArt[team]
  if (!art) return undefined
  const side = tint === 'own' ? teamSide(team) : tint
  if (side === undefined) return art.single ?? art.good ?? art.evil
  if (side === 'evil') {
    const good = goodOnly(id)
    if (good) return evilCopy(good.uri) ?? good
  }
  return side === 'good' ? (art.good ?? art.single ?? art.evil) : (art.evil ?? art.single ?? art.good)
}

