import { memo } from 'react'
import type { CSSProperties } from 'react'

import type { BoardColour } from '../content'
import { BoardBackground } from './BoardBackground'
import { palette, scrim } from './theme'

// What a screen turned to the table stands on: the board's own sky and village in place of the
// grimoire. The scenery is held still, so the words are the only thing to look at, and a shade
// rises from the foot, where it would fight them.
export const TableGround = memo(function TableGround({ colour, centreX }: { readonly colour: BoardColour; readonly centreX: number }) {
  return <>
    <BoardBackground colour={colour} paused centreX={centreX} />
    <div aria-hidden style={shade} />
  </>
})

const shade: CSSProperties = {
  position: 'absolute', inset: 0, pointerEvents: 'none',
  background: `linear-gradient(to bottom, transparent 45%, ${scrim.table} 78%)`,
}

// Words set straight on that ground keep their edge over the lit parts of the sky.
export const tableWords = { color: palette.text, textShadow: '0 2px 8px #000a' } as object
