import type { Payload } from '../engine'
import { asEventId } from '../engine'
import { asCharacterId } from '../content'
import type { Step } from '../engine/testing/board'
import { addTraveller, execute, exile, game, kill, nominate, removeSeat, removeToken, revive, setAlignment, setCharacter, token, vote } from '../engine/testing/board'
import type { Fact } from './chronicle'
import { chronicleOf, hasRecordedHistory } from './chronicle'
import { newGame } from './saved'
import { appendAll, openSession } from './session'

// The edits the day window records around a vote, as the board's own steps do.
const mark = (who: string | null): Step => (id) => ({ kind: 'markForExecution', seat: who === null ? null : id(who) })
const lastNomination = (log: readonly Payload[]) => asEventId(log.findLastIndex(p => p.kind === 'nominate'))
const tally = (total: number): Step => (_, { log }) => ({ kind: 'setVoteTotal', nomination: lastNomination(log), total })
const cancel: Step = (_, { log }) => ({ kind: 'cancelNomination', nomination: lastNomination(log) })
const unvote = (who: string): Step => (id, { log }) => ({ kind: 'unvote', nomination: lastNomination(log), seat: id(who), weight: 1 })
const hand = (who: string) => vote(who, undefined, 1, true)

// Each fact as a short line, so a test reads as the story it checks.
const line = (fact: Fact): string => {
  if (fact.kind === 'swap') return `${fact.player.name} ${fact.player.character} ⇄ ${fact.other.name} ${fact.other.character}`
  if (fact.kind !== 'nomination') return `${fact.player.name} ${fact.kind}${fact.kind === 'becomes' ? ` ${fact.player.character}` : ''}`
  const side = (s: typeof fact.by) => (s === 'storyteller' ? 'Storyteller' : s.name)
  return `${fact.exile ? 'exile' : side(fact.by)} → ${side(fact.of)}: ${fact.count} (${fact.hands.map(h => h.player.name + (h.ghost ? '†' : '')).join(', ')})`
}
const story = (b: ReturnType<ReturnType<typeof game>['build']>) =>
  chronicleOf(b.log, 'tb').chapters.map(c => [`${c.phase} ${c.night}`, ...c.facts.map(line)])

const table = () => game().seat('Ann', 'imp').seat('Bob', 'spy').seat('Cat', 'chef').seat('Dan', 'empath').seat('Eve', 'slayer')

describe('the chronicle of a game', () => {
  test('tells each night and day: nominations with their hands, the block, deaths and changes', () => {
    const b = table()
      .night(1)
      .day([mark(null), nominate('Cat', 'Dan'), hand('Cat'), hand('Ann'), hand('Bob'), tally(3), mark('Dan'),
        nominate('Eve', 'Bob'), hand('Eve'), tally(1), kill('Dan', 'storyteller')])
      .night(2, [kill('Ann', 'storyteller'), setCharacter('Bob', 'imp')])
      .day([mark(null), nominate('Bob', 'Cat'), hand('Bob'), hand('Dan'), hand('Eve'), tally(3), mark('Cat')])
      .build()
    expect(story(b)).toEqual([
      ['day 1', 'Cat → Dan: 3 (Cat, Ann, Bob)', 'Dan onBlock', 'Eve → Bob: 1 (Eve)', 'Dan dies'],
      ['night 2', 'Ann dies', 'Bob becomes imp'],
      ['day 2', 'Bob → Cat: 3 (Bob, Dan†, Eve)', 'Cat onBlock'],
    ])
    const { players } = chronicleOf(b.log, 'tb')
    expect(players.get(b.id('Dan'))).toEqual({ died: { phase: 'day', night: 1 } })
    expect(players.get(b.id('Ann'))).toEqual({ died: { phase: 'night', night: 2 } })
    expect(players.get(b.id('Bob'))).toEqual({ startedAs: 'spy' })
    expect(players.has(b.id('Cat'))).toBe(false)
  })

  test('two characters swapped in one action are one line; the same changes made one by one stay two', () => {
    const b = table().night(1).build()
    const session = openSession({ ...newGame('tb', 1000), log: b.log })
    // As the arrangement's Swap characters records it: both changes in one action.
    const swapped = appendAll(session, [
      { kind: 'setCharacter', seat: b.id('Ann'), to: asCharacterId('chef'), alignment: 'good' },
      { kind: 'setCharacter', seat: b.id('Cat'), to: asCharacterId('imp'), alignment: 'evil' },
    ], 1001)
    expect(story({ ...b, log: swapped.game.log })).toEqual([['night 1', 'Ann chef ⇄ Cat imp']])
    const apart = table().night(1, [setCharacter('Ann', 'chef'), setCharacter('Cat', 'imp')]).build()
    expect(story(apart)).toEqual([['night 1', 'Ann becomes chef', 'Cat becomes imp']])
  })

  test('a cancelled nomination and a withdrawn hand drop out, and a cleared marker leaves nobody on the block', () => {
    const b = table().night(1)
      .day([mark(null), nominate('Cat', 'Dan'), hand('Cat'), cancel, nominate('Eve', 'Bob'), hand('Eve'), hand('Ann'), unvote('Ann'),
        tally(1), mark('Bob'), mark(null)])
      .build()
    expect(story(b)).toEqual([['day 1', 'Eve → Bob: 1 (Eve)']])
  })

  test('an older day with no marker edit puts its clear vote leader on the block after the nominations', () => {
    const b = table().night(1).day([nominate('Cat', 'Dan'), hand('Cat'), hand('Ann'), hand('Bob'), nominate('Eve', 'Bob'), hand('Eve')]).build()
    expect(story(b)).toEqual([['day 1', 'Cat → Dan: 3 (Cat, Ann, Bob)', 'Eve → Bob: 1 (Eve)', 'Dan onBlock']])
  })

  test('setup and the time after the ending tell no story; a game still in setup has none', () => {
    expect(story(table().add(kill('Cat', 'storyteller'), setCharacter('Ann', 'baron')).build())).toEqual([])
    const ended = table().add(kill('Cat', 'storyteller')).night(1, [kill('Dan', 'storyteller')])
      .add(() => ({ kind: 'endGame', winner: 'good' }), kill('Eve', 'storyteller')).build()
    expect(story(ended)).toEqual([['night 1', 'Dan dies']])
    const { players } = chronicleOf(ended.log, 'tb')
    expect(players.get(ended.id('Cat'))).toEqual({ died: { phase: 'setup', night: 0 } })
    expect(players.get(ended.id('Eve'))).toEqual({ died: { phase: 'over', night: 1 } })
  })

  test('a revived player has no death, and quiet nights leave no chapter', () => {
    const b = table().night(1, [kill('Cat', 'storyteller')]).day().night(2, [revive('Cat')]).day().night(3).build()
    expect(story(b)).toEqual([['night 1', 'Cat dies'], ['night 2', 'Cat revives']])
    expect(chronicleOf(b.log, 'tb').players.has(b.id('Cat'))).toBe(false)
  })

  test('a repeated phase edit keeps its chapter, and a seat dealt during play starts as what it was dealt', () => {
    const b = game().seat('Ann', 'imp').seat('Bob', '_empty').seat('Cat', 'chef')
      .night(1, [setCharacter('Bob', 'spy', 'evil')]).day([mark(null), nominate('Cat', 'Ann'), hand('Cat')]).day([kill('Cat', 'storyteller')])
      .build()
    expect(story(b)).toEqual([['day 1', 'Cat → Ann: 1 (Cat)', 'Cat dies']])
    expect(chronicleOf(b.log, 'tb').players.has(b.id('Bob'))).toBe(false)
    const turned = game().seat('Ann', 'imp').seat('Bob', '_empty').night(1, [setCharacter('Bob', 'spy', 'evil')]).day([setAlignment('Bob', 'good')]).build()
    expect(story(turned)).toEqual([['day 1', 'Bob turns']])
    expect(chronicleOf(turned.log, 'tb').players.get(turned.id('Bob'))).toEqual({ startedOn: 'evil' })
  })

  test('a Traveller joins and leaves, a side change turns, and a legacy execution is told', () => {
    const b = table().night(1)
      .day([addTraveller('Fay', 'beggar', 5, 'good'), setAlignment('Eve', 'evil'), execute('Dan')])
      .night(2, [removeSeat('Fay')])
      .build()
    expect(story(b)).toEqual([['day 1', 'Fay joins', 'Eve turns', 'Dan executed'], ['night 2', 'Fay leaves']])
    expect(chronicleOf(b.log, 'tb').players.get(b.id('Eve'))).toEqual({ startedOn: 'good' })
  })

  test('an exile is told with its hands and puts nobody on the block', () => {
    const b = table().night(1, [kill('Ann', 'storyteller')])
      .day([addTraveller('Fay', 'beggar', 5, 'good'), exile('Fay'), hand('Ann'), hand('Bob'), hand('Cat'), tally(3)])
      .build()
    expect(story(b)).toEqual([['night 1', 'Ann dies'], ['day 1', 'Fay joins', 'exile → Fay: 3 (Ann†, Bob, Cat)']])
  })

  test('each phase keeps the reminders placed in it that outlast it, and tells no removal', () => {
    const reminders = (b: ReturnType<ReturnType<typeof game>['build']>) =>
      chronicleOf(b.log, 'tb').chapters.map(c => [`${c.phase} ${c.night}`, ...c.reminders.map(r => `${r.token.note ?? r.token.def[1]} on ${r.player.name}`)])
    const b = table().add(token('Bob', 'fortuneteller/Red Herring', 'Cat'))
      // Poisoned lands on Cat by mistake and moves to Dan; only where it rests is kept.
      .night(1, [token('Ann', 'poisoner/Poisoned', 'Cat'), removeToken('Cat', 'poisoner/Poisoned'), token('Ann', 'poisoner/Poisoned', 'Dan')])
      .day([removeToken('Dan', 'poisoner/Poisoned'), token('storyteller', 'note/', 'Eve', 'Claims Slayer')])
      .night(2, [token('Ann', 'poisoner/Poisoned', 'Eve')])
      .build()
    expect(reminders(b)).toEqual([['night 1', 'Poisoned on Dan'], ['day 1', 'Claims Slayer on Eve'], ['night 2', 'Poisoned on Eve']])
  })

  test('the reminders placed before the first night are the setup ones, and no later one is', () => {
    const b = table().add(token('Bob', 'fortuneteller/Red Herring', 'Cat'))
      .night(1, [token('Ann', 'poisoner/Poisoned', 'Dan')])
      .build()
    const herring = asEventId(b.log.findIndex(p => p.kind === 'placeToken'))
    const { setup } = chronicleOf(b.log, 'tb')
    expect([...setup.keys()]).toEqual([b.id('Cat')])
    expect(setup.get(b.id('Cat'))?.[0]?.placedBy).toBe(herring)
  })

  test('a note keeps its wording at the deal and at the end of each phase that changed it', () => {
    const edit = (note: string): Step => (_, { log }) =>
      ({ kind: 'setNote', placedBy: asEventId(log.findIndex(e => e.kind === 'placeToken')), note })
    const b = table().add(token('storyteller', 'note/', 'Dan', 'First'))
      .night(1, [edit('Second'), edit('Third')]).day([edit('Third')])
      .night(2, [edit('Fourth')]).day([edit('Fifth'), removeToken('Dan', 'note/')]).build()
    const { setup, chapters } = chronicleOf(b.log, 'tb')
    expect(setup.get(b.id('Dan'))?.[0]?.note).toBe('First')
    expect(chapters.map(c => [c.phase, c.night, ...c.reminders.map(r => r.token.note)]))
      .toEqual([['night', 1, 'Third'], ['night', 2, 'Fourth']])
    expect(hasRecordedHistory(b.log, 'tb')).toBe(true)
  })

  test('the original phase time survives repeated phase edits, and older logs stay undated', () => {
    const b = table().night(1, [kill('Dan')]).day().day([revive('Dan')]).build()
    const timed = b.log.map(event => ({ ...event, recordedAt: 1000 * event.id }))
    const starts = timed.filter(e => e.kind === 'phase')
    expect(chronicleOf(timed, 'tb').chapters.map(c => c.startedAt)).toEqual(starts.slice(0, 2).map(e => e.recordedAt))
    expect(chronicleOf(b.log, 'tb').chapters.map(c => c.startedAt)).toEqual([undefined, undefined])
  })

  test('hasRecordedHistory matches whether chronicleOf produces any chapter', () => {
    const cases = [
      table().build(),
      table().add(kill('Cat', 'storyteller')).build(),
      table().night(1).day().build(),
      table().night(1, [id => ({ kind: 'renameSeat', seat: id('Cat'), name: 'Cathy' })]).build(),
      table().night(1, [token('Ann', 'poisoner/Poisoned', 'Cat'), removeToken('Cat', 'poisoner/Poisoned')]).build(),
      table().night(1).day([mark(null), nominate('Cat', 'Dan'), cancel]).build(),
      table().night(1, [token('Ann', 'poisoner/Poisoned', 'Dan')]).build(),
      table().night(1, [token('Ann', 'poisoner/Poisoned', 'Dan')]).day([removeToken('Dan', 'poisoner/Poisoned')]).build(),
      table().night(1, [kill('Cat', 'storyteller')]).build(),
      table().night(1, [kill('Cat', 'storyteller')]).day([kill('Dan', 'storyteller')]).build(),
      table().night(1).day([addTraveller('Fay', 'beggar', 5, 'good')]).build(),
      table().night(1).day([mark(null), nominate('Cat', 'Dan'), hand('Cat')]).build(),
      table().night(1).day([mark(null), nominate('Cat', 'Dan'), hand('Cat'), cancel]).build(),
      game().seat('Ann', 'imp').seat('Bob', '_empty').night(1, [setCharacter('Bob', 'spy', 'evil')]).build(),
    ]
    for (const b of cases) {
      expect(hasRecordedHistory(b.log, 'tb')).toBe(chronicleOf(b.log, 'tb').chapters.length > 0)
    }
    // Appending after an unsettled reminder and then retracting it before the phase ends stays false.
    const placed = table().night(1, [token('Ann', 'poisoner/Poisoned', 'Cat')]).build()
    expect(hasRecordedHistory(placed.log, 'tb')).toBe(true)
    const retracted = table().night(1, [token('Ann', 'poisoner/Poisoned', 'Cat'), removeToken('Cat', 'poisoner/Poisoned')]).build()
    expect(hasRecordedHistory(retracted.log, 'tb')).toBe(false)
    // Undoing past a settled fact falls back cleanly to false.
    const killed = table().night(1, [kill('Cat', 'storyteller')]).build()
    expect(hasRecordedHistory(killed.log, 'tb')).toBe(true)
    expect(hasRecordedHistory(killed.log.slice(0, -1), 'tb')).toBe(false)
  })
})
