import { memo } from 'react'

import type { ArtSource } from './Art'
import { artUri } from './Art'

// The same fibres show through the ink and the unprinted paper. Repeat a single small tile
// baked from grain.svg at its natural size so the grain stays fine without running SVG filters
// during paint and scroll rasterisation.
const source: ArtSource = require('../../assets/art/paper/grain.png')
export const grain = `url("${typeof source === 'string' ? source : artUri(source)}")`

const stamp = `${grain}, var(--stamp)`

export const InkTexture = memo(function InkTexture({ radius = 0, stamp: filled = false }: { readonly radius?: number; readonly stamp?: boolean }) {
  return <div className="ink-texture" aria-hidden style={{
    position: 'absolute', inset: 0, pointerEvents: 'none', borderRadius: radius,
    backgroundImage: filled ? stamp : grain,
    boxShadow: filled ? 'inset 0 -2px 0 #340b1738' : undefined,
  }} />
})
