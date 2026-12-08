import { game, grant, kill, setShown, token } from '../../engine/testing/board'
import type { Event, Payload, SeatId } from '../../engine'
import { apply, asEventId } from '../../engine'
import { asCharacterId, registerHomebrew, scriptHomebrew } from '../../content'
import { deserialize, newGame, serialize } from '../../store/saved'
import { appendAll, boardOf, openSession, redo, undo } from '../../store/session'
import { boardView } from './board'
import { bluffChoices, byTeam, characterGroups, edits, reminderGroups, roster, writtenNotes } from './seat'

const characterIds = (...ids: readonly string[]) => ids.map(asCharacterId)
const manual = (payload: Payload): Event => ({ ...payload, id: asEventId(100), audience: 'storyteller', manual: true })

const table = () =>
  game()
    .seat('Ann', 'imp')
    .seat('Bob', 'poisoner')
    .seat('Cat', 'drunk', { shown: 'empath' })
    .seat('Dan', 'chef')
    .seat('Eve', 'washerwoman')


describe('the pickers', () => {
  test('the roster is the script plus its Travellers, grouped by team in the fixed order', () => {
    const ids = roster('tb')
    expect(ids).toContain('imp')
    expect(ids).toContain('scapegoat')
    expect(ids).not.toContain('angel')
    const groups = characterGroups('tb')
    expect(groups.map((g) => g.team)).toEqual(['townsfolk', 'outsider', 'minion', 'demon', 'traveller'])
  })

  test('an id this build does not know is not offered', () => {
    const script = { kind: 'custom', name: 'Later', items: [{ id: '_meta', name: 'Later' }, 'imp', 'nightowl', 'chef'] } as const
    expect(roster(script)).toEqual(['imp', 'chef'])
  })

  test('characters by team follow the team order and drop empty teams', () => {
    expect(byTeam(characterIds('imp', 'chef', 'scapegoat', 'poisoner', 'washerwoman'))).toEqual([
      { team: 'townsfolk', ids: ['chef', 'washerwoman'] },
      { team: 'minion', ids: ['poisoner'] },
      { team: 'demon', ids: ['imp'] },
      { team: 'traveller', ids: ['scapegoat'] },
    ])
    expect(byTeam([])).toEqual([])
  })

  test('reminders separate characters in play from the rest of the script without duplicates', () => {
    const { g } = table().build()
    const groups = reminderGroups(g, 'en')
    expect(groups.map((group) => group.key)).toEqual(['inPlay', 'notInPlay'])
    expect(groups[0]?.entries.map((e) => e.character)).toEqual(['washerwoman', 'washerwoman', 'drunk', 'poisoner', 'imp'])
    const rest = groups[1]!.entries
    expect(rest.some((e) => e.character === 'poisoner')).toBe(false)
    expect(rest.some((e) => e.character === 'baron')).toBe(false)
    expect(rest.some((e) => e.character === 'fortuneteller')).toBe(true)
    const keys = groups.flatMap((group) => group.entries.map((entry) => entry.key))
    expect(new Set(keys).size).toBe(keys.length)
  })

  test('the reminder picker lists the characters in play first', () => {
    const { g } = table().build()
    const groups = reminderGroups(g, 'en')
    expect(groups[0]?.key).toBe('inPlay')
    expect(groups[0]?.entries.map((e) => e.character)).toContain('poisoner')
    expect(groups[0]?.entries.map((e) => e.character)).toContain('washerwoman')
  })

  test('dead characters and granted abilities stay in play, while shown characters do not', () => {
    const { g } = game().seat('Ann', 'drunk', { shown: 'washerwoman' }).seat('Bob', 'poisoner')
      .night(1, [kill('Bob'), grant('Ann', 'monk', 'storyteller')]).build()
    const groups = reminderGroups(g, 'en')
    const playing = groups[0]!.entries.map((entry) => entry.character)
    expect(playing).toContain('poisoner')
    expect(playing).toContain('monk')
    expect(playing).not.toContain('washerwoman')
    expect(groups[1]!.entries.some((entry) => entry.character === 'washerwoman')).toBe(true)
  })

  test('bluffs offer only out-of-play Townsfolk and Outsiders and work without a Demon', () => {
    const { g } = table().build()
    const choices = bluffChoices(g)
    expect(choices).toHaveLength(14)
    expect(choices).toEqual(expect.arrayContaining(['empath', 'monk', 'recluse']))
    for (const occupied of ['chef', 'drunk', 'washerwoman']) expect(choices).not.toContain(occupied)
    for (const excluded of ['poisoner', 'spy', 'scarletwoman', 'baron', 'imp', 'thief', 'bureaucrat', 'gunslinger', 'beggar', 'scapegoat']) expect(choices).not.toContain(excluded)
    const noDemon = game().seat('Dan', 'chef').build()
    expect(bluffChoices(noDemon.g)).not.toContain('chef')
    expect(bluffChoices(noDemon.g)).toContain('monk')
  })

  test('bluffs exclude dead characters and ability annotations but allow shown characters', () => {
    const { g } = game().seat('Ann', 'drunk', { shown: 'washerwoman' }).seat('Bob', 'chef')
      .night(1, [kill('Bob'), grant('Ann', 'monk', 'storyteller')]).build()
    const choices = bluffChoices(g)
    expect(choices).not.toContain('chef')
    expect(choices).not.toContain('monk')
    expect(choices).toContain('washerwoman')
  })

  test('a Drunk sitting as a Townsfolk under Is The Drunk is in play, and so is that Townsfolk', () => {
    const { g } = game().seat('Ann', 'empath').add(token('storyteller', 'drunk/Is The Drunk', 'Ann')).build()
    const choices = bluffChoices(g)
    expect(choices).not.toContain('drunk')
    expect(choices).not.toContain('empath')
    expect(reminderGroups(g, 'en')[0]?.entries.map(entry => entry.reminder)).toContain('Is The Drunk')
  })

  test('custom-script bluffs respect bundled and homebrew character teams', () => {
    const { g } = game({ kind: 'custom', name: 'Custom bluffs', items: [
      'chef', 'beggar', 'poisoner', 'imp', { id: 'thief' },
      { id: 'guest', name: 'Guest', team: 'traveller', ability: 'A visitor.' },
      { id: 'host', name: 'Host', team: 'townsfolk', ability: 'A local.' },
      { id: 'visitor', name: 'Visitor', team: 'outsider', ability: 'A local outsider.' },
      { id: 'henchman', name: 'Henchman', team: 'minion', ability: 'An evil helper.' },
      { id: 'monster', name: 'Monster', team: 'demon', ability: 'An evil leader.' },
    ] }).build()
    expect(bluffChoices(g)).toEqual(['chef', 'host', 'visitor'])
  })
})

describe('the edits', () => {
  test('a note is a token with nothing behind it, on a seat', () => {
    expect(edits.placeNote('Claimed Chef', 'x' as SeatId)).toEqual({ kind: 'placeToken', token: ['note', ''], note: 'Claimed Chef', seat: 'x' })
  })

  test('the picker offers each written note once, newest first, with only its latest text', () => {
    const log: Event[] = []
    const add = (payload: Payload) =>
      log.push({ ...payload, id: asEventId(log.length), audience: 'storyteller', manual: true })
    add(edits.placeNote('Poisond?', 'a' as SeatId))
    add(edits.placeReminder({ character: 'poisoner' as never, reminder: 'Poisoned' }, 'a' as SeatId))
    add(edits.placeNote('Mad as Chef', 'b' as SeatId))
    add(edits.placeNote(' Poisond? ', 'b' as SeatId))
    expect(writtenNotes(log)).toEqual(['Poisond?', 'Mad as Chef'])
    add(edits.setNote(asEventId(0), 'Poisoned?'))
    add(edits.removeToken(asEventId(2)))
    // A removed note is still offered, and the first note now offers only its new text.
    expect(writtenNotes(log)).toEqual(['Poisoned?', 'Poisond?', 'Mad as Chef'])
  })

  test('a reminder placed from the picker names its character and the seat it goes on, and no source', () => {
    expect(edits.placeReminder({ character: 'poisoner' as never, reminder: 'Poisoned' }, 'a' as SeatId)).toEqual({
      kind: 'placeToken',
      token: ['poisoner', 'Poisoned'],
      seat: 'a',
    })
  })

  test('moving a reminder lands it on the other seat as it was, survives a reload, and one undo puts it back', () => {
    const table = game().seat('Ann', 'poisoner').seat('Bob', 'monk').seat('Cat', 'chef')
      .night(1, [token('Ann', 'poisoner/Poisoned', 'Bob'), token('Bob', 'monk/Safe', 'Bob')])
      .add(id => edits.placeNote('Claimed Chef', id('Bob'))).build()
    const before = openSession({ ...newGame('tb', 1000), log: table.log })
    const board = boardOf(before)
    const [poisoned, safe, note] = board.seats[1]!.tokens
    const moved = appendAll(before, edits.moveToken(board, poisoned!.placedBy, table.id('Cat')), 1001)
    const after = boardOf(moved)
    expect(after.seats[1]!.tokens).toEqual([safe, note])
    expect(after.seats[2]!.tokens).toEqual([{ ...poisoned, placedBy: moved.game.log.at(-1)!.id }])
    expect(boardOf(openSession(deserialize(serialize(moved.game))))).toEqual(after)

    const undone = undo(moved, 1002)
    expect(undone.game.log).toEqual(before.game.log)
    expect(boardOf(undone)).toEqual(board)
    expect(boardOf(redo(undone, 1003))).toEqual(after)

    const noted = boardOf(appendAll(before, edits.moveToken(board, note!.placedBy, table.id('Ann')), 1001))
    expect(noted.seats[0]!.tokens).toEqual([{ ...note, placedBy: asEventId(before.game.log.length + 1) }])
    // Dropped where it already sits, or naming nothing on the board, a move records nothing.
    expect(edits.moveToken(board, poisoned!.placedBy, table.id('Bob'))).toEqual([])
    expect(edits.moveToken(board, asEventId(999), table.id('Cat'))).toEqual([])
    expect(edits.moveToken(board, poisoned!.placedBy, 'nobody' as SeatId)).toEqual([])
  })

  test('a death by hand is the Storyteller\'s, and bluff selection does not tell the Demon', () => {
    expect(edits.kill('a' as SeatId)).toEqual({ kind: 'kill', seat: 'a', cause: 'storyteller' })
    const told = edits.setBluffs(['monk', 'chef'] as never)
    expect(told).toMatchObject({ kind: 'setBluffs', characters: ['monk', 'chef'] })
  })

  test('a new seat is minted with its place in the ring', () => {
    const e = edits.addSeat('Zed', 3, 'scapegoat' as never, 'evil')
    expect(e).toMatchObject({ kind: 'addSeat', name: 'Zed', at: 3, character: 'scapegoat', alignment: 'evil' })
    expect(e.kind === 'addSeat' && e.seat.startsWith('s')).toBe(true)
  })

  test('turning the ring keeps every neighbour and moves who sits at the top', () => {
    const { g } = table().build()
    const ids = g.seats.map((s) => s.id)
    const names = (payload: Payload | undefined) => apply(g, manual(payload!)).seats.map((s) => s.name)
    expect(names(edits.turnSeats(ids, 'clockwise'))).toEqual([g.seats.at(-1)!.name, ...g.seats.slice(0, -1).map((s) => s.name)])
    expect(names(edits.turnSeats(ids, 'counterclockwise'))).toEqual([...g.seats.slice(1).map((s) => s.name), g.seats[0]!.name])
    expect(edits.turnSeats(ids.slice(0, 1), 'clockwise')).toBeUndefined()
  })

  test('two seats swap places, each with its character and reminders, and one undo puts both back', () => {
    const built = table().night(1, [token('Bob', 'poisoner/Poisoned', 'Dan')]).build()
    const before = openSession({ ...newGame('tb', 1000), log: built.log })
    const board = boardOf(before)
    const ids = board.seats.map((s) => s.id)
    const names = (payloads: readonly Payload[]) => boardOf(appendAll(before, payloads, 1001)).seats.map((s) => s.name)
    // Either order, neighbours or not, and the top seat too.
    expect(names(edits.swapSeats(ids, built.id('Bob'), built.id('Dan')))).toEqual(['Ann', 'Dan', 'Cat', 'Bob', 'Eve'])
    expect(names(edits.swapSeats(ids, built.id('Dan'), built.id('Bob')))).toEqual(['Ann', 'Dan', 'Cat', 'Bob', 'Eve'])
    expect(names(edits.swapSeats(ids, built.id('Cat'), built.id('Dan')))).toEqual(['Ann', 'Bob', 'Dan', 'Cat', 'Eve'])
    expect(names(edits.swapSeats(ids, built.id('Eve'), built.id('Ann')))).toEqual(['Eve', 'Bob', 'Cat', 'Dan', 'Ann'])

    const swapped = appendAll(before, edits.swapSeats(ids, built.id('Ann'), built.id('Dan')), 1001)
    const dan = boardOf(swapped).seats[0]!
    expect(dan).toEqual(board.seats[3])
    expect(boardOf(undo(swapped, 1002))).toEqual(board)
    expect(edits.swapSeats(ids, built.id('Ann'), built.id('Ann'))).toEqual([])
    expect(edits.swapSeats(ids, built.id('Ann'), 'nobody' as SeatId)).toEqual([])
  })

  test('two players swap characters and stay seated: side, belief and Is The Drunk go with the token, one undo', () => {
    const built = game().seat('Ann', 'imp').seat('Bob', 'monk').seat('Cat', 'lunatic', { shown: 'imp' }).seat('Dan', 'chef')
      .add(id => ({ kind: 'placeToken', token: ['drunk', 'Is The Drunk'], seat: id('Bob') }))
      .night(1, [token('Ann', 'imp/Dead', 'Ann'), token('Dan', 'chef/Poisoned', 'Bob')]).build()
    const before = openSession({ ...newGame('tb', 1000), log: built.log })
    const board = boardOf(before)
    const seat = (s: typeof before, name: string) => boardOf(s).seats.find((x) => x.name === name)!
    const labels = (s: typeof before, name: string) => seat(s, name).tokens.map((t) => t.def[1])

    const swapped = appendAll(before, edits.swapCharacters(board, built.id('Ann'), built.id('Bob')), 1001)
    expect(boardOf(swapped).seats.map((x) => x.name)).toEqual(['Ann', 'Bob', 'Cat', 'Dan'])
    expect([seat(swapped, 'Ann').character, seat(swapped, 'Ann').alignment]).toEqual(['monk', 'good'])
    expect([seat(swapped, 'Bob').character, seat(swapped, 'Bob').alignment]).toEqual(['imp', 'evil'])
    // Who the token really is goes with it; what happened to the player stays.
    expect(labels(swapped, 'Ann')).toEqual(['Dead', 'Is The Drunk'])
    expect(labels(swapped, 'Bob')).toEqual(['Poisoned'])
    expect(boardOf(undo(swapped, 1002))).toEqual(board)

    const believed = appendAll(before, edits.swapCharacters(board, built.id('Cat'), built.id('Dan')), 1001)
    expect([seat(believed, 'Dan').character, seat(believed, 'Dan').shown]).toEqual(['lunatic', 'imp'])
    expect([seat(believed, 'Cat').character, seat(believed, 'Cat').shown]).toEqual(['chef', undefined])
    expect(edits.swapCharacters(board, built.id('Ann'), built.id('Ann'))).toEqual([])
    expect(edits.swapCharacters(board, built.id('Ann'), 'nobody' as SeatId)).toEqual([])
  })

  test('on a board laid out as the room, a swap or a turn moves players between its spots', () => {
    const built = table().build()
    const start = openSession({ ...newGame('tb', 1000), log: built.log })
    const ids = boardOf(start).seats.map((s) => s.id)
    const spot = (i: number) => ({ x: i / 10, y: 0.5 })
    // On the circle a move is only a move.
    const swap = edits.swapSeats(ids, built.id('Ann'), built.id('Dan'))
    expect(edits.keepSpots(boardOf(start), swap)).toBe(swap)

    const laid = appendAll(start, ids.slice(0, 4).map((id, i) => edits.placeSeat(id, spot(i))), 1001)
    const places = (s: typeof laid) => boardOf(s).seats.map((seat) => [seat.name, seat.place?.x])
    const swapped = appendAll(laid, edits.keepSpots(boardOf(laid), swap), 1002)
    expect(places(swapped)).toEqual([['Dan', 0], ['Bob', 0.1], ['Cat', 0.2], ['Ann', 0.3], ['Eve', undefined]])
    // Eve sat on the circle, so whoever takes her place in the order does too.
    const turned = appendAll(laid, edits.keepSpots(boardOf(laid), [edits.turnSeats(ids, 'clockwise')!]), 1002)
    expect(places(turned)).toEqual([['Eve', 0], ['Ann', 0.1], ['Bob', 0.2], ['Cat', 0.3], ['Dan', undefined]])
    expect(boardOf(undo(turned, 1003))).toEqual(boardOf(laid))

    const circle = appendAll(laid, edits.backToCircle(boardOf(laid)), 1002)
    expect(boardOf(circle).seats.every((seat) => seat.place === undefined)).toBe(true)
    expect(boardOf(undo(circle, 1003))).toEqual(boardOf(laid))
    expect(edits.backToCircle(boardOf(start))).toEqual([])
  })

  test('a seat moved into a gap takes that place and the seats between close up behind it', () => {
    const { g, id } = table().build()
    const ids = g.seats.map((s) => s.id)
    const names = (payload: Payload | undefined) => apply(g, manual(payload!)).seats.map((s) => s.name)
    // Gap n sits before seat n, and the last one between Eve and Ann.
    expect(names(edits.insertSeat(ids, id('Ann'), 3))).toEqual(['Bob', 'Cat', 'Ann', 'Dan', 'Eve'])
    expect(names(edits.insertSeat(ids, id('Eve'), 1))).toEqual(['Ann', 'Eve', 'Bob', 'Cat', 'Dan'])
    expect(names(edits.insertSeat(ids, id('Bob'), 5))).toEqual(['Ann', 'Cat', 'Dan', 'Eve', 'Bob'])
    expect(names(edits.insertSeat(ids, id('Dan'), 2))).toEqual(['Ann', 'Bob', 'Dan', 'Cat', 'Eve'])
    // The gaps either side of a seat leave its neighbours as they are.
    for (const [seat, gap] of [['Cat', 2], ['Cat', 3], ['Ann', 0], ['Ann', 1], ['Ann', 5], ['Eve', 4], ['Eve', 5], ['Eve', 0]] as const) {
      expect(edits.insertSeat(ids, id(seat), gap)).toBeUndefined()
    }
    expect(edits.insertSeat(ids.slice(0, 2), id('Ann'), 2)).toBeUndefined()
    expect(edits.insertSeat(ids, id('Ann'), 6)).toBeUndefined()
  })

  test('clearing the belief leaves the seat with no shown character', () => {
    const { g, id } = table().night(1, [setShown('Cat')]).build()
    expect(g.seats.find((s) => s.id === id('Cat'))?.shown).toBeUndefined()
  })
})

describe('a homebrew character on the board', () => {
  const lamp = { id: 'lampx1', name: 'Lamplighter', team: 'minion', ability: 'Each night, choose a player.', reminders: ['Lit'], firstNight: 20.5 } as const
  const script = { kind: 'custom', name: 'Home', items: [{ id: '_meta', name: 'Home' }, 'chef', 'imp', lamp] } as const

  // The store registers the open game's script; the board reads through the bundled lookups.
  beforeEach(() => registerHomebrew(scriptHomebrew(script)))
  afterEach(() => registerHomebrew([]))

  test('sits with its declared team, carries its words and offers its reminders', () => {
    const { g, log } = game(script).seat('Ann', 'imp').seat('Bob', 'lampx1').seat('Cat', 'chef').build()
    expect(characterGroups(g.script).find((group) => group.team === 'minion')?.ids).toEqual(['lampx1'])
    expect(g.seats.find((s) => s.name === 'Bob')?.alignment).toBe('evil')
    expect(boardView(g, log, 'fr').seats[1]).toMatchObject({ character: 'lampx1', characterName: 'Lamplighter' })
    expect(reminderGroups(g, 'en')[0]?.entries).toContainEqual(expect.objectContaining({ character: 'lampx1', reminder: 'Lit', characterName: 'Lamplighter' }))
  })
})
