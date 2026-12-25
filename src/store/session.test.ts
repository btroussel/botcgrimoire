import { deserialize, newGame, serialize } from './saved'
import { append, appendAll, boardOf, lookAt, openSession, redo, returnToPresent, undo } from './session'

const start = () => openSession(newGame('tb', 1000))

describe('session', () => {

  test('appendAll commits a batch in sequence and clears redo', () => {
    let s = append(start(), { kind: 'phase', to: 'setup' }, 1001)
    s = undo(s, 1002)
    s = appendAll(s, [{ kind: 'phase', to: 'night', night: 1 }, { kind: 'phase', to: 'day' }], 1003)
    expect(s.redo).toEqual([])
    expect(s.game.log.map((e) => e.id)).toEqual([0, 1])
    expect(boardOf(s).clock.phase).toBe('day')
    expect(s.game.log.map((e) => e.batch)).toEqual([0, 0])
  })

  test('saving and reopening preserves grouped undo while unbatched legacy events stay separate', () => {
    const accepted = appendAll(start(), [{ kind: 'phase', to: 'night', night: 1 }, { kind: 'override', note: 'ready' }], 1001)
    const reopened = openSession(deserialize(serialize(accepted.game)))
    expect(undo(reopened, 1002).game.log).toEqual([])
    const legacy = openSession({ ...accepted.game, log: accepted.game.log.map(({ batch: _batch, ...event }) => event) })
    expect(undo(legacy, 1003).game.log).toHaveLength(1)
    expect(boardOf(undo(legacy, 1003)).clock.phase).toBe('night')
  })

  test('undo and redo move one event between the log and the redo stack', () => {
    let s = append(start(), { kind: 'phase', to: 'night', night: 1 }, 1001)
    s = append(s, { kind: 'phase', to: 'day' }, 1002)
    s = undo(s, 1003)
    expect(s.game.log.length).toBe(1)
    expect(boardOf(s).clock.phase).toBe('night')
    s = redo(s, 1004)
    expect(s.game.log.length).toBe(2)
    expect(boardOf(s).clock.phase).toBe('day')
  })

  test('looking back shows a shorter reduction and refuses to change the log', () => {
    let s = append(start(), { kind: 'phase', to: 'night', night: 1 }, 1001)
    s = append(s, { kind: 'phase', to: 'day' }, 1002)
    const back = lookAt(s, 1)
    expect(boardOf(back).clock.phase).toBe('night')
    expect(undo(back, 1003)).toBe(back)
    expect(() => append(back, { kind: 'phase', to: 'night' }, 1004)).toThrow()
    expect(boardOf(returnToPresent(back)).clock.phase).toBe('day')
  })
})
