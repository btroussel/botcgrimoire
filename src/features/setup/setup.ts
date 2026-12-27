import { character, emptySeat, isDefaultSeat, isLoose, teams, teamSide } from '../../content'
import type { Alignment, CharacterId, Team } from '../../content'
import { baseCounts, mintSeatId } from '../../engine'
import type { Payload, SeatId } from '../../engine'
import type { BagRole } from './randomBag'

// The Fabled and Loric a script lists, selected from the start since its author put them there.
export const scriptLoose = (roles: readonly BagRole[]): readonly CharacterId[] =>
  roles.filter(role => role.team === 'fabled' || role.team === 'loric').map(role => role.id)

export const seatedCharacters = (bag: readonly CharacterId[]): readonly CharacterId[] => bag.filter(id => !isLoose(id))

// A bag as the script sheet lists it, team by team, so what is in it reads the same everywhere.
export const inSheetOrder = (bag: readonly CharacterId[], roles: readonly BagRole[]): readonly CharacterId[] => {
  const order = teams.flatMap(team => roles.filter(role => role.team === team).map(role => role.id))
  return [...bag].sort((a, b) => order.indexOf(a) - order.indexOf(b))
}

// Legion and Village Idiot are meant to repeat, so their count controls come with the first
// token. Any other seated character can repeat too, from a long press, and shows the controls
// once it has a second token, so a repeat is always seen and easy to undo.
const meantToRepeat: ReadonlySet<string> = new Set(['legion', 'villageidiot'])
export const showsCopies = (id: CharacterId, inBag: number): boolean =>
  inBag > 0 && !isLoose(id) && (inBag > 1 || meantToRepeat.has(id))

// The ordinary team counts the bag aims for, the same ones Shuffle deals: the base table up to
// fifteen, Travellers for each player past it. Below five no team has a target. Lil' Monsta
// and the Marionette sit outside the seats, so a selected Lil' Monsta gives the Demon's seat to
// an extra Minion, and a Marionette gives its Minion's seat to an extra Townsfolk.
export const dealTarget = (count: number, bag: readonly CharacterId[] = []): Readonly<Partial<Record<Team, number>>> => {
  const base = baseCounts(Math.min(count, 15))
  if (!base) return {}
  const monsta = bag.some(id => id === 'lilmonsta') ? 1 : 0
  const marionette = bag.some(id => id === 'marionette') ? 1 : 0
  return { townsfolk: base.townsfolk + marionette, outsider: base.outsiders, minion: base.minions + monsta - marionette,
    demon: base.demon - monsta, ...(count > 15 ? { traveller: count - 15 } : {}) }
}

export const trimBag = (bag: readonly CharacterId[], count: number): readonly CharacterId[] => {
  let seats = 0
  return bag.filter(id => isLoose(id) || seats++ < count)
}

// Play again keeps each place's seat from the game before, so a player's phone holding a seat in a
// shared town still holds it in the next game; a bigger table's extra places are new seats.
export const openingEvents = (names: readonly string[], kept: readonly SeatId[] = []): readonly Payload[] => names.map((name, at) => ({
  kind: 'addSeat', seat: kept[at] ?? mintSeatId(), name, at, character: emptySeat, alignment: 'good',
}))

// Play again seats the players of the game it came from, in their order, the extra seats of a
// bigger table numbered. A default name is a place, not a player, so it takes its new number.
export const tableNames = (players: readonly string[], count: number, numbered: (n: number) => string): readonly string[] =>
  Array.from({ length: count }, (_, i) => {
    const name = players[i]
    return name !== undefined && !isDefaultSeat(name) ? name : numbered(i + 1)
  })

// A loose character is never dealt to a seat, so it goes straight to the board, once.
export const looseEvents = (bag: readonly CharacterId[]): readonly Payload[] =>
  [...new Set(bag.filter(isLoose))].map((id): Payload => ({ kind: 'addLoose', character: id }))

// A homebrew character's team comes from the script.
export const teamOf = (roles: readonly BagRole[] = []) => {
  const teams = new Map(roles.map(role => [role.id, role.team]))
  return (id: CharacterId): Team => teams.get(id) ?? character(id).team
}

// A dealt character starts on its team's side.
export const sideOf = (roles: readonly BagRole[] = []) => {
  const team = teamOf(roles)
  return (id: CharacterId): Alignment => teamSide(team(id)) ?? 'good'
}

// A seat takes the side of the character it really is, which a disguise's token is not.
export const dealing = (roles: readonly BagRole[] = []) => {
  const side = sideOf(roles)
  return (seat: SeatId, to: CharacterId, really: CharacterId = to): Payload => ({ kind: 'setCharacter', seat, to, alignment: side(really) })
}
