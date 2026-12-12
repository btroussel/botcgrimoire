import { palette, seatMetrics } from '../../ui/theme'
import type { SeatPosition } from './ring'
import { countMarker } from './ringLayout'
import type { RingGeometry } from './ringLayout'

// The compass needle stays after the nominee. The numbered hands show how far the count has gone.
export const CountStart = ({ geometry, at, label }: {
  readonly geometry: RingGeometry
  readonly at: SeatPosition
  readonly label: string
}) => {
  const { x, y, radius } = countMarker(at, geometry, seatMetrics)
  return <svg width={geometry.band.width} height={geometry.band.height} role="img" aria-label={label}
    style={{ position: 'absolute', pointerEvents: 'none', overflow: 'visible' }}>
    <path transform={`translate(${x} ${y}) rotate(${at.angle}) scale(${radius / 12})`}
      d="M-6.6-8.1 10.4-.5q1 .5 0 1L-6.6 8.1q-1 .4-.6-.6L-3.3 0-7.2-7.5q-.4-1 .6-.6ZM-4-5.3-1 0H7.2ZM-11 0-8-3-5.5 0-8 3Z"
      fill={palette.accent} fillRule="evenodd" stroke={palette.ink} strokeWidth={1.6} strokeLinejoin="round" paintOrder="stroke" />
  </svg>
}
