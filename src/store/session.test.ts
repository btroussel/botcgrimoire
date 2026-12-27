import { asCharacterId } from '../content'
import { deserialize, newGame, serialize } from './saved'
import { append, appendAll, boardOf, deal, lookAt, openSession, redo, returnToPresent, setDraw, undo } from './session'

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
    expect(redo(undo(reopened, 1002), 1003).game.log).toEqual(accepted.game.log)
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
  test('undoing a deal or a change of characters puts back the bag it replaced', () => {
    const before = { tokens: [{ character: asCharacterId('imp') }] }
    const after = { tokens: [{ character: asCharacterId('chef') }] }
    const s = setDraw(append(start(), { kind: 'phase', to: 'setup' }, 1001), before)
    for (const left of [undefined, after]) {
      const changed = deal(s, [{ kind: 'override', note: 'ready' }], 1002, left)
      expect(changed.game.draw).toEqual(left)
      expect(undo(changed, 1003).game.draw).toEqual(before)
      expect(redo(undo(changed, 1003), 1004).game.draw).toEqual(left)
    }
    // A bag changed with nothing on the board to change is not a step to undo.
    expect(deal(s, [], 1002, after).game).toMatchObject({ draw: after, log: s.game.log })
  })

  test('undoing a deal, a change of characters and a second deal puts back each bag in turn', () => {
    const first = { tokens: [{ character: asCharacterId('imp') }] }
    const second = { tokens: [{ character: asCharacterId('chef') }] }
    let s = setDraw(append(start(), { kind: 'phase', to: 'setup' }, 1001), first)
    s = deal(s, [{ kind: 'override', note: 'deal' }], 1002)
    s = deal(s, [{ kind: 'override', note: 'change' }], 1003, second)
    s = deal(s, [{ kind: 'override', note: 'deal again' }], 1004)
    const bags = [1005, 1006, 1007].map((now) => {
      s = undo(s, now)
      return s.game.draw?.tokens[0]?.character
    })
    expect(bags).toEqual(['chef', undefined, 'imp'])
  })
})
