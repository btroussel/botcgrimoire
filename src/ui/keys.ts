// The board's single keys (docs/ui.md#keyboard). Each piece that owns an action listens for its
// own key, and this says whether a key press is free to be one: not typed into a field, not
// with Ctrl, Cmd or Alt, which belong to the browser, and not under a window or open menu, which
// keeps the keys of whatever is on top.
import { layerAbove } from './focus'

const typedInto = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true
  return target instanceof HTMLInputElement && !['radio', 'checkbox', 'button', 'range'].includes(target.type)
}

export const freeKey = (event: KeyboardEvent, { underLayer = false }: { readonly underLayer?: boolean } = {}): boolean =>
  !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat
  && !typedInto(event.target) && (underLayer || !layerAbove())

// A letter as typed, so every layout reaches it by the letter printed on its key.
export const letter = (event: KeyboardEvent): string => event.key.length === 1 ? event.key.toLowerCase() : ''

// A digit by its key's place, since on French keyboards the top row types & é " without Shift.
export const digit = (event: KeyboardEvent): number | undefined => {
  const match = /^(?:Digit|Numpad)(\d)$/.exec(event.code)
  return match ? Number(match[1]) : undefined
}
