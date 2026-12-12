import { palette, seatMetrics } from '../../ui/theme'
import type { SeatPosition } from './ring'
import { countMarker } from './ringLayout'
import type { RingGeometry } from './ringLayout'

// The one mark a count draws on the board: a brass chevron in the gap after the nominee, pointing
// the way the count goes. The numbered hands say how far it has come, so nothing else is drawn,
// and nothing moves on its own.
export const CountStart = ({ geometry, at, label }: {
  readonly geometry: RingGeometry
  readonly at: SeatPosition
  readonly label: string
}) => {
  const { x, y, radius } = countMarker(at, geometry, seatMetrics)
  return <svg width={geometry.band.width} height={geometry.band.height} role="img" aria-label={label}
    style={{ position: 'absolute', pointerEvents: 'none', overflow: 'visible' }}>
    <g transform={`translate(${x} ${y}) rotate(${at.angle}) scale(${radius / 13})`}>
      <path d="M-5-11 10 0-5 11 0 0ZM-10-6-4 0-10 6-8 0Z" fill={palette.accent}
        stroke={palette.ink} strokeWidth={2} strokeLinejoin="round" paintOrder="stroke" />
      <path d="M-5-11 10 0H0ZM-10-6-4 0H-8Z" fill={palette.text} />
    </g>
  </svg>
}
