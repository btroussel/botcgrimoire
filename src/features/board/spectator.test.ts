import { game, kill, nominate, token } from '../../engine/testing/board'
import { boardView } from './board'
import { spectatorSeats } from './spectator'

const table = () =>
  game()
    .seat('Ann', 'imp')
    .seat('Bob', 'poisoner')
    .seat('Cat', 'drunk', { shown: 'empath' })
    .seat('Dan', 'chef')
    .seat('Eve', 'monk')

describe('the spectator view of the seats', () => {
  test('a seat shows only what the table knows: its name, its place and its states', () => {
    const { g, log, id } = table().night(1, [
      token('Bob', 'poisoner/Poisoned', 'Cat'),
      token('storyteller', 'note/', 'Dan', 'Saw the Imp'),
      kill('Eve'),
    ]).day([nominate('Ann', 'Bob')]).build()
    const seats = spectatorSeats(g, log, boardView(g, log, 'en').seats, [])
    for (const seat of seats) {
      expect(seat).toMatchObject({ character: '', characterName: '', chips: [], faceDown: true })
      expect(seat.veiled).toBeUndefined()
    }
    expect(seats.find(seat => seat.id === id('Eve'))).toMatchObject({ name: 'Eve', dead: true, ghostVote: true })
    expect(seats.find(seat => seat.id === id('Ann'))?.nominator).toBe(true)
    expect(seats.find(seat => seat.id === id('Bob'))?.nominee).toBe(true)
    // A night death is not announced before the day.
    const night = table().night(1, [kill('Eve')]).build()
    expect(spectatorSeats(night.g, night.log, boardView(night.g, night.log, 'en').seats, []).some(seat => seat.dead)).toBe(false)
    // Nothing secret is carried along unseen, whatever field it hid in.
    const text = JSON.stringify(seats)
    for (const secret of ['imp', 'poisoner', 'drunk', 'empath', 'Poisoned', 'Saw the Imp', 'evil']) expect(text).not.toContain(secret)
  })

  test('a reveal counts only once the game is over', () => {
    const { g, log, id } = table().night(1).build()
    expect(spectatorSeats(g, log, boardView(g, log, 'en').seats, [id('Ann')]).every(seat => seat.character === '')).toBe(true)
    const over = table().night(1, [token('storyteller', 'note/', 'Ann', 'Saw the Imp')]).add(() => ({ kind: 'endGame', winner: 'good' })).build()
    const shown = spectatorSeats(over.g, over.log, boardView(over.g, over.log, 'en').seats, [id('Ann')])
    expect(shown.map(seat => seat.character)).toEqual(['imp', '', '', '', ''])
    expect(shown[0]).toMatchObject({ faceDown: false, alignment: 'evil', chips: [] })
  })
})
