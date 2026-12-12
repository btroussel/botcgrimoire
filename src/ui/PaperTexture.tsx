import { memo } from 'react'

import type { ArtSource } from './Art'
import { artUri } from './Art'

const vellum: ArtSource = require('../../assets/art/paper/warm-vellum.webp')

// Keep the material at the same scale on a button and a full page. Stretching it would
// turn the fibres into broad streaks on tall readers. The static import also bundles it offline,
// and CSS tiling shares one decoded texture across every paper surface on the screen.
export const PaperTexture = memo(function PaperTexture({ radius = 0, opacity = 0.39 }: { readonly radius?: number; readonly opacity?: number }) {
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
        opacity,
        backgroundImage: uri ? `url("${uri}")` : undefined,
        backgroundRepeat: 'repeat',
        backgroundSize: '440px 440px',
      }}
    />
  )
})
