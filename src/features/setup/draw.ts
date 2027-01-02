// The players draw their own tokens: the bag lies face down, each player in seating order takes
// one, and the Storyteller deals what they took. Until the deal nothing is on the board, so a
// draw can stop and resume, and the Storyteller can deal the rest at random instead.
import { character as characterOf, emptySeat, gameText, isEmptySeat, isLoose } from '../../content'
import type { CharacterId, Locale, Team } from '../../content'
import { isIdentityMarker, markedCharacters } from '../../engine'
import type { Grimoire, Payload, Seat, SeatId } from '../../engine'
import type { Draw, DrawToken } from '../../store'
import type { BagRole } from './randomBag'
import { shuffled } from './randomBag'
import { dealing, seatedCharacters, sideOf, teamOf } from './setup'

// These players never see their own token: theirs shows a character of this team instead.
// The Marionette takes no token from the bag: an extra Townsfolk sits in its place, as on paper.
const disguises: Readonly<Record<string, Team>> = { drunk: 'townsfolk', lunatic: 'demon' }

// A Lunatic believes they are the Demon in play, a Drunk a Townsfolk nobody holds. A script short
// of those still gets a character of the team rather than the true token.
const believed = (character: CharacterId, roles: readonly BagRole[], present: ReadonlySet<CharacterId>,
  used: ReadonlySet<CharacterId>, random: () => number): CharacterId | undefined => {
  const team = disguises[character]
  if (!team) return undefined
  const candidates = shuffled(roles.filter(role => role.team === team && !used.has(role.id)), random)
  return (candidates.find(role => present.has(role.id) === (team === 'demon')) ?? candidates[0])?.id
}

// What the Storyteller may pick instead: a character of the team that no other token shows,
// and for a Townsfolk one nobody holds. A Lunatic may be shown any Demon, the real one or not.
const believable = (character: CharacterId, roles: readonly BagRole[], present: ReadonlySet<CharacterId>,
  used: ReadonlySet<CharacterId>): readonly CharacterId[] => {
  const team = disguises[character]
  return team ? [...new Set(roles.filter(role => role.team === team && !used.has(role.id)
    && (team === 'demon' || !present.has(role.id))).map(role => role.id))] : []
}

interface Chosen { readonly character: CharacterId; readonly shown: CharacterId; readonly chosen: true }

// A choice stays while the bag still has a token of its character and what it shows is still
// free. Earlier choices win, so of two that show the same character only the first stays.
const keptChoices = (seated: readonly CharacterId[], roles: readonly BagRole[], present: ReadonlySet<CharacterId>,
  kept: readonly DrawToken[]) => {
  const used = new Set<CharacterId>()
  const left = [...seated]
  const chosen = kept.flatMap((token): Chosen[] => {
    const at = left.indexOf(token.character)
    if (!token.chosen || !token.shown || at < 0 || !believable(token.character, roles, present, used).includes(token.shown)) return []
    left.splice(at, 1)
    used.add(token.shown)
    return [{ character: token.character, shown: token.shown, chosen: true }]
  })
  return { chosen, left, used }
}

// What the Storyteller picked while choosing the characters, one per disguised character, as
// the tokens `fillBag` keeps.
export const chosenTokens = (shows: ReadonlyMap<CharacterId, CharacterId>): readonly DrawToken[] =>
  [...shows].map(([character, shown]) => ({ character, shown, chosen: true }))

export const withShown = (shows: ReadonlyMap<CharacterId, CharacterId>, character: CharacterId, shown: CharacterId | undefined) => {
  const next = new Map(shows)
  if (shown) next.set(character, shown)
  else next.delete(character)
  return next
}

// The bag's Drunks and Lunatics while the characters are chosen, each with what
// the Storyteller picked it shows, if that still fits the bag, and what it could show.
export const bagDisguises = (bag: readonly CharacterId[], roles: readonly BagRole[], shows: ReadonlyMap<CharacterId, CharacterId>,
  settled: readonly DrawToken[] = []) => {
  const seated = [...seatedCharacters(bag)]
  const present = new Set([...seated, ...settled.flatMap(token => token.shown ?? [])])
  // A player who has their token has seen what it shows, so there is nothing left to choose.
  for (const { character } of settled) {
    const at = seated.indexOf(character)
    if (at >= 0) seated.splice(at, 1)
  }
  const { chosen } = keptChoices(seated, roles, present, chosenTokens(shows))
  return [...new Set(seated.filter(id => disguises[id]))].map(character => ({
    character,
    chosen: chosen.find(token => token.character === character)?.shown,
    choices: believable(character, roles, present, new Set(chosen.flatMap(token => token.character === character ? [] : [token.shown]))),
  }))
}

// `inPlay` holds the characters already on the board, which a disguise avoids like the bag's own.
// `kept` holds the Storyteller's choices, which go in first so the random picks avoid them.
export const fillBag = (bag: readonly CharacterId[], roles: readonly BagRole[] = [], random = Math.random,
  inPlay: readonly CharacterId[] = [], kept: readonly DrawToken[] = []): Draw | undefined => {
  const seated = seatedCharacters(bag)
  const present = new Set([...seated, ...inPlay])
  const { chosen, left, used } = keptChoices(seated, roles, present, kept)
  const tokens = shuffled([...chosen, ...left.map((character): DrawToken => {
    const shown = believed(character, roles, present, used, random)
    if (!shown) return { character }
    used.add(shown)
    return { character, shown }
  })], random)
  return tokens.length ? { tokens } : undefined
}

const emptySeats = (g: Grimoire): ReadonlySet<SeatId> => new Set(g.seats.filter(seat => isEmptySeat(seat.character)).map(seat => seat.id))

// A token held by a seat that was since removed or given a character is back in the bag.
const holders = (g: Grimoire, draw: Draw): readonly (SeatId | undefined)[] => {
  const empty = emptySeats(g)
  return draw.tokens.map(token => token.seat && empty.has(token.seat) ? token.seat : undefined)
}

// The tokens players have taken, which are theirs, and those still face down in the bag.
export const bagContents = (g: Grimoire, draw: Draw) => {
  const held = holders(g, draw)
  return { taken: draw.tokens.filter((_, i) => held[i] !== undefined), faceDown: draw.tokens.filter((_, i) => held[i] === undefined) }
}

// The bag as the board leaves it. A character put on a seat by hand takes the place of its own
// token, or of another from its team, else of a Townsfolk. Whatever is still over, as when a seat was
// removed, comes off the Townsfolk, then off anyone but the Demon, so a deal never leaves the Demon
// out by chance. Clearing the seat brings the token back, until a player draws.
export const bagFor = (g: Grimoire, draw: Draw | undefined, roles: readonly BagRole[] = []): Draw | undefined => {
  const open = emptySeats(g).size
  if (!draw || open === 0) return undefined
  const team = teamOf(roles)
  const taken = new Set(bagContents(g, draw).taken)
  const tokens = [...draw.tokens]
  const takeOut = (fits: (id: CharacterId) => boolean): boolean => {
    const at = tokens.length > open ? tokens.findIndex(token => !taken.has(token) && fits(token.character)) : -1
    if (at >= 0) tokens.splice(at, 1)
    return at >= 0
  }
  const others = g.seats.filter(seat => !isEmptySeat(seat.character)).map(roleOf).filter(role => !takeOut(id => id === role))
  const townsfolk = (id: CharacterId) => team(id) === 'townsfolk'
  // A Marionette never had a token here, so its seat leaves the other Minions alone.
  for (const role of others) if (isLoose(role) || !takeOut(id => team(id) === team(role))) takeOut(townsfolk)
  while (takeOut(townsfolk) || takeOut(id => team(id) !== 'demon')) { /* one token at a time */ }
  return { tokens }
}

// Who a seat really is: the Drunk sits as the character its player saw, under Is The Drunk. The
// Marionette takes no token from the bag, so its seat counts as the Townsfolk it sits as.
const roleOf = (seat: Seat): CharacterId => markedCharacters(seat).find(id => !isLoose(id)) ?? seat.character

// The players the bag was never for: a Traveller comes on top of the usual counts, and a Marionette
// seated by hand has no token there. They keep their seats whatever the bag becomes.
export const besideBag = (g: Grimoire, roles: readonly BagRole[] = []): ReadonlySet<SeatId> => {
  const team = teamOf(roles)
  return new Set(g.seats.filter(seat => !isEmptySeat(seat.character) && (isLoose(seat.character) || team(seat.character) === 'traveller')).map(seat => seat.id))
}

// The tokens that have left the bag, each with its seat: on the board, or drawn by a player.
export const settledTokens = (g: Grimoire, draw: Draw | undefined, roles: readonly BagRole[] = []): readonly DrawToken[] => [
  ...g.seats.filter(seat => !isEmptySeat(seat.character) && !besideBag(g, roles).has(seat.id)).map((seat): DrawToken => {
    const character = roleOf(seat)
    const shown = character === seat.character ? seat.shown : seat.character
    return { character, seat: seat.id, ...(shown ? { shown } : {}) }
  }),
  ...(draw ? bagContents(g, draw).taken : []),
]

// The table after its characters are picked again. A player whose character is still among them
// keeps it; the others give theirs back, and what nobody holds is the new bag. `kept` holds what
// the Storyteller chose for the disguises, as in `fillBag`.
export const recast = (g: Grimoire, draw: Draw | undefined, cast: readonly CharacterId[], roles: readonly BagRole[] = [],
  kept: readonly DrawToken[] = [], random = Math.random): { readonly events: readonly Payload[]; readonly draw: Draw | undefined } => {
  const left = [...seatedCharacters(cast)]
  const staying = settledTokens(g, draw, roles).filter(({ character }) => {
    const at = left.indexOf(character)
    if (at >= 0) left.splice(at, 1)
    return at >= 0
  })
  const seats = new Set([...staying.map(token => token.seat), ...besideBag(g, roles)])
  const empty = emptySeats(g)
  const events = g.seats.filter(seat => !empty.has(seat.id) && !seats.has(seat.id)).flatMap((seat): Payload[] => [
    { kind: 'setCharacter', seat: seat.id, to: emptySeat, alignment: 'good' },
    // What named the character that left goes with it; any other reminder is the Storyteller's.
    ...(seat.shown ? [{ kind: 'setShown', seat: seat.id } as const] : []),
    ...seat.tokens.filter(token => isIdentityMarker(token.def)).map(({ placedBy }): Payload => ({ kind: 'removeToken', placedBy })),
  ])
  const seen = staying.flatMap(token => [token.character, ...(token.shown ? [token.shown] : [])])
  const tokens = [...staying.filter(token => token.seat && empty.has(token.seat)), ...(fillBag(left, roles, random, seen, kept)?.tokens ?? [])]
  // With one token left for one seat there is nothing to deal: it goes there.
  const open = g.seats.filter(seat => !seats.has(seat.id))
  const last = tokens.length === 1 && open.length === 1 && g.seats.length > 1 ? tokens[0] : undefined
  if (last && !last.seat) return { events: [...events, ...dealToken(dealing(roles), open[0]!.id, last)], draw: undefined }
  return { events, draw: tokens.length ? { tokens } : undefined }
}

// Who draws, in seating order: the empty seats that hold a token, and as many of the others as
// there are tokens left.
export const drawTurns = (g: Grimoire, draw: Draw): readonly SeatId[] => {
  const empty = emptySeats(g)
  const holding = new Set(holders(g, draw).filter(seat => seat !== undefined))
  let left = draw.tokens.length - holding.size
  const turns: SeatId[] = []
  for (const seat of g.seats) {
    if (empty.has(seat.id) && (holding.has(seat.id) || left-- > 0)) turns.push(seat.id)
  }
  return turns
}

// A bag with fewer tokens than empty seats runs out before every seat has drawn.
export const drawRunsShort = (g: Grimoire, draw: Draw): boolean => emptySeats(g).size > drawTurns(g, draw).length

// The first player still to draw, or undefined once everyone has.
export const nextDrawer = (g: Grimoire, draw: Draw): SeatId | undefined => {
  const holding = new Set(holders(g, draw))
  return drawTurns(g, draw).find(seat => !holding.has(seat))
}

// Only display values leave this projection: which places are still free, and the character
// this player's token shows them, never their disguise's truth or what lies under any other.
export const drawPlayer = (g: Grimoire, draw: Draw, cursor: string, locale: Locale, roles: readonly BagRole[] = []) => {
  const turns = drawTurns(g, draw)
  const index = turns.findIndex(seat => seat === cursor)
  const seat = g.seats.find(s => s.id === cursor)
  if (index < 0 || !seat) return undefined
  const held = holders(g, draw)
  const taken = held.indexOf(seat.id)
  const turn = {
    id: seat.id,
    name: seat.name,
    number: index + 1,
    total: turns.length,
    next: turns[index + 1],
    free: held.map(holder => holder === undefined),
  }
  const token = draw.tokens[taken]
  if (!token) return turn
  const character = token.shown ?? token.character
  const role = gameText(locale).role(character)
  return { ...turn, character, alignment: sideOf(roles)(character), roleName: role.name, ability: role.ability }
}

export type DrawPlayer = NonNullable<ReturnType<typeof drawPlayer>>

// A player corrects their own name as they draw; an emptied field changes nothing.
export const drawerRename = (seat: SeatId, previous: string, draft: string): Payload | undefined => {
  const name = draft.trim()
  return name && name !== previous ? { kind: 'renameSeat', seat, name } : undefined
}

export const takeToken = (g: Grimoire, draw: Draw, seat: SeatId, at: number): Draw | undefined => {
  const held = holders(g, draw)
  if (held[at] !== undefined || held.includes(seat) || !draw.tokens[at] || !drawTurns(g, draw).includes(seat)) return undefined
  return { tokens: draw.tokens.map((token, i) => i === at ? { ...token, seat } : token) }
}

// A disguised token lands as in a paper grimoire: the Drunk as the character their player saw,
// under its global reminder Is The Drunk, on the side it really plays. A Marionette token left in
// a bag filled by an older version lands the same way, evil. The Lunatic has no such reminder,
// so it keeps its token and records the Demon it was shown.
const dealToken = (deal: ReturnType<typeof dealing>, seat: SeatId, token: DrawToken): Payload[] => {
  if (!token.shown) return [deal(seat, token.character)]
  const marker = characterOf(token.character).reminders.find(reminder => reminder.global)
  if (!marker) return [deal(seat, token.character), { kind: 'setShown', seat, to: token.shown }]
  return [deal(seat, token.shown, token.character), { kind: 'placeToken', token: [token.character, marker.name], seat }]
}

// Only the players who drew get a character: a night started before the deal still gives each of
// them the token they saw, and leaves what is face down undealt.
export const dealTaken = (g: Grimoire, draw: Draw, roles: readonly BagRole[] = []): readonly Payload[] => {
  const held = holders(g, draw)
  const deal = dealing(roles)
  return draw.tokens.flatMap((token, i) => {
    const seat = held[i]
    return seat ? dealToken(deal, seat, token) : []
  })
}

// Each player gets the token they took. The others go to the remaining empty seats at random,
// which is the whole deal when nobody drew.
export const dealDraw = (g: Grimoire, draw: Draw, random = Math.random, roles: readonly BagRole[] = []): readonly Payload[] => {
  const held = holders(g, draw)
  const kept = new Map(draw.tokens.flatMap((token, i) => {
    const seat = held[i]
    return seat ? [[seat, token] as const] : []
  }))
  const rest = shuffled(draw.tokens.filter((_, i) => held[i] === undefined), random)
  const deal = dealing(roles)
  let next = 0
  return g.seats.filter(seat => isEmptySeat(seat.character)).flatMap(seat => {
    const token = kept.get(seat.id) ?? rest[next++]
    return token ? dealToken(deal, seat.id, token) : []
  })
}
