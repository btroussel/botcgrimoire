import type { Locale, Translate } from '../../content'
import { gameText, isEmptySeat, seatName } from '../../content'
import type { SeatId } from '../../engine'
import type { Chapter, Fact, Player } from '../../store/chronicle'
import { describeGame } from '../../store/gameSummary'
import type { SavedGame } from '../../store/saved'

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Prepare both written and numeric dates once for the list, outside the typing loop.
export const searchableGames = (games: readonly SavedGame[], locale: Locale, t: Translate) => {
  const date = new Intl.DateTimeFormat(locale)
  return games.map(game => {
    const row = describeGame(game, t, locale)
    const search = fold([row.name, row.names, row.phase, row.when, row.month, row.day, date.format(game.createdAt)].join(' '))
    return { game, row, search }
  })
}

export const gameMatches = (query: string) => {
  const words = fold(query).trim().split(/\s+/)
  return ({ search }: { readonly search: string }) => words.every(word => search.includes(word))
}

export const categories = ['allEvents', 'votes', 'life', 'roles', 'reminders'] as const
export type Category = typeof categories[number]

// Combine these before filtering. Hiding an intervening event must never turn two edits
// into a single execution and death.
export type Told = Fact | { readonly kind: 'executedDies'; readonly player: Player }
const told = (facts: readonly Fact[]): Told[] => {
  const lines: Told[] = []
  for (const fact of facts) {
    const last = lines.at(-1)
    if (fact.kind === 'dies' && last?.kind === 'executed' && last.player.id === fact.player.id) {
      lines[lines.length - 1] = { kind: 'executedDies', player: last.player }
    } else lines.push(fact)
  }
  return lines
}

const categoryOf = (fact: Told): Category => {
  switch (fact.kind) {
    case 'nomination':
    case 'onBlock':
      return 'votes'
    case 'dies':
    case 'revives':
    case 'executed':
    case 'executedDies':
    case 'exiled':
      return 'life'
    case 'becomes':
    case 'turns':
    case 'swap':
    case 'joins':
    case 'leaves':
    case 'renamed':
      return 'roles'
  }
}

const involved = (fact: Told): readonly Player[] => {
  if (fact.kind === 'swap') return [fact.player, fact.other]
  if (fact.kind !== 'nomination') return [fact.player]
  return [fact.by, fact.of, ...fact.hands.map(h => h.player)].filter(p => p !== 'storyteller')
}

// Only offer players with entries, including those who have since left. Read in play order
// so the latest name identifies the seat, even in the newest-first window.
export const playerOptions = (chapters: readonly Chapter[], locale: Locale) => {
  const players = new Map<SeatId, Player>()
  for (const chapter of chapters) {
    for (const fact of chapter.facts) for (const p of involved(fact)) players.set(p.id, p)
    for (const { player } of chapter.reminders) players.set(player.id, player)
  }
  const options = [...players.values()].map(player => ({ player, name: seatName(locale, player.name) }))
  const used = new Set<string>()
  return options.map(({ player, name }) => {
    const duplicate = options.some(o => o.name === name && o.player.id !== player.id)
    const label = duplicate && !isEmptySeat(player.character) ? `${name} · ${gameText(locale).role(player.character).name}` : name
    let text = label
    for (let n = 2; used.has(text); n++) text = `${label} (${n})`
    used.add(text)
    return { id: player.id, text }
  }).sort((a, b) => a.text.localeCompare(b.text, locale, { numeric: true }))
}

export const filterChapters = (chapters: readonly Chapter[], player: SeatId | undefined, category: Category) =>
  chapters.flatMap(chapter => {
    const facts = told(chapter.facts).filter(fact =>
      (category === 'allEvents' || categoryOf(fact) === category) && (!player || involved(fact).some(p => p.id === player)))
    const reminders = category === 'allEvents' || category === 'reminders'
      ? chapter.reminders.filter(r => !player || r.player.id === player) : []
    return facts.length || reminders.length ? [{ ...chapter, facts, reminders }] : []
  })
