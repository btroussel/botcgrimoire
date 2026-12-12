import { asCharacterId, t } from '../../content'
import { execute, game, kill, nominate, removeSeat, token, vote } from '../../engine/testing/board'
import { chronicleOf } from '../../store/chronicle'
import { newGame } from '../../store/saved'
import { appendAll, openSession } from '../../store/session'
import { filterChapters, gameMatches, playerOptions, searchableGames } from './historyFilters'

const table = () => game().seat('Éloïse', 'chef').seat('Ann', 'imp').seat('Anna', 'monk').seat('Bob', 'spy')

test('a search combines words from the script, localized month, year and names', () => {
  const { log } = table().night(1).build()
  const saved = { ...newGame('tb', Date.UTC(2026, 1, 21, 12)), log }
  const entries = searchableGames([saved], 'fr', t.bind(null, 'fr'))
  expect(entries.filter(gameMatches('  fevrier   ELOISE  2026 brewing '))).toHaveLength(1)
  expect(entries.filter(gameMatches('21/02/2026'))).toHaveLength(1)
  expect(entries.filter(gameMatches('éloïse 2025'))).toHaveLength(0)
  expect(entries.filter(gameMatches('   '))).toHaveLength(1)
})

test('a vote matches either side or a voter and always keeps its total and all its hands', () => {
  const { log, id } = table().night(1, [kill('Bob')])
    .day([nominate('Ann', 'Éloïse'), vote('Bob'), vote('Éloïse', undefined, 2)]).build()
  const { chapters } = chronicleOf(log, 'tb')
  for (const name of ['Ann', 'Éloïse', 'Bob']) {
    const matches = filterChapters(chapters, id(name), 'votes')
    expect(matches).toHaveLength(1)
    expect(matches[0]?.facts[0]).toMatchObject({
      kind: 'nomination', count: 3, hands: [{ ghost: true, player: { name: 'Bob' } }, { player: { name: 'Éloïse' } }],
    })
  }
  expect(filterChapters(chapters, id('Anna'), 'votes')).toEqual([])
  expect(filterChapters(chapters, id('Bob'), 'life').map(c => c.phase)).toEqual(['night'])
})

test('the same seat keeps its old entries after a rename, even with a namesake and after leaving', () => {
  const { log, id } = table().night(1, [token('storyteller', 'note/', 'Ann', 'First')])
    .day([seat => ({ kind: 'renameSeat', seat: seat('Ann'), name: 'Bob' }), kill('Bob'), removeSeat('Ann')]).build()
  const { chapters } = chronicleOf(log, 'tb')
  const options = playerOptions(chapters, 'en')
  expect(options).toEqual([{ id: id('Ann'), text: 'Bob · Imp' }, { id: id('Bob'), text: 'Bob · Spy' }])
  expect(filterChapters(chapters, id('Ann'), 'reminders')[0]?.reminders[0]?.player.name).toBe('Ann')
  expect(filterChapters(chapters, id('Ann'), 'roles')[0]?.facts.map(f => f.kind)).toEqual(['renamed', 'leaves'])
  expect(filterChapters(chapters, id('Ann'), 'life')).toEqual([])
})

test('a swap appears for both players and remains a single event', () => {
  const { log, id } = table().night(1).build()
  const session = openSession({ ...newGame('tb', 1000), log })
  const swapped = appendAll(session, [
    { kind: 'setCharacter', seat: id('Ann'), to: asCharacterId('monk') },
    { kind: 'setCharacter', seat: id('Anna'), to: asCharacterId('imp') },
  ], 1001)
  const { chapters } = chronicleOf(swapped.game.log, 'tb')
  for (const name of ['Ann', 'Anna']) {
    expect(filterChapters(chapters, id(name), 'roles')[0]?.facts.map(f => f.kind)).toEqual(['swap'])
  }
})

test('a hidden event between an execution and a death still separates them', () => {
  const { log, id } = table().night(1).day([execute('Ann'), kill('Bob'), kill('Ann')]).build()
  const { chapters } = chronicleOf(log, 'tb')
  expect(filterChapters(chapters, id('Ann'), 'life')[0]?.facts.map(f => f.kind)).toEqual(['executed', 'dies'])
})
