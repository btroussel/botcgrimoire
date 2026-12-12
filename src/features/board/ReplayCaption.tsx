import type { Translate } from '../../content'
import type { Phase } from '../../engine'
import { Appear } from '../../ui/Appear'
import { Icon } from '../../ui/icons'
import { reminderSize } from '../../ui/reminderStack'
import { font, palette, seatMetrics, space } from '../../ui/theme'
import type { SeatView } from './board'
import type { ReplayStep } from './replay'
import type { RingGeometry } from './ringLayout'

interface Props {
  readonly ring: RingGeometry
  readonly seats: readonly SeatView[]
  readonly step: ReplayStep
  readonly phase: Phase
  readonly label: string
  readonly t: Translate
}

export const phaseIcon = { setup: 'setup', night: 'order', day: 'sun', over: 'flag' } as const

// The bar always has the caption. Repeat it across the table only when even the folded
// reminders leave the centre clear. A stack can face in any direction on a free board.
export const ReplayCaption = ({ ring, seats, step, phase, label, t }: Props) => {
  const { band, size, positions } = ring
  const height = 132
  if (band.width < 600 || band.height < 320) return null
  const width = positions.reduce((room, at, i) => {
    const count = seats[i]?.chips.length ?? 0
    const stack = count ? reminderSize(size) * (count + 1) / 2 : 0
    const reach = size / 2 + seatMetrics.largeName.height + space.md + stack
    if (Math.abs(at.y - band.height / 2) > height / 2 + reach) return room
    return Math.min(room, 2 * (Math.abs(at.x - band.width / 2) - reach))
  }, 440)
  if (width < 260) return null
  const change = step.changes[0]
  const text = change ? t(change.key, change.values) : label
  const rule = { width: '26%', height: 1, background: `linear-gradient(90deg, transparent, ${palette.accent})` }
  return (
    <div className="replay-centre" aria-hidden style={{ position: 'absolute', top: (band.height - height) / 2, width, height,
      display: 'grid', alignItems: 'center', textAlign: 'center', pointerEvents: 'none',
      background: 'radial-gradient(ellipse, #12060a99, transparent 72%)', textShadow: '0 2px 6px #160509' }}>
      <Appear key={step.cursor} from={1}>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: space.md, color: palette.accent, font: `16px/22px ${font.body.bold}` }}>
          <div style={rule} />
          <Icon name={phaseIcon[phase]} color={palette.accent} size={22} />
          {change ? label : null}
          <div style={{ ...rule, transform: 'scaleX(-1)' }} />
        </div>
        <div style={{ marginTop: space.sm, color: palette.text, font: `36px/42px ${font.display.semibold}`,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>
          {text}
        </div>
      </Appear>
    </div>
  )
}
