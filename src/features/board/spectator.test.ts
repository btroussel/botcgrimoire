import type { Payload } from '../../engine'
import { asEventId } from '../../engine'
import { addTraveller, exile, game, kill, nominate, token, vote } from '../../engine/testing/board'
import { boardView } from './board'
import { openVote, spectatorSeats } from './spectator'

const table = () =>
  game()
    .seat('Ann', 'imp')
    .seat('Bob', 'poisoner')
    .seat('Cat', 'drunk', { shown: 'empath' })
    .seat('Dan', 'chef')
    .seat('Eve', 'monk')

const ended: Payload = { kind: 'endGame', winner: 'good' }

describe('the spectator view of the seats', () => {
  test('a seat shows only what the table knows: its name, its place and its states', () => {
    const { g, log, id } = table().night(1, [
      token('Bob', 'poisoner/Poisoned', 'Cat'),
      token('storyteller', 'note/', 'Dan', 'Saw the Imp'),
      kill('Eve'),
    ]).day([nominate('Ann', 'Bob')]).build()
    const seats = spectatorSeats(g, log, boardView(g, log, 'en').seats, false)
    for (const seat of seats) {
      expect(seat).toMatchObject({ character: '', characterName: '', chips: [], faceDown: true })
      expect(seat.veiled).toBeUndefined()
    }
    expect(seats.find(seat => seat.id === id('Eve'))).toMatchObject({ name: 'Eve', dead: true, ghostVote: true })
    expect(seats.find(seat => seat.id === id('Ann'))?.nominator).toBe(true)
    expect(seats.find(seat => seat.id === id('Bob'))?.nominee).toBe(true)
    // Nothing secret is carried along unseen, whatever field it hid in.
    const text = JSON.stringify(seats)
    for (const secret of ['imp', 'poisoner', 'drunk', 'empath', 'Poisoned', 'Saw the Imp', 'evil']) expect(text).not.toContain(secret)
  })

  test('a Traveller shows their character in grey, since either colour would tell their side', () => {
    const { g, log, id } = table().night(1, [addTraveller('Gus', 'gunslinger', 5, 'evil')]).build()
    const gus = spectatorSeats(g, log, boardView(g, log, 'en').seats, false).find(seat => seat.id === id('Gus'))
    expect(gus).toMatchObject({ character: 'gunslinger', characterName: 'Gunslinger', faceDown: false, veiled: true, chips: [] })
    expect(JSON.stringify(gus)).not.toContain('evil')
    // The grey of the good drawing is lighter than the grey of the evil one, so both sides must
    // reach the screen as the very same seat.
    const good = table().night(1, [addTraveller('Gus', 'gunslinger', 5, 'good')]).build()
    expect(spectatorSeats(good.g, good.log, boardView(good.g, good.log, 'en').seats, false).find(seat => seat.id === good.id('Gus'))).toEqual(gus)
  })

  test('the grimoire turned up shows every token, its side and its reminders, and never a note', () => {
    const { g, log, id } = table().night(1, [
      token('Bob', 'poisoner/Poisoned', 'Cat'),
      token('storyteller', 'note/', 'Cat', 'Probably the Drunk'),
      addTraveller('Gus', 'gunslinger', 5, 'evil'),
    ]).add(() => ended).build()
    const view = boardView(g, log, 'en').seats
    const seats = spectatorSeats(g, log, view, true)
    expect(seats.every(seat => seat.faceDown === false && seat.veiled === undefined)).toBe(true)
    expect(seats.find(seat => seat.id === id('Bob'))).toMatchObject({ character: 'poisoner', alignment: 'evil' })
    expect(seats.find(seat => seat.id === id('Gus'))).toMatchObject({ character: 'gunslinger', alignment: 'evil' })
    // The Drunk shows who they thought they were, and the reminder placed on them.
    const cat = seats.find(seat => seat.id === id('Cat'))!
    expect(cat.character).toBe('drunk')
    expect(cat.chips.map(chip => chip.label)).toEqual(['Empath', 'Poisoned'])
    // Until then the ending shows nothing more than the game did.
    expect(spectatorSeats(g, log, view, false).filter(seat => seat.character !== '').map(seat => seat.name)).toEqual(['Gus'])
  })

  test('a death at night shows once the Storyteller starts the day', () => {
    const night = table().night(1).day([kill('Dan')]).night(2, [kill('Eve'), addTraveller('Gus', 'gunslinger', 5, 'evil')])
    const { g, log, id } = night.build()
    const seats = spectatorSeats(g, log, boardView(g, log, 'en').seats, false)
    const life = (name: string) => seats.find(seat => seat.id === id(name))?.dead
    expect([life('Dan'), life('Eve'), life('Gus')]).toEqual([true, false, false])
    const dawn = night.day().build()
    expect(spectatorSeats(dawn.g, dawn.log, boardView(dawn.g, dawn.log, 'en').seats, false).find(seat => seat.id === id('Eve'))?.dead).toBe(true)
  })

  test('after the ending every seat is drawn clean, with no death or ghost vote', () => {
    const { g, log } = table().night(1, [kill('Eve')]).day([kill('Dan')]).add(() => ended).build()
    expect(spectatorSeats(g, log, boardView(g, log, 'en').seats, false).every(seat => !seat.dead && !seat.ghostVote)).toBe(true)
  })

  test('a reveal counts only once the game is over', () => {
    const { g, log } = table().night(1).build()
    expect(spectatorSeats(g, log, boardView(g, log, 'en').seats, true).every(seat => seat.character === '')).toBe(true)
  })
})

describe('the count a spectator watches', () => {
  test('the open nomination shows its hands in the count\'s order, its total and what it needs', () => {
    const { g, id } = table().night(1).day([nominate('Ann', 'Cat'), vote('Bob'), vote('Eve'), vote('Dan')]).build()
    const ballot = g.days.at(-1)!.nominations[0]!.opened
    expect(openVote(g, ballot)).toEqual({ by: id('Ann'), of: id('Cat'), exile: false, hands: [id('Dan'), id('Eve'), id('Bob')], count: 3, needed: 3 })
  })

  test('it is the one the Storyteller has open, whatever was recorded on it, and none when none is open', () => {
    // A restarted count records a total of zero and stays open; an earlier nomination can be the open one.
    const counted = table().night(1).day([nominate('Ann', 'Cat'), vote('Bob')])
      .add((_seat, ctx) => ({ kind: 'setVoteTotal', nomination: asEventId(ctx.log.length - 2), total: 0 }))
      .add(nominate('Dan', 'Eve'))
    const { g, id } = counted.build()
    const [first, second] = g.days.at(-1)!.nominations
    expect(openVote(g, first!.opened)).toMatchObject({ of: id('Cat'), count: 0 })
    expect(openVote(g, second!.opened)).toMatchObject({ of: id('Eve') })
    expect(openVote(g, undefined)).toBeUndefined()
    expect(openVote(g, asEventId(9999))).toBeUndefined()
  })

  test('an exile needs half the living, and nothing shows at night', () => {
    const { g } = table().night(1, [addTraveller('Gus', 'gunslinger', 5, 'evil')]).day([exile('Gus')]).build()
    const ballot = g.days.at(-1)!.nominations[0]!.opened
    expect(openVote(g, ballot)).toMatchObject({ exile: true, by: 'storyteller', needed: 3 })
    const night = table().night(1).day([nominate('Ann', 'Cat')]).night(2).build()
    expect(openVote(night.g, night.g.days.at(-1)!.nominations[0]?.opened)).toBeUndefined()
  })
})
