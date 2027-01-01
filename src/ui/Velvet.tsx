import { createContext, memo, useContext } from 'react'
import type { CSSProperties } from 'react'
import { StyleSheet, View } from 'react-native'

import type { BoardColour } from '../content'
import type { ArtSource } from './Art'
import { Art } from './Art'

// Static imports keep every colour in the offline bundle, including colours not yet selected.
export const velvetArt: Readonly<Record<BoardColour | 'plum', ArtSource>> = {
  burgundy: require('../../assets/art/velvet/burgundy.webp'),
  forest: require('../../assets/art/velvet/forest.webp'),
  midnight: require('../../assets/art/velvet/midnight.webp'),
  plum: require('../../assets/art/velvet/plum.webp'),
}

export const VelvetColourContext = createContext<BoardColour>('burgundy')

export const PageVelvet = () => <>
  <Velvet colour={useContext(VelvetColourContext)} />
  <div aria-hidden className="felt-edges" />
</>

// The cloth shows through a wash of its own colour. It needs to stay quiet under names,
// and the corners stay free for the board controls even on a narrow phone.
const cloth: Record<BoardColour, string> = {
  burgundy: '#551728',
  forest: '#15322b',
  midnight: '#17283e',
}

const vignetteStyle: CSSProperties = {
  position: 'absolute', inset: 0,
  backgroundImage: 'radial-gradient(ellipse at 50% 44%, transparent 14%, rgba(19,5,16,.22) 63%, rgba(14,3,13,.65) 100%)',
}

export const Velvet = memo(function Velvet({ colour }: { readonly colour: BoardColour }) {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: cloth[colour] }]} pointerEvents="none" aria-hidden>
      <Art source={velvetArt[colour]} fit="cover" decoding="async" style={{ position: 'absolute', inset: 0, opacity: 0.42 }} />
      <div style={vignetteStyle} />
    </View>
  )
})
