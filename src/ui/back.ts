// Back, a phone's button or gesture, closes what is open before it leaves the page, as Escape does
// on a keyboard: the board's card, a window, a drawer, a seat's menu. Browsers with a CloseWatcher
// (Chrome and Firefox, Android included) hand Back to the newest watcher instead of going back in
// the history, so one watcher stands while anything is open, and its close plays Escape to the
// topmost layer, whose own Escape handling already decides what closes. Escape on a keyboard also
// closes a watcher: the layers have already heard that key, so that close does nothing more.
// Safari has no CloseWatcher, and no Back button either.
import { useEffect } from 'react'

interface Watcher {
  onclose: ((event: Event) => void) | null
  destroy(): void
}
type WatcherClass = new () => Watcher

const watcherClass = (): WatcherClass | undefined =>
  (globalThis as { CloseWatcher?: WatcherClass }).CloseWatcher

let held = 0
let watcher: Watcher | undefined
let keyboardEscape = false
let listening = false

// The close a real Escape key raises comes in the same task as its keydown.
const noteEscape = (event: KeyboardEvent) => {
  if (!event.isTrusted || event.key !== 'Escape') return
  keyboardEscape = true
  setTimeout(() => { keyboardEscape = false }, 0)
}

// Layers listen for Escape on keydown, a react-native-web Modal on keyup, so Back plays both.
const playEscape = () => {
  for (const type of ['keydown', 'keyup'] as const) {
    document.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
  }
}

const arm = () => {
  const Watcher = watcherClass()
  if (watcher || held === 0 || !Watcher) return
  if (!listening) {
    listening = true
    globalThis.addEventListener?.('keydown', noteEscape, true)
  }
  const current = new Watcher()
  watcher = current
  current.onclose = () => {
    if (watcher === current) watcher = undefined
    if (!keyboardEscape) playEscape()
    // A layer can stay open under the one that closed: stand again once the close has rendered.
    setTimeout(arm, 0)
  }
}

const release = () => {
  held = Math.max(0, held - 1)
  if (held > 0 || !watcher) return
  watcher.destroy()
  watcher = undefined
}

// Holds Back for as long as `open` is true, wherever the layer is: a hold is a count, so the
// layers under a window keep Back when the window closes.
export const useBackCloses = (open: boolean) => {
  useEffect(() => {
    if (!open) return
    held += 1
    arm()
    return release
  }, [open])
}
