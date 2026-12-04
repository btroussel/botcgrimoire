// Whether a spectator window is open on a game. The windows of the app on this device say it to
// each other as it changes and nothing is saved, so a window that closes or crashes leaves no
// trace: a board that asks and hears no answer has no spectators.
type Said = { readonly game: string; readonly spectator: 'ask' | 'here' | 'gone' }

const open = (): BroadcastChannel | undefined =>
  typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('botcgrimoire-spectators')

// The spectator window's side: it says it is here, answers any board that asks, and says when it goes.
export const announceSpectator = (game: string): (() => void) => {
  const channel = open()
  if (!channel) return () => {}
  const say = (spectator: Said['spectator']) => channel.postMessage({ game, spectator } satisfies Said)
  channel.onmessage = (event: MessageEvent<Said>) => { if (event.data?.game === game && event.data.spectator === 'ask') say('here') }
  const gone = () => say('gone')
  window.addEventListener('pagehide', gone)
  say('here')
  return () => {
    window.removeEventListener('pagehide', gone)
    gone()
    channel.close()
  }
}

// The Storyteller's side. When one spectator window goes another may remain, so the board asks again.
export const watchSpectators = (game: string, changed: (watching: boolean) => void): (() => void) => {
  const channel = open()
  if (!channel) return () => {}
  const ask = () => channel.postMessage({ game, spectator: 'ask' } satisfies Said)
  channel.onmessage = (event: MessageEvent<Said>) => {
    if (event.data?.game !== game) return
    if (event.data.spectator === 'here') changed(true)
    if (event.data.spectator === 'gone') { changed(false); ask() }
  }
  ask()
  return () => channel.close()
}
