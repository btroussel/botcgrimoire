import type { Size } from '../../ui/theme'
import { seatPositions } from './ring'
import type { SeatPosition } from './ring'

export interface SeatMetrics {
  readonly maximum: number
  readonly minimum: number
  readonly nameOverhang: number
  readonly nameGap: number
  readonly nameHeight: number
  readonly largeName?: { readonly from: number; readonly height: number } // a taller name under large tokens
  readonly padding: number
  readonly gap: number
}

// The name's line under a token of this size, the same rule Seat draws it by.
export const nameHeightAt = (metrics: Pick<SeatMetrics, 'nameHeight' | 'largeName'>, size: number) =>
  metrics.largeName && size >= metrics.largeName.from ? metrics.largeName.height : metrics.nameHeight

// Whether two tokens of this size and their names leave each other clear. Circular tokens and
// rectangular labels are checked separately so diagonal neighbours can use the space beside a
// disc without covering its name.
export const seatsClear = (metrics: SeatMetrics, size: number) => {
  const { nameOverhang, nameGap, gap } = metrics
  const nameHeight = nameHeightAt(metrics, size)
  const half = size / 2
  const halfWidth = half + nameOverhang
  const discDistSq = (size + gap) * (size + gap)
  const labelDistSq = (half + gap) * (half + gap)
  const nameMinX = size + 2 * nameOverhang + gap
  const nameMinY = nameHeight + gap
  const discClearsName = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    const top = q.y + half + nameGap
    const dx = Math.max(0, Math.abs(p.x - q.x) - halfWidth)
    const dy = Math.max(top - p.y, 0, p.y - top - nameHeight)
    return dx * dx + dy * dy >= labelDistSq
  }
  return (p: { x: number; y: number }, q: { x: number; y: number }) => {
    const dx = p.x - q.x
    const dy = p.y - q.y
    return dx * dx + dy * dy >= discDistSq &&
      (Math.abs(dx) >= nameMinX || Math.abs(dy) >= nameMinY) &&
      discClearsName(p, q) && discClearsName(q, p)
  }
}

export const fitRing = (viewport: Size, count: number, metrics: SeatMetrics, maxSize = metrics.maximum) => {
  const { maximum, minimum, nameOverhang, nameGap, padding, gap } = metrics
  const topSize = Math.min(maximum, maxSize)
  const candidate = (band: Size, size: number) => {
    const nameHeight = nameHeightAt(metrics, size)
    const halfWidth = size / 2 + nameOverhang
    const below = size / 2 + nameGap + nameHeight
    const ry = Math.max(0, band.height / 2 - below - padding)
    const rx = Math.max(0, band.width / 2 - halfWidth - padding)
    // Large discs can fit a shallow oval by alternating between its two sides. Leave
    // a touch target between the upper names and lower discs before accepting that size.
    const openCentre = count < 3 || band.width <= band.height ||
      2 * ry - size - nameGap - nameHeight >= minimum
    if (!openCentre) return { band, size, rx, ry, positions: [] as ReturnType<typeof seatPositions>, fits: false }
    const positions = seatPositions(band, rx, ry, count)
    const clear = seatsClear(metrics, size)
    // Every pair once, by index: this runs for each size and margin step the board tries.
    let fits = true
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i]!
      if (!(p.x - halfWidth >= padding - 0.01 && p.x + halfWidth <= band.width - padding + 0.01 &&
        p.y - size / 2 >= padding - 0.01 && p.y + below <= band.height - padding + 0.01)) {
        fits = false
        break
      }
      for (let j = i + 1; j < positions.length; j++) {
        if (!clear(p, positions[j]!)) {
          fits = false
          break
        }
      }
      if (!fits) break
    }
    return { band, size, rx, ry, positions, fits }
  }
  // Sizes descend from `maximum` in steps of 4 down to `minimum`; binary search finds the largest
  // fitting step in log2 iterations instead of evaluating every step linearly.
  const steps = topSize >= minimum ? Math.floor((topSize - minimum) / 4) : -1
  if (steps >= 0) {
    // Check the upper bound first: common on roomy desktop/tablet viewports and during control fitting.
    const first = candidate(viewport, topSize)
    if (first.fits) return first
    let lo = 1
    let hi = steps
    let best: ReturnType<typeof candidate> | undefined
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const res = candidate(viewport, topSize - mid * 4)
      if (res.fits) {
        best = res
        hi = mid - 1
      } else {
        lo = mid + 1
      }
    }
    if (best) return best
  }
  // On short screens keep seats readable and let the seating area scroll vertically.
  // Keep the opposite sides far enough apart even in a very narrow viewport.
  let width = Math.max(viewport.width, 2 * (minimum + 2 * nameOverhang) + gap + 2 * padding)
  let height = Math.max(viewport.height, minimum + nameGap + nameHeightAt(metrics, minimum) + 2 * padding)
  for (;;) {
    const result = candidate({ width, height }, minimum)
    if (result.fits) return result
    height += 32
    // A near-zero width cannot fit both sides of an oval, however tall it gets.
    if (height > width * 4) width += 32
  }
}

export type RingGeometry = ReturnType<typeof fitRing>

export interface BoardControlBounds extends Size {
  readonly left: number
  readonly top: number
}

// Corner controls need clearance only where a seat actually reaches them. Grow the
// affected margin until the whole ring fits, instead of reserving full-width strips.
export const fitRingAroundControls = (viewport: Size, count: number, metrics: SeatMetrics,
  controls: { readonly top: readonly BoardControlBounds[]; readonly bottom: readonly BoardControlBounds[] }) => {
  const topLimit = Math.max(0, ...controls.top.map(control => control.top + control.height + metrics.gap))
  const bottomLimit = Math.max(0, ...controls.bottom.map(control => viewport.height - control.top + metrics.gap))
  let maxSize = metrics.maximum
  for (let top = 0, bottom = 0; top <= topLimit + 4 && bottom <= bottomLimit + 4;) {
    const band = { width: viewport.width, height: Math.max(0, viewport.height - top - bottom) }
    const geometry = fitRing(band, count, metrics, maxSize)
    if (geometry.band.width > band.width || geometry.band.height > band.height) return undefined
    maxSize = geometry.size
    const halfWidth = geometry.size / 2 + metrics.nameOverhang
    const below = geometry.size / 2 + metrics.nameGap + nameHeightAt(metrics, geometry.size)
    const overlaps = (bounds: readonly BoardControlBounds[]) => geometry.positions.some(at => bounds.some(control =>
      at.x + halfWidth + metrics.gap > control.left &&
      at.x - halfWidth - metrics.gap < control.left + control.width &&
      at.y + top + below + metrics.gap > control.top &&
      at.y + top - geometry.size / 2 - metrics.gap < control.top + control.height))
    const topOverlap = overlaps(controls.top)
    const bottomOverlap = overlaps(controls.bottom)
    if (!topOverlap && !bottomOverlap) return { top, band, geometry }
    if (topOverlap) top += 4
    if (bottomOverlap) bottom += 4
  }
  return undefined
}

export interface CentreBox {
  readonly left: number // in band coordinates
  readonly top: number
  readonly width: number
  readonly height: number
}

// The boxes centred across the ring that touch no token or name: for each width, the tallest
// free span between the seats that reach into it, the one nearer the centre on a tie. A span
// against the band's edge lies outside the ring, so it counts only when no seats bound one.
// Widest first, keeping a narrower box only when it gains height.
export const centreBoxes = (geometry: Pick<RingGeometry, 'band' | 'size' | 'positions'>, metrics: SeatMetrics, maxWidth: number): CentreBox[] => {
  const { band, size, positions } = geometry
  const cx = band.width / 2
  const cy = band.height / 2
  const seats = positions.map(p => ({
    reach: Math.abs(p.x - cx) - size / 2 - metrics.nameOverhang - metrics.gap, // the half-width that first touches it
    top: p.y - size / 2 - metrics.gap,
    bottom: p.y + size / 2 + metrics.nameGap + nameHeightAt(metrics, size) + metrics.gap,
  })).sort((a, b) => a.top - b.top)
  const widest = Math.min(maxWidth, band.width) / 2
  const reaches = [...new Set([widest, ...seats.map(seat => seat.reach).filter(reach => reach > 0 && reach < widest)])]
    .sort((a, b) => b - a)
  const boxes: CentreBox[] = []
  for (const half of reaches) {
    const inside = { top: 0, bottom: 0 }
    const outside = { top: 0, bottom: 0 }
    // A point either way is the same height.
    const consider = (span: { top: number; bottom: number }, top: number, bottom: number) => {
      const gain = bottom - top - (span.bottom - span.top)
      if (gain > 1 || (gain >= -1 && Math.abs((top + bottom) / 2 - cy) < Math.abs((span.top + span.bottom) / 2 - cy))) {
        span.top = top
        span.bottom = bottom
      }
    }
    let edge: number | undefined
    for (const seat of seats) {
      if (seat.reach >= half) continue
      if (seat.top > (edge ?? 0)) consider(edge === undefined ? outside : inside, edge ?? 0, seat.top)
      edge = Math.max(edge ?? 0, seat.bottom)
    }
    if (band.height > (edge ?? 0)) consider(outside, edge ?? 0, band.height)
    const span = inside.bottom > inside.top ? inside : outside
    const last = boxes.at(-1)
    if (span.bottom - span.top <= (last?.height ?? 0) + 1) continue
    if (last && last.width - 2 * half <= 1) boxes.pop()
    boxes.push({ left: cx - half, top: span.top, width: 2 * half, height: span.bottom - span.top })
  }
  return boxes
}

// The diameter of a gap marker halfway between two seats: its full size where that clears every
// disc and the brass ring around it (`halo`), smaller where it would not, so a crowded ring never
// puts a dashed circle over a token. It keeps `least` so it can still be tapped, which on the
// most crowded phone ring only grazes a halo.
export const gapMarkerSize = (gap: { readonly x: number; readonly y: number }, geometry: Pick<RingGeometry, 'size' | 'positions'>,
  marker: number, halo: number, least: number) => {
  const room = Math.min(...geometry.positions.map(seat => Math.hypot(gap.x - seat.x, gap.y - seat.y) - geometry.size / 2 - halo))
  return Math.max(least, Math.min(marker, Math.floor(2 * room)))
}

// Leave space for the first hand even before it is raised, so the chevron stays put.
export const voteBadgeSize = 26

// On the flanks of a crowded ring the upper seat's name can fill the gap. Try just below
// the name, then step inside the ring, keeping the chevron pointed along the same tangent.
export const countMarker = (at: SeatPosition, { positions, size, band }: RingGeometry, metrics: SeatMetrics) => {
  const radius = Math.max(9, size * 0.15)
  const half = size / 2
  const corner = half - voteBadgeSize / 2
  const below = half + metrics.nameGap + nameHeightAt(metrics, size)
  const clear = (x: number, y: number) => x >= radius && x <= band.width - radius && y >= radius && y <= band.height - radius &&
    positions.every(p => Math.hypot(x - p.x, y - p.y) >= half + radius + metrics.gap &&
      Math.hypot(x - p.x - corner, y - p.y + corner) >= voteBadgeSize / 2 + radius + metrics.gap &&
      (Math.abs(x - p.x) >= half + metrics.nameOverhang + radius || y <= p.y + half - radius || y >= p.y + below + radius))
  const angle = at.angle * Math.PI / 180
  for (let inset = 0; inset <= size; inset += 4) {
    const x = at.x - Math.sin(angle) * inset
    const y = at.y + Math.cos(angle) * inset
    if (clear(x, y)) return { x, y, radius }
    const lower = y + (below - half) / 2
    if (clear(x, lower)) return { x, y: lower, radius }
  }
  return { x: at.x, y: at.y, radius }
}
