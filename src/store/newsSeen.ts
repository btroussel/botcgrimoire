// The newest What's new date this device has read, so Home can mark a newer one. Screen state in
// local storage, like the open count (openBallot.ts): a saved game never needs it.
const key = 'botcgrimoire-news-seen'

export const readNewsSeen = (): string | undefined => {
  try {
    return globalThis.localStorage?.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

export const writeNewsSeen = (date: string) => {
  try {
    globalThis.localStorage?.setItem(key, date)
  } catch {
    // Private browsing can refuse storage; the mark then comes back on the next visit.
  }
}
