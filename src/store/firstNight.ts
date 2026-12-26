import type { CharacterId } from '../content'
import { character, isEmptySeat } from '../content'
import type { Grimoire } from '../engine'
import { inPlay } from '../engine'

// Below seven players, Travellers not counted, the Minions and Demon never learn each other and
// the Demon gets no bluffs. An empty seat still counts: it is a player not yet dealt.
export const evilLearnsTeam = (board: Grimoire): boolean =>
  board.seats.filter(seat => character(seat.character).team !== 'traveller').length >= 7

// The night sheet sets each reminder the Storyteller points at in capitals between asterisks
// (*TOWNSFOLK* and *WRONG*, *RED HERRING*), so a character's own reminder named in its first-night
// step is one that night uses. The English step is read in every language, since a reminder's
// name is its English id. Nothing is placed or chosen: the list only says which tokens to have out.
export const firstNightReminders = (id: CharacterId): readonly string[] => {
  const own = character(id)
  const named = new Set([...(own.firstNightReminder ?? '').matchAll(/\*([^*]+)\*/g)].map(match => match[1]!.trim().toUpperCase()))
  return own.reminders.filter(reminder => named.has(reminder.name.toUpperCase())).map(reminder => reminder.name)
}

export interface FirstNightTokens {
  readonly character: CharacterId
  readonly reminders: readonly string[]
}

// The characters in play whose first night uses reminders of their own, in first-night order.
export const firstNightTokens = (board: Grimoire): readonly FirstNightTokens[] =>
  inPlay(board)
    .filter(id => !isEmptySeat(id))
    .map(id => ({ character: id, reminders: firstNightReminders(id) }))
    .filter(entry => entry.reminders.length > 0)
    .sort((a, b) => (character(a.character).ordinals.first ?? Infinity) - (character(b.character).ordinals.first ?? Infinity))

// Whether the first night has anything to set out: the Demon's bluffs or a reminder.
export const wantsFirstNight = (board: Grimoire): boolean => evilLearnsTeam(board) || firstNightTokens(board).length > 0
