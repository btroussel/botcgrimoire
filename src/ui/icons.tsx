// Plume glyphs share the same 24 point drawing grid. The surface chooses their ink.
import { memo } from 'react'

export type IconName =
  | 'back'
  | 'more'
  | 'close'
  | 'home'
  | 'add'
  | 'minus'
  | 'search'
  | 'filter'
  | 'check'
  | 'settings'
  | 'chevronRight'
  | 'chevronDown'
  | 'chevronUp'
  | 'history'
  | 'undo'
  | 'addSeat'
  | 'circle'
  | 'turnLeft'
  | 'turnRight'
  | 'swap'
  | 'show'
  | 'screen'
  | 'script'
  | 'order'
  | 'share'
  | 'link'
  | 'scan'
  | 'print'
  | 'trash'
  | 'shuffle'
  | 'play'
  | 'pause'
  | 'reset'
  | 'edit'
  | 'copy'
  | 'character'
  | 'skull'
  | 'vote'
  | 'hand'
  | 'noHand'
  | 'nominate'
  | 'nominee'
  | 'players'
  | 'player'
  | 'sun'
  | 'setup'
  | 'info'
  | 'mail'
  | 'flag'
  | 'letters'
  | 'token'
  | 'news'
  | 'village'
  | 'resume'
  | 'import'

// Each glyph is one or more path strings in a 24 x 24 box; `circle` marks a lens or a disc.
const glyphs: Readonly<Record<IconName, { readonly d: readonly string[]; readonly circle?: readonly [number, number, number]; readonly solid?: boolean }>> = {
  back: { d: ['M15 5 8 12l7 7'] },
  // Ringed dots: a bare round cap is under two pixels wide and vanishes on a dim board.
  more: { d: ['M4 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M18 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0'] },
  close: { d: ['M6 6l12 12', 'M18 6 6 18'] },
  home: { d: ['M4 11 12 4l8 7', 'M6 10v10h12V10'] },
  add: { d: ['M12 5v14', 'M5 12h14'] },
  minus: { d: ['M5 12h14'] },
  shuffle: { d: ['M3 6h3l12 12h3', 'M17 14l4 4-4 4', 'M3 18h3l4-4', 'M14 10l4-4h3', 'M17 2l4 4-4 4'] },
  play: { d: ['M8 4l12 8-12 8z'] },
  pause: { d: ['M7 4h3v16H7z', 'M14 4h3v16h-3z'] },
  reset: { d: ['M3 10a9 9 0 1 1 1 7', 'M3 4v6h6'] },
  edit: { d: ['M14 5l5 5', 'M4 20l1-6L16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L10 19z'] },
  // A sheet laid over another.
  copy: { d: ['M10 9h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z', 'M15 9V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h4'] },
  character: { d: ['M4 4c5 2 11 2 16 0v7c0 5-4 9-8 11-4-2-8-6-8-11Z', 'M7 10h2', 'M15 10h2', 'M8 14c2 3 6 3 8 0'] },
  skull: { d: ['M8 21v-4H5v-6a7 7 0 0 1 14 0v6h-3v4Z', 'M8 10h1v2H8Z', 'M15 10h1v2h-1Z', 'M11 15h2', 'M11 18v3', 'M14 18v3'] },
  vote: { circle: [12, 12, 9], d: ['M8 12l3 3 5-6'] },
  // The palm upright and the hand resting flat. The cuffs turn with the gesture.
  hand: { solid: true, d: [
    'M9 19.5c-1-2.7-4.4-5.3-6.5-8.3-1.1-1.6.7-3.1 2.2-1.8l2.8 2.7L6.1 4c-.3-1.9 2.4-2.3 2.7-.5l1.3 6.4q.6.5.8-.1l-.2-7.7a1.4 1.4 0 0 1 2.8 0l.1 7.6q.4.6.8 0l.7-6.4c.2-1.8 2.9-1.6 2.7.3l-.6 6.9q.3.6.8.2l1.1-4.1c.5-1.7 2.9-1.1 2.5.6l-1.7 8.2c-.4 1.9-1.6 3.2-1.9 4.1Z',
    'M9 20.8h9a.8.8 0 0 1 .8.8V23H8.2v-1.4a.8.8 0 0 1 .8-.8Z',
  ] },
  noHand: { solid: true, d: [
    'M5 4.5C8 4 9 2 12.6 2.8l5.2 1.3c1.7.4 1.3 2.5-.4 2.2l-4.1-.7q-.8.3-.1 1l7.7 1.3c1.7.3 1.4 2.6-.4 2.3l-7.3-1q-.8.4-.1 1l9 1.2c1.8.2 1.6 2.7-.2 2.5l-9-1q-.7.4-.1 1l7.4.9c1.7.2 1.6 2.5-.2 2.5l-8.7-.7 2.6 1.7c1.3 1 .2 2.6-1.2 2L5 15Z',
    'M1 4h2.6v11.5H1zM2 21.5h20a.9.9 0 0 1 0 1.8H2a.9.9 0 0 1 0-1.8Z',
  ] },
  // A pointing finger and the player singled out. Solid shapes survive the smallest seat marks.
  nominate: { solid: true, d: [
    'M6 7.5C8.3 7 9 4.6 13 4.6h8.4a1.8 1.8 0 1 1 0 3.6h-8q-.8.6 0 1.2H16c2.5 0 2.1 3.4.3 3.4h-1.1c2.2 1.1 1.2 3.4-.6 3.4h-.7c1.7 1.3.4 3.2-1.2 3.2-3.7 0-4.3-1.9-6.7-2.3Z',
    'M1 7h3.5v10.5H1Z',
  ] },
  nominee: { solid: true, d: [
    'M7.6 10a4.4 4.4 0 1 1 8.8 0 4.4 4.4 0 1 1-8.8 0M3.3 21.5c.6-4 4-5.6 8.7-5.6s8.1 1.6 8.7 5.6Z',
    'M11 3.9 10.5.5h3L13 3.9ZM5.5 6.3 2 3.8l2-2 2.7 3.4ZM17.3 5.2 20 1.8l2 2-3.5 2.5Z',
  ] },
  players: { d: ['M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7', 'M2 21v-2a6 6 0 0 1 12 0v2', 'M16 4a3.5 3.5 0 0 1 0 7', 'M17 14a5 5 0 0 1 5 5v2'] },
  player: { circle: [12, 7, 3.5], d: ['M5 21v-2a7 7 0 0 1 14 0v2'] },
  setup: { d: ['M9 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M3 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M15 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0'] },
  info: { circle: [12, 12, 9.5], d: ['M10 11h2v6m-2 0h4', 'M12 7v.25'] },
  sun: { circle: [12, 12, 4], d: ['M12 2v2', 'M12 20v2', 'M2 12h2', 'M20 12h2', 'M5 5l1.5 1.5', 'M17.5 17.5 19 19', 'M5 19l1.5-1.5', 'M17.5 6.5 19 5'] },
  filter: { d: ['M3 4.5h18l-7 8v6l-4 2v-8Z'] },
  search: { d: ['M15.5 15.5 20 20'], circle: [10.5, 10.5, 6] },
  check: { d: ['M5 12.5l4.5 4.5L19 7'] },
  settings: { d: ['M2.5 5h3M11 5h10.5M2.5 12H13M18.5 12h3M2.5 19H8M13.5 19h8', 'M5.5 5l2.75-2.75L11 5 8.25 7.75ZM13 12l2.75-2.75L18.5 12l-2.75 2.75ZM8 19l2.75-2.75L13.5 19l-2.75 2.75Z'] },
  chevronRight: { d: ['M9 5l7 7-7 7'] },
  chevronDown: { d: ['M5 9l7 7 7-7'] },
  chevronUp: { d: ['M5 15l7-7 7 7'] },
  history: { d: ['M4 2.5h16M4 21.5h16M6 3q0 5.5 5 9-5 3.5-5 9M18 3q0 5.5-5 9 5 3.5 5 9', 'M10 7.5h4L12 10ZM8 21l4-4 4 4M12 14v.1'] },
  // An arrow that turns back on itself.
  undo: { d: ['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'] },
  // A seat ring with a plus for the gap.
  addSeat: { d: ['M12 15v6', 'M9 18h6', 'M5.5 15a7.5 7.5 0 1 1 13 0'] },
  // Seats round a circle, for putting laid-out tokens back on it.
  circle: { d: ['M11 4a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M16.66 6.34a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M19 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M16.66 17.66a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M11 20a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M5.34 17.66a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M3 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M5.34 6.34a1 1 0 1 0 2 0a1 1 0 1 0-2 0'] },
  // Most of a circle with its arrowhead: the ring turning one place either way.
  turnLeft: { d: ['M4 12a8 8 0 1 0 2.6-5.9', 'M4 3v4h4'] },
  turnRight: { d: ['M20 12a8 8 0 1 1-2.6-5.9', 'M20 3v4h-4'] },
  // Two arrows passing each other: two seats trading places.
  swap: { d: ['M4 8h14', 'M14 4l4 4-4 4', 'M20 16H6', 'M10 12l-4 4 4 4'] },
  // An eye: the card turned to a player.
  show: { d: ['M2.5 12c2.5-4.5 5.7-6.5 9.5-6.5s7 2 9.5 6.5c-2.5 4.5-5.7 6.5-9.5 6.5S5 16.5 2.5 12z'], circle: [12, 12, 2.75] },
  // A screen on its stand, the one a room watches.
  screen: { d: ['M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M12 16v4', 'M8 20h8'] },
  script: { d: ['M3 21Q10 11 16 7M7 16Q6 10 10 6q4-3.5 11-4-.5 4-2 7l-4 1.5 2.5.7Q14 15.5 7 16ZM11.5 21H21'] },
  village: { d: ['M2 21h20M8 21V8M16 21V8M7 8l5-6 5 6ZM2 15l3-4 3 2.5M16 13.5l3-2.5 3 4M3.5 13.5V21M20.5 13.5V21M10.5 21v-3a1.5 1.5 0 0 1 3 0v3M5.75 16v1M18.25 16v1'], circle: [12, 12, 1.9] },
  resume: { d: ['M3.5 9A9 9 0 1 1 3.5 15M3.5 4V9H8.5M10 7.5l6.5 4.5-6.5 4.5Z'] },
  import: { d: ['M12 3v12M7.5 10.5 12 15l4.5-4.5M4 15v5h16v-5'] },
  // A deep crescent with two clear tips stays recognisable at toolbar size.
  order: { d: ['M17.5 3.5a9 9 0 1 0 0 17A9.5 9.5 0 0 1 17.5 3.5Z'] },
  share: { d: ['M12 15V4', 'M8 8l4-4 4 4', 'M5 12v8h14v-8'] },
  link: { d: ['M10.5 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1', 'M13.5 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1'] },
  scan: { d: ['M4 9V5a1 1 0 0 1 1-1h4', 'M15 4h4a1 1 0 0 1 1 1v4', 'M20 15v4a1 1 0 0 1-1 1h-4', 'M9 20H5a1 1 0 0 1-1-1v-4', 'M7 12h10'] },
  print: { d: ['M7 8V3h10v5', 'M5 8h14a1 1 0 0 1 1 1v7h-3', 'M4 16V9a1 1 0 0 1 1-1', 'M7 14h10v7H7z'] },
  trash: { d: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 14h10l1-14', 'M10 11v6', 'M14 11v6'] },
  mail: { d: ['M2 5h20v14H2zM2 5l10 8L22 5M2 19l7-8M22 19l-7-8'] },
  // A pennant on its pole: the end of a game on the replay's timeline.
  flag: { d: ['M6 21V4', 'M6 4h12l-3 4.5 3 4.5H6'] },
  // A capital and a small letter, for typing words; four round keys, for the keyboard of tokens.
  letters: { d: ['M2.5 19 8 5l5.5 14', 'M4.5 14h7', 'M21 12.5V19', 'M21 16a2.75 2.75 0 1 1-5.5 0a2.75 2.75 0 1 1 5.5 0'] },
  token: { d: ['M4.25 7.5a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0-6.5 0', 'M13.25 7.5a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0-6.5 0',
    'M4.25 16.5a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0-6.5 0', 'M13.25 16.5a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0-6.5 0'] },
  news: { d: ['M3 18h18q-3-2-3-7a6 6 0 0 0-12 0q0 5-3 7ZM12 5V2M10 21q2 2 4 0M2 10q0-4 3-6M22 10q0-4-3-6'] },
}

export interface IconProps {
  readonly name: IconName
  readonly color: string
  readonly size?: number
}

const svgStyle = { display: 'block', position: 'relative', flexShrink: 0 } as const

// Wide enough to separate two names, even on a line where both have to be shortened.
export const NominationArrow = ({ color, width = 24 }: { readonly color: string; readonly width?: number }) => (
  <svg width={width} height={width / 2} viewBox="0 0 32 16" aria-hidden fill={color}
    style={{ verticalAlign: 'middle', flexShrink: 0 }}>
    <path d="M0 8 4 5l3 2.2h16L20 2l12 6-12 6 3-5.2H7L4 11Z" />
  </svg>
)

export const Icon = memo(function Icon({ name, color, size = 24 }: IconProps) {
  const g = glyphs[name]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={g.solid || name === 'play' ? color : 'none'} aria-hidden style={svgStyle}>
      {g.d.map((d) => (
        <path key={d} d={d} stroke={g.solid ? 'none' : color} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {g.circle ? <circle cx={g.circle[0]} cy={g.circle[1]} r={g.circle[2]} stroke={color} strokeWidth={1.55} /> : null}
    </svg>
  )
})
