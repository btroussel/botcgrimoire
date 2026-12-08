// What a recorded batch counts (docs/store.md, Usage counts). Every edit the Storyteller makes
// passes through the store's append, so the features of the board are counted here by the kind
// of edit, once per batch, and a game's start and end are read off the board on either side.
import { characters } from '../content'
import type { Payload } from '../engine'
import { elapsedPlayTime } from './gameTiming'
import type { Session } from './session'
import { boardOf } from './session'
import { countUse, gameEnded, gameStarted, usageCounting } from './usage'
import type { UsageCounter, UsageScript } from './usageProtocol'
import { minuteRange, nightRange, seatRange, usageScripts } from './usageProtocol'

const byKind: Partial<Record<Payload['kind'], UsageCounter>> = {
  nominate: 'day.nominate',
  vote: 'day.vote',
  unvote: 'day.vote',
  setVoteTotal: 'day.voteTotal',
  cancelNomination: 'day.cancelNomination',
  markForExecution: 'day.block',
  execute: 'day.execute',
  exile: 'day.exile',
  kill: 'board.kill',
  revive: 'board.revive',
  placeToken: 'board.reminder',
  setNote: 'board.note',
  setBluffs: 'board.bluffs',
  setCharacter: 'board.character',
  setAlignment: 'board.alignment',
  setShown: 'board.shown',
  addSeat: 'board.addSeat',
  removeSeat: 'board.removeSeat',
  renameSeat: 'board.rename',
  moveSeat: 'board.arrange',
  placeSeat: 'board.arrange',
  setGhostVote: 'board.ghostVote',
  addLoose: 'board.loose',
  removeLoose: 'board.loose',
  grant: 'board.grant',
  revoke: 'board.grant',
}

export const counterOf = (payload: Payload): UsageCounter | undefined => {
  if (payload.kind === 'phase') return payload.to === 'night' ? 'game.night' : payload.to === 'day' ? 'game.day' : undefined
  if (payload.kind === 'nominate' && payload.exile) return 'day.exileCall'
  if (payload.kind === 'placeToken' && payload.note !== undefined) return 'board.note'
  return byKind[payload.kind]
}

// An edition by its id; every custom script is only `custom`.
export const usageScript = (script: Session['game']['script']): UsageScript =>
  typeof script === 'string' && (usageScripts as readonly string[]).includes(script) ? script as UsageScript : 'custom'

// The official characters in play: on the seats and off them, never a homebrew id.
const officialPattern = /^[a-z]{2,24}$/
export const officialInPlay = (session: Session): readonly string[] => {
  const board = boardOf(session)
  const ids = new Set<string>()
  for (const id of [...board.seats.map((seat) => seat.character), ...board.loose]) {
    if (characters.has(id) && officialPattern.test(id)) ids.add(id)
  }
  return [...ids]
}

// Edits a gesture makes on the way to another: confirming or taking back a vote also moves the
// block and the ghost votes, and an execution also kills. Those count only when made on their own.
const ridesAlong = (kind: Payload['kind'], kinds: ReadonlySet<Payload['kind']>): boolean =>
  ((kind === 'setGhostVote' || kind === 'markForExecution') && (kinds.has('setVoteTotal') || kinds.has('cancelNomination')))
  || (kind === 'kill' && kinds.has('execute'))

// Counts an accepted batch. A game starts the first time it leaves setup, and ends when its
// ending is recorded; the usage store keeps which games it has counted, so undoing and doing
// again counts neither twice. `dealt` leaves out the tokens the deal places, which are setup,
// not the board's features.
export const countEdits = (before: Session | undefined, after: Session | undefined, payloads: readonly Payload[], dealt = false): void => {
  if (!usageCounting() || !before || !after || before.game.id !== after.game.id || after.game.log.length <= before.game.log.length) return
  const game = after.game.id
  const counted = new Set<UsageCounter>()
  const kinds = new Set(payloads.map((payload) => payload.kind))
  for (const payload of payloads) {
    if ((dealt && payload.kind !== 'phase') || ridesAlong(payload.kind, kinds)) continue
    const name = counterOf(payload)
    if (name && !counted.has(name)) {
      counted.add(name)
      countUse(name, game)
    }
  }
  const script = usageScript(after.game.script)
  if (kinds.has('phase') && boardOf(before).clock.phase === 'setup' && boardOf(after).clock.phase !== 'setup') {
    gameStarted(game, { script, seats: seatRange(boardOf(after).seats.length) }, officialInPlay(after))
  }
  if (kinds.has('endGame')) {
    const board = boardOf(after)
    gameEnded(game, {
      script,
      seats: seatRange(board.seats.length),
      nights: nightRange(board.clock.night),
      minutes: minuteRange((elapsedPlayTime(after.game) ?? 0) / 60_000),
      winner: board.result?.winner ?? 'none',
    })
  }
}
