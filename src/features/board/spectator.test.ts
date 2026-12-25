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
    // Nothing secret is carried along unseen, whatever field it hid in.
    const text = JSON.stringify(seats)
    for (const secret of ['imp', 'poisoner', 'drunk', 'empath', 'Poisoned', 'Saw the Imp', 'evil']) expect(text).not.toContain(secret)
  })

  test('a reveal counts only once the game is over', () => {
    const { g, log, id } = table().night(1).build()
    expect(spectatorSeats(g, log, boardView(g, log, 'en').seats, [id('Ann')]).every(seat => seat.character === '')).toBe(true)
  })
})
