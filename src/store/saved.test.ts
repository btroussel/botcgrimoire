import type { CustomScript } from '../content'
import { reduce } from '../engine'
import { deserialize, InvalidSavedGame, migrate, newGame, SAVED_VERSION, serialize } from './saved'

// One fixture for each of the first four formats, written by the app of that version and never edited: a small
// but real game, two seats through the first night.
const fixtures: Readonly<Record<number, unknown>> = {
  1: {
    version: 1,
    id: 'gfixture001',
    createdAt: 1000,
    updatedAt: 1007,
    content: { release: 'aaaaaaa', translations: 'bbbbbbb' },
    script: 'tb',
    log: [
      { id: 0, audience: 'storyteller', kind: 'addSeat', seat: 'sa1', name: 'Ann', at: 0, character: 'imp', alignment: 'evil' },
      { id: 1, audience: 'storyteller', kind: 'addSeat', seat: 'sb2', name: 'Bob', at: 1, character: 'chef', alignment: 'good' },
      { id: 2, audience: 'storyteller', kind: 'phase', to: 'night', night: 1 },
      { id: 3, audience: 'storyteller', kind: 'wake', seat: 'sb2', step: 20 },
      { id: 4, audience: 'storyteller', kind: 'choice', seat: 'sa1', picks: [{ kind: 'seat', seat: 'sb2' }] },
      {
        id: 5,
        audience: 'storyteller',
        kind: 'info',
        to: ['sb2'],
        told: { kind: 'number', value: 0 },
        truth: { kind: 'number', value: 0 },
        malfunctioned: false,
      },
      { id: 6, audience: 'storyteller', kind: 'kill', seat: 'sb2', cause: 'demon' },
      { id: 7, audience: 'storyteller', kind: 'phase', to: 'day' },
    ],
  },
  2: {
    version: 2, id: 'gfixture002', createdAt: 1000, updatedAt: 8000,
    content: { release: 'aaaaaaa', translations: 'bbbbbbb' }, script: 'tb',
    log: [
      { id: 0, audience: 'storyteller', recordedAt: 2000, kind: 'addSeat', seat: 'sa1', name: 'Ann', at: 0, character: 'imp', alignment: 'evil' },
      { id: 1, audience: 'storyteller', recordedAt: 2000, kind: 'addSeat', seat: 'sb2', name: 'Bob', at: 1, character: 'chef', alignment: 'good' },
      { id: 2, audience: 'storyteller', recordedAt: 3000, kind: 'phase', to: 'night', night: 1 },
      { id: 3, audience: 'storyteller', recordedAt: 8000, kind: 'phase', to: 'over' },
    ],
  },
  4: {
    version: 4, id: 'gfixture004', createdAt: 1000, updatedAt: 8000,
    content: { release: 'aaaaaaa', translations: 'bbbbbbb' }, script: 'tb', playTime: [],
    log: [
      { id: 0, audience: 'storyteller', kind: 'addSeat', seat: 'sa1', name: 'Ann', at: 0, character: 'imp', alignment: 'evil' },
      { id: 1, audience: 'storyteller', kind: 'addSeat', seat: 'sb2', name: 'Bob', at: 1, character: 'chef', alignment: 'good' },
      { id: 2, audience: 'storyteller', kind: 'renameSeat', seat: 'sa1', name: 'Alice' },
    ],
  },
  3: {
    version: 3, id: 'gfixture003', createdAt: 1000, updatedAt: 8000,
    content: { release: 'aaaaaaa', translations: 'bbbbbbb' }, script: 'tb',
    playTime: [{ start: 3000, end: 4000 }, { start: 7000, end: 8000 }],
    log: [
      { id: 0, audience: 'storyteller', recordedAt: 2000, kind: 'addSeat', seat: 'sa1', name: 'Ann', at: 0, character: 'imp', alignment: 'evil' },
      { id: 1, audience: 'storyteller', recordedAt: 2000, kind: 'addSeat', seat: 'sb2', name: 'Bob', at: 1, character: 'chef', alignment: 'good' },
      { id: 2, audience: 'storyteller', recordedAt: 3000, kind: 'phase', to: 'night', night: 1 },
      { id: 3, audience: 'storyteller', recordedAt: 8000, kind: 'phase', to: 'over' },
    ],
  },
}

describe('migrate', () => {

  test.each([
    [1, ['Ann imp alive', 'Bob chef dead'], 'day', [[1000, 1007]]],
    [2, ['Ann imp alive', 'Bob chef alive'], 'over', [[1000, 8000]]],
    [3, ['Ann imp alive', 'Bob chef alive'], 'over', [[3000, 4000], [7000, 8000]]],
    [4, ['Alice imp alive', 'Bob chef alive'], 'setup', []],
  ] as const)('a version %i game opens with the board and play time it was saved with', (version, seats, phase, played) => {
    const game = migrate(fixtures[version])
    const board = reduce(game.script, game.log)
    expect(board.seats.map((s) => `${s.name} ${s.character} ${s.alive ? 'alive' : 'dead'}`)).toEqual(seats)
    expect(board.clock.phase).toBe(phase)
    expect(game.playTime.map((span) => [span.start, span.end])).toEqual(played)
  })

  test('a newer version is refused', () => {
    expect(() => migrate({ ...newGame('tb', 1), version: SAVED_VERSION + 1 })).toThrow(InvalidSavedGame)
  })

  test('a malformed log is refused', () => {
    const game = newGame('tb', 1)
    expect(() => migrate({ ...game, log: [{ id: 3, kind: 'phase', to: 'night', audience: 'storyteller' }] })).toThrow(InvalidSavedGame)
    expect(() => migrate({ ...game, log: [{ id: 0, audience: 'storyteller' }] })).toThrow(InvalidSavedGame)
    expect(() => migrate({ ...game, log: 'phase' })).toThrow(InvalidSavedGame)
    expect(() => migrate('not a game')).toThrow(InvalidSavedGame)
  })
})

describe('serialize and deserialize', () => {
  const script: CustomScript = {
    kind: 'custom',
    name: 'Two of ours',
    items: [{ id: '_meta', name: 'Two of ours' }, 'imp', 'chef', { id: 'lamplighter', name: 'Lamplighter', team: 'townsfolk', ability: 'You know things.' }],
  }

  test('a game round-trips through its file form, custom script embedded whole', () => {
    const game = newGame(script, 1)
    const back = deserialize(serialize(game))
    expect(back).toEqual(game)
    expect(back.script).toEqual(script)
  })
})
