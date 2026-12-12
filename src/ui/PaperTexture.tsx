import { memo } from 'react'

import type { ArtSource } from './Art'
import { artUri } from './Art'
import { grain } from './InkTexture'

const vellum: ArtSource = require('../../assets/art/paper/warm-vellum.webp')

// The page darkens near the two cut edges. The board keeps its original vellum.
const paper = `${grain}, var(--paper)`

export const PaperTexture = memo(function PaperTexture({ radius = 0, page = false, pageWidth = '100%' }: {
  readonly radius?: number
  readonly page?: boolean
  readonly pageWidth?: string
}) {
  const uri = typeof vellum === 'string' ? vellum : artUri(vellum)
  return (
    <div
      className="paper-texture"
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: radius,
        overflow: 'hidden',
        pointerEvents: 'none',
        opacity: page ? 1 : 0.39,
        backgroundImage: page ? paper : uri ? `url("${uri}")` : undefined,
        backgroundPosition: page ? 'center top' : undefined,
        backgroundSize: page ? `auto, ${pageWidth} 100%` : '440px 440px',
      }}
    />
  )
})
