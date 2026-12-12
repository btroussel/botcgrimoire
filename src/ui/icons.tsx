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

// Split the outline where the slash on No hand needs a gap on each side.
const fingers = 'M8.4 4.2a1.65 1.65 0 0 1 2.9 1.1V9.5 3.4a1.65 1.65 0 0 1 3.3 0V9.5 4.5a1.65 1.65 0 0 1 3.3 0V10.5 7a1.65 1.65 0 0 1 3.3 0v6.5q0 1.5-.4 2.8'
const palm = 'Q15.3 22 13.3 22C10 22 8 21 6.5 19L2.3 13.3C1 11.3 3.4 9.5 5.1 10.9L8 13.5'

// Each glyph can combine an outline, a solid silhouette and a circular lens or disc.
const glyphs: Readonly<Record<IconName, { readonly d: readonly string[]; readonly circle?: readonly [number, number, number]; readonly solid?: string }>> = {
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
  hand: { d: [`${fingers}Q20.2 19.6 16.8 21.3${palm}V5.3a1.65 1.65 0 0 1 .4-1.1Z`] },
  noHand: { d: [`${fingers}M16.8 21.3${palm}`, 'M2 2 22 22'] },
  // Solid silhouettes stay distinct inside the small brass and cream seat marks.
  nominate: {
    d: ['M6.1 9.3 8 17.4'],
    solid: 'M.6 9.5H4l2 8.8-3 1.5Q2.6 20 2.5 19.5L.3 10Q.2 9.5.6 9.5ZM2.2 14.3a1 1 0 1 0 2 0 1 1 0 1 0-2 0Z' +
      'M8.2 9.2C10 8.2 11 5.7 14 5l6.5-1.5a1.5 1.5 0 0 1 .7 3L15 7.9q-.8.6.2 1l2.2-.5a1.3 1.3 0 0 1 .6 2.6l-2.2.5q-.8.6.2 1l1.3-.3a1.3 1.3 0 0 1 .6 2.6l-1.8.4q-.8.6.2 1l.6-.1c1.7-.4 2.2 2-.3 2.5Q14 19 10 17Z',
  },
  nominee: {
    d: ['M2.5 7.5V3H7M17 3h4.5v4.5M2.5 16.5V21H7M17 21h4.5v-4.5'],
    solid: 'M8.5 9a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0ZM6 18c.5-6.5 11.5-6.5 12 0Z',
  },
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
    <circle cx="2.5" cy="8" r="1.4" />
    <circle cx="8" cy="8" r="1.8" />
    <path d="M13 6.6h10l-3.5-4q-.9-1.7 1.4-1.2l9.8 5.7q1 .9 0 1.8l-9.8 5.7q-2.3.5-1.4-1.2l3.5-4H13a1.4 1.4 0 0 1 0-2.8Z" />
  </svg>
)

export const Icon = memo(function Icon({ name, color, size = 24 }: IconProps) {
  const g = glyphs[name]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? color : 'none'} aria-hidden style={svgStyle}>
      {g.solid ? <path d={g.solid} fill={color} fillRule="evenodd" /> : null}
      {g.d.map((d) => (
        <path key={d} d={d} stroke={color} strokeWidth={g.solid ? 2 : 1.55} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {g.circle ? <circle cx={g.circle[0]} cy={g.circle[1]} r={g.circle[2]} stroke={color} strokeWidth={1.55} /> : null}
    </svg>
  )
})
