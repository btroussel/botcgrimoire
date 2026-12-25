// What the app and the site's Worker agree on for the anonymous usage counts (docs/usage.md,
// What may be counted): the address, the closed lists a count may come from, and the reader that keeps
// only what is on them. A bundle holds counts and ranges, never a name, a note, anything typed, a
// game's id or an id of the device. The Worker reads every bundle through `readUsage`, so a field
// that is not listed here cannot be stored, whatever a device sends.
//
// Pure, with no I/O, so the Worker and the app share it.

export const usagePath = '/api/usage'
export const usageVersion = 1

export const usageLimits = {
  bytes: 32_000, // a bundle on the wire
  days: 31, // days in one bundle, and how many days old a day may be
  count: 100_000, // the most one counter says for one day
  tuples: 40, // different game starts, game endings, and games left, in one day
  characters: 80, // different characters in one day
  errors: 10, // different errors in one day
  message: 120, // characters of an error's message
  points: 240, // rows one bundle may become: the host's store takes 250 a request
} as const

// The device, as ranges and families: enough to know where a layout bug hurts, too little to
// tell two phones apart.
export const usageDevices = ['phone', 'tablet', 'computer'] as const
export const usageModes = ['installed', 'tab'] as const
export const usageBrowsers = ['chrome', 'safari', 'firefox', 'edge', 'samsung', 'other'] as const
export const usageSystems = ['ios', 'android', 'windows', 'macos', 'linux', 'chromeos', 'other'] as const
export type UsageDevice = (typeof usageDevices)[number]
export type UsageMode = (typeof usageModes)[number]
export type UsageBrowser = (typeof usageBrowsers)[number]
export type UsageSystem = (typeof usageSystems)[number]

// A range is named by its bounds, and a number falls in the last one whose lower bound it reaches.
type Ranges = readonly (readonly [from: number, name: string])[]
const rangeOf = (ranges: Ranges, value: number): string => {
  let found = ranges[0]![1]
  for (const [from, name] of ranges) if (value >= from) found = name
  return found
}
const names = (ranges: Ranges): readonly string[] => ranges.map(([, name]) => name)

// The window, in CSS pixels.
const widths: Ranges = [[0, '0-359'], [360, '360-399'], [400, '400-479'], [480, '480-767'], [768, '768-1023'], [1024, '1024-1439'], [1440, '1440+']]
const heights: Ranges = [[0, '0-559'], [560, '560-639'], [640, '640-719'], [720, '720-799'], [800, '800-899'], [900, '900-1079'], [1080, '1080+']]
// Seats at the table when the first night starts, Travellers included.
const seats: Ranges = [[0, '1-4'], [5, '5-7'], [8, '8-10'], [11, '11-13'], [14, '14-15'], [16, '16-20']]
// The last night a game reached, and its play time in minutes.
const nights: Ranges = [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7+']]
const minutes: Ranges = [[0, '0-15'], [15, '15-30'], [30, '30-60'], [60, '60-90'], [90, '90-120'], [120, '120-180'], [180, '180+']]

// How much went on in a game: the edits recorded once it left setup, and the dead at the table.
const actions: Ranges = [[0, '0-9'], [10, '10-24'], [25, '25-49'], [50, '50-99'], [100, '100-199'], [200, '200+']]
const deaths: Ranges = [[0, '0'], [1, '1'], [2, '2-3'], [4, '4-6'], [7, '7+']]

export const usageWidths = names(widths)
export const usageHeights = names(heights)
export const usageSeats = names(seats)
export const usageNights = names(nights)
export const usageMinutes = names(minutes)
export const usageActions = names(actions)
export const usageDeaths = names(deaths)
export const widthRange = (px: number): string => rangeOf(widths, px)
export const heightRange = (px: number): string => rangeOf(heights, px)
export const seatRange = (count: number): string => rangeOf(seats, count)
export const nightRange = (night: number): string => rangeOf(nights, night)
export const minuteRange = (played: number): string => rangeOf(minutes, played)
export const actionRange = (made: number): string => rangeOf(actions, made)
export const deathRange = (dead: number): string => rangeOf(deaths, dead)

// How many of the seats carry a name someone typed, not the one the app gives a seat. Only how
// many: a name never leaves the device.
export const usageNamed = ['none', 'some', 'most', 'all'] as const
export const namedShare = (named: number, seated: number): string =>
  named <= 0 || seated <= 0 ? 'none' : named >= seated ? 'all' : named * 2 >= seated ? 'most' : 'some'

// A script is one of the three editions or `custom`: a custom script's name and contents stay on
// the device.
export const usageScripts = ['tb', 'bmr', 'snv', 'custom'] as const
export type UsageScript = (typeof usageScripts)[number]
export const usageWinners = ['good', 'evil', 'none'] as const
export type UsageWinner = (typeof usageWinners)[number]

// Where in the app an error happened: the screen's kind, never its address, which holds a game's id.
export const usageAreas = ['home', 'new', 'game', 'history', 'scripts', 'settings', 'town', 'other'] as const
export type UsageArea = (typeof usageAreas)[number]
export const usageErrorKinds = ['error', 'rejection'] as const
export type UsageErrorKind = (typeof usageErrorKinds)[number]

// Everything the app counts, by name. `counts` says how many times it happened in a day, and
// `games` in how many different games, for the ones that happen in a game. A name that is not
// here is dropped by the reader, so adding a counter means adding its name.
export const usageCounters = [
  'app.open', // the first time the app is opened in a day, so a day's sum is the devices that used it
  'app.visit', // each time the app is loaded
  'game.play', // a game's board opened; its `games` is the games played that day, which shares divide by
  'app.install', // the browser says the app was installed
  'app.update', // a build ran for the first time on a device that ran an older one
  // In a game, with its `games`:
  'game.night', // a night started
  'game.day', // a day started
  'game.undo', // Undo took an action back
  'game.redo', // an undone action put back
  'setup.create', // a game created
  'setup.bag', // a game created with tokens in the bag
  'setup.playAgain', // a game created for the players of a finished one
  'setup.fillBag', // the bag filled again from the setup window
  'setup.dealRandom', // the bag dealt to the seats at random
  'setup.draw', // the players' draw begun or resumed
  'setup.discovery', // the players' discovery begun
  'board.kill', // a player marked dead, other than by an execution
  'board.revive', // a player brought back
  'board.reminder', // a reminder token placed
  'board.note', // a note written on a reminder or a seat
  'board.bluffs', // the Demon's bluffs chosen
  'board.character', // a seat's character set by hand
  'board.alignment', // a seat's alignment changed
  'board.shown', // the character a player believes in set, as for the Drunk
  'board.addSeat', // a seat added
  'board.removeSeat', // a seat removed
  'board.rename', // a seat renamed
  'board.arrange', // a seat moved, swapped or laid out
  'board.ghostVote', // a ghost vote spent or given back from the seat
  'board.loose', // a Fabled, Loric or other character off the seats added or removed
  'board.grant', // an ability granted or taken back
  'board.longPress', // a long press on a token opened its reminders
  'board.showCard', // the eye opened the blank card
  'board.card', // an official card brought up, such as You are or These are your minions
  'board.bluffsWindow', // the bluffs window opened
  'board.nightOrder', // the night order reference opened
  'board.scriptSheet', // the script's characters opened beside the board
  'board.history', // the game's history window opened
  'day.sheet', // the day's window opened from the plaque
  'day.nominate', // a nomination recorded
  'day.exileCall', // an exile called on a Traveller
  'day.vote', // a hand raised or lowered in the vote panel
  'day.voteTotal', // a vote's count confirmed
  'day.cancelNomination', // a nomination taken back
  'day.block', // a player put on or taken off the block from the seat
  'day.execute', // an execution recorded
  'day.exile', // an exile recorded
  'day.timer', // the discussion timer started
  'day.timerAdjust', // time added to or taken from the discussion timer
  'end.reveal', // tokens or bluffs turned up for the spectators after the ending
  'town.share', // the town shared with other screens
  'town.joined', // another screen followed the shared town, once for a game
  'town.stop', // the shared town stopped
  'town.spectator', // the spectator window opened
  'history.open', // a saved game's page opened
  'history.replay', // a game's replay opened
  // Outside a game:
  'town.join', // a town's code entered on Home
  'town.follow', // a shared town opened on a screen that follows it
  'town.seat', // a seat taken on a screen that follows a town
  'town.watch', // a screen that follows a town chose to watch only
  'town.showCard', // the eye opened on a screen that follows a town
  'scripts.create', // a custom script saved for the first time
  'scripts.edit', // a saved custom script saved again
  'scripts.delete', // a custom script deleted
  'scripts.characterSave', // a homebrew character saved
  'scripts.characterDelete', // a homebrew character deleted
  'scripts.importFile', // a script opened from a file
  'scripts.importLink', // a script opened from a pasted link
  'scripts.importQr', // a script opened from a scanned QR code
  'scripts.linkOpened', // a script link opened in the app
  'scripts.linkMade', // a script's short link made or shown again
  'scripts.export', // a script saved as a file
  'scripts.print', // a script sent to the printer
  'history.import', // a game file imported
  'history.delete', // a saved game deleted
  'home.news', // What's new opened
  'home.about', // the About card opened on Home
  'settings.language', // the language changed
  'settings.colour', // the grimoire style changed
  'settings.feedbackMail', // Send feedback pressed
  'settings.feedbackCopy', // the contact address copied
  'settings.feedbackGithub', // the GitHub bug form link followed
  'settings.shop', // the link to buy a physical Grimoire followed
  'settings.tip', // the link to tip the developer followed
] as const
export type UsageCounter = (typeof usageCounters)[number]

export interface UsageGameStart {
  readonly script: UsageScript
  readonly seats: string
  readonly n: number
}

// A game as it stood when it ended, or when it was left without an ending. Facts only: whether it
// was a real game or a try-out is for whoever reads the totals to say, from these.
export interface UsageGameEnd {
  readonly script: UsageScript
  readonly seats: string
  readonly nights: string
  readonly minutes: string
  readonly winner: UsageWinner // `none` for a game left without an ending
  // Absent from a build that did not send them yet.
  readonly named?: string // how many seats had a typed name: none, some, most or all
  readonly actions?: string // edits recorded once the game left setup
  readonly deaths?: string // dead players at the table
  readonly n: number
  readonly joined?: number // how many of the `n` shared a town another screen followed
}

export interface UsageError {
  readonly kind: UsageErrorKind
  readonly name: string // the error's class, such as TypeError
  readonly message: string // scrubbed and cut by `scrubErrorMessage`
  readonly at?: string // the bundle file, line and column the error was thrown from
  readonly area: UsageArea
  readonly build: string
  readonly n: number
}

// One day on one device, by the device's own calendar.
export interface UsageDay {
  readonly day: string // YYYY-MM-DD, never a time
  readonly build: string // the build that was running, as Settings shows it
  readonly locale: string // the app's language
  readonly colour: string // the grimoire style
  readonly counts: Readonly<Record<string, number>>
  readonly games: Readonly<Record<string, number>>
  readonly starts: readonly UsageGameStart[]
  readonly ends: readonly UsageGameEnd[]
  // Started games not played for a day and never ended. Absent from a day an older build kept.
  readonly lefts?: readonly UsageGameEnd[]
  readonly characters: Readonly<Record<string, number>> // an official character's id, and the games it was in
  readonly errors: readonly UsageError[]
}

export interface UsageBundle {
  readonly v: typeof usageVersion
  readonly device: UsageDevice
  readonly mode: UsageMode
  readonly browser: UsageBrowser
  readonly system: UsageSystem
  readonly width: string
  readonly height: string
  readonly days: readonly UsageDay[]
}

// A day of the calendar as its count of days since 1970, or nothing for a string that is not one.
const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/
export const dayNumber = (day: string): number | undefined => {
  const parts = dayPattern.exec(day)
  if (!parts) return undefined
  const at = Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
  return new Date(at).toISOString().slice(0, 10) === day ? at / 86_400_000 : undefined
}

// The device's own day: a Storyteller's evening is one day wherever the server's clock stands.
export const localDay = (date: Date): string => {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

// An error's message may quote what it choked on, and that can be something typed: a JSON parser
// quotes the text it was given. So quoted text goes, except a property or method name where the
// browser's own wording says that is what it is. Addresses, mail addresses and long numbers go
// too, then the message is cut.
// An apostrophe inside a word opens no quote. No lookbehind: an older Safari cannot parse one.
const quoted = /(^|[^A-Za-z0-9])((?:reading|setting|evaluating) )?(['"`])((?:(?!\3).){0,200})\3/g
const code = /^[\w$.#[\]()]{1,60}$/
const domWording = /^Failed to (?:execute|construct|read|set) /
export const scrubErrorMessage = (message: string): string => {
  const flat = message.replace(/\s+/g, ' ').trim()
  const dom = domWording.test(flat)
  return flat
    .replace(quoted, (whole: string, before: string, lead: string | undefined, quote: string, inner: string) =>
      (lead !== undefined || dom) && code.test(inner) ? whole : `${before}${lead ?? ''}${quote}...${quote}`)
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>')
    .replace(/\S+@\S+\.\S+/g, '<mail>')
    .replace(/\d{5,}/g, '#')
    .slice(0, usageLimits.message)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined =>
  typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : undefined

const matching = (pattern: RegExp, value: unknown): string | undefined =>
  typeof value === 'string' && pattern.test(value) ? value : undefined

// A count is a whole number from 1, held to the limit.
const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 ? Math.min(value, usageLimits.count) : undefined

const buildPattern = /^[0-9a-f]{7}$/
const localePattern = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/
const colourPattern = /^[a-z]{3,16}$/
const characterPattern = /^[a-z]{2,24}$/
const errorNamePattern = /^[A-Za-z][A-Za-z0-9]{0,39}$/
const errorPlacePattern = /^[\w.-]{1,60}:\d{1,7}:\d{1,7}$/
// A device with no service worker yet has no build to name.
export const noBuild = 'none'
const build = (value: unknown): string => matching(buildPattern, value) ?? noBuild

const counters = (value: unknown, known: (name: string) => boolean, most: number): Record<string, number> => {
  const kept: Record<string, number> = {}
  if (!isRecord(value)) return kept
  let taken = 0
  for (const [name, times] of Object.entries(value)) {
    const n = count(times)
    if (n === undefined || !known(name) || taken >= most) continue
    kept[name] = n
    taken += 1
  }
  return kept
}

const isCounter = (name: string): boolean => (usageCounters as readonly string[]).includes(name)

const list = <T>(value: unknown, most: number, read: (entry: Record<string, unknown>) => T | undefined): T[] => {
  if (!Array.isArray(value)) return []
  const kept: T[] = []
  for (const entry of value) {
    if (kept.length >= most) break
    const one = isRecord(entry) ? read(entry) : undefined
    if (one !== undefined) kept.push(one)
  }
  return kept
}

const start = (entry: Record<string, unknown>): UsageGameStart | undefined => {
  const script = oneOf(usageScripts, entry.script)
  const seated = oneOf(usageSeats, entry.seats)
  const n = count(entry.n)
  return script && seated && n ? { script, seats: seated, n } : undefined
}

const end = (entry: Record<string, unknown>): UsageGameEnd | undefined => {
  const began = start(entry)
  const reached = oneOf(usageNights, entry.nights)
  const played = oneOf(usageMinutes, entry.minutes)
  const winner = oneOf(usageWinners, entry.winner)
  if (!began || !reached || !played || !winner) return undefined
  const { n, ...table } = began
  const named = oneOf(usageNamed, entry.named)
  const made = oneOf(usageActions, entry.actions)
  const dead = oneOf(usageDeaths, entry.deaths)
  const joined = count(entry.joined)
  return {
    ...table, nights: reached, minutes: played, winner,
    ...(named ? { named } : {}), ...(made ? { actions: made } : {}), ...(dead ? { deaths: dead } : {}),
    n, ...(joined ? { joined: Math.min(joined, n) } : {}),
  }
}

const error = (entry: Record<string, unknown>): UsageError | undefined => {
  const kind = oneOf(usageErrorKinds, entry.kind)
  const name = matching(errorNamePattern, entry.name)
  const area = oneOf(usageAreas, entry.area)
  const n = count(entry.n)
  if (!kind || !name || !area || !n || typeof entry.message !== 'string') return undefined
  const at = matching(errorPlacePattern, entry.at)
  return { kind, name, message: scrubErrorMessage(entry.message), ...(at ? { at } : {}), area, build: build(entry.build), n }
}

// How many rows a day becomes in the host's store: one for the day, one for each thing counted.
export const dayPoints = (day: UsageDay): number =>
  1 + Object.keys(day.counts).length + day.starts.length + day.ends.length + (day.lefts?.length ?? 0) + Object.keys(day.characters).length + day.errors.length

const day = (entry: Record<string, unknown>, today: number): UsageDay | undefined => {
  const name = typeof entry.day === 'string' ? entry.day : ''
  const at = dayNumber(name)
  // A device ahead of the server's clock is already in tomorrow.
  if (at === undefined || at > today + 1 || at < today - usageLimits.days) return undefined
  const locale = matching(localePattern, entry.locale)
  const colour = matching(colourPattern, entry.colour)
  if (!locale || !colour) return undefined
  const counts = counters(entry.counts, isCounter, usageCounters.length)
  return {
    day: name,
    build: build(entry.build),
    locale,
    colour,
    counts,
    // A counter is in `games` only beside its count, and never says more games than times.
    games: counters(entry.games, (counter) => counts[counter] !== undefined, usageCounters.length),
    starts: list(entry.starts, usageLimits.tuples, start),
    ends: list(entry.ends, usageLimits.tuples, end),
    lefts: list(entry.lefts, usageLimits.tuples, end),
    characters: counters(entry.characters, (id) => characterPattern.test(id), usageLimits.characters),
    errors: list(entry.errors, usageLimits.errors, error),
  }
}

// What the Worker keeps of what it was sent, or nothing when it is not a bundle. Every field is
// rebuilt from the lists above: an unknown field, counter or value is left behind, a count past
// its limit is held to it, and days stop once the bundle would pass the rows one request may
// write. `today` is the server's day, which a day in the bundle must be near.
export const readUsage = (value: unknown, today: string): UsageBundle | undefined => {
  const now = dayNumber(today)
  if (now === undefined || !isRecord(value) || value.v !== usageVersion) return undefined
  const device = oneOf(usageDevices, value.device)
  const mode = oneOf(usageModes, value.mode)
  const browser = oneOf(usageBrowsers, value.browser)
  const system = oneOf(usageSystems, value.system)
  const width = oneOf(usageWidths, value.width)
  const height = oneOf(usageHeights, value.height)
  if (!device || !mode || !browser || !system || !width || !height) return undefined
  const days: UsageDay[] = []
  const seen = new Set<string>()
  let points = 0
  for (const one of list(value.days, usageLimits.days, (entry) => day(entry, now))) {
    if (seen.has(one.day)) continue
    points += dayPoints(one)
    if (points > usageLimits.points) break
    seen.add(one.day)
    days.push(one)
  }
  return { v: usageVersion, device, mode, browser, system, width, height, days }
}
