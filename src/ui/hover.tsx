// A pointer over a control shows that it can be pressed, the same way everywhere. Only a mouse or
// a trackpad paints it: a finger has no hover, and a phone that kept one after a tap would mark a
// control nobody is pointing at, so every rule sits behind `pointerHover`. A control names what
// lies under it and one stylesheet does the rest, so no control watches the pointer itself:
//
// - felt: a light wash, for a control on felt or velvet, or filled with a dark colour.
// - paper: an ink wash, for a control on paper, or filled with a light colour on paper.
// - lift: a piece lying on the table, a token or a parchment ticket on velvet, which rises and
//   catches the light instead: a wash would grey a token's art and dim a ticket.
//
// The wash lies over the control rather than replacing its fill, so a chosen row stays chosen
// under the pointer and a paper texture is washed too. A control inside another lights alone, and
// a disabled one not at all. Keyboard focus keeps its own outline, so the two never look alike.
import type { Surface } from './Button'
import { hoverLift, hoverWash, motion } from './theme'

export type Hover = Surface | 'lift'

// Devices whose main pointer hovers and is precise: a mouse or a trackpad, not a finger or a pen.
// A screen with its own CSS for a raw control puts its hover rules inside this query.
export const pointerHover = '(hover: hover) and (pointer: fine)'

// react-native-web writes dataSet as data-* attributes; React Native's types do not list it.
const marks: Readonly<Record<Hover, object>> = {
  felt: { dataSet: { hover: 'felt' } },
  paper: { dataSet: { hover: 'paper' } },
  lift: { dataSet: { hover: 'lift' } },
}

// Spread on a Pressable or View: `<Pressable {...hover('paper')} />`. A DOM element takes the
// attribute itself: `<label data-hover="paper">`.
export const hover = (kind: Hover): object => marks[kind]

const live = '[data-hover]:hover:not([aria-disabled="true"], :disabled, :has(> input:disabled), :has([data-hover]:hover))'
const washed = '[data-hover="felt"], [data-hover="paper"]'
const ease = `${motion.duration.fade}ms ${motion.css.ease}`

// A DOM control is placed so its wash fills it; :where adds no weight, so a control placed
// absolutely keeps its own position.
const css = `@media ${pointerHover} {
  :where(${washed}) { position: relative; }
  :is(${washed})::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; transition: opacity ${ease}; }
  [data-hover="felt"]::after { background: ${hoverWash.felt}; }
  [data-hover="paper"]::after { background: ${hoverWash.paper}; }
  ${live}::after { opacity: 1; }
  [data-hover="lift"] { transition: filter ${ease}; }
  ${live}[data-hover="lift"] { filter: ${hoverLift}; }
}
@media print { [data-hover]::after { content: none; } }`

// Drawn once around every route.
export const HoverStyle = () => <style href="grimoire-hover" precedence="default">{css}</style>
