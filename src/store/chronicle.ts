// What happened in a game, for History: the deaths, changes, nominations and reminders the
// Storyteller recorded each night and day, and when each player died. It reads recorded edits
// only, so a death belongs to the phase its edit was made in, and nothing follows from any ability.
import type { Alignment, CharacterId, Script } from '../content'
import { isEmptySeat } from '../content'
import type { Event, EventId, Grimoire, Phase, Seat, SeatId, TokenInstance } from '../engine'
import { apply, emptyGrimoire, onTheBlock, seatById, today } from '../engine'

// A seat as it stood when the fact happened.
export interface Player {
  readonly id: SeatId
  readonly name: string
  readonly character: CharacterId
  readonly alignment: Alignment
}

export type Side = Player | 'storyteller' // the Storyteller nominates with a Bishop, or is nominated with an Atheist

export interface Hand {
  readonly player: Player
  readonly ghost: boolean // raised while dead
}

export type Fact =
  | { readonly kind: 'dies' | 'revives' | 'becomes' | 'turns' | 'joins' | 'leaves' | 'executed' | 'exiled' | 'onBlock'; readonly player: Player }
  | { readonly kind: 'renamed'; readonly player: Player; readonly was: string }
  | { readonly kind: 'nomination'; readonly opened: EventId; readonly by: Side; readonly of: Side; readonly hands: readonly Hand[]; readonly count: number; readonly exile?: true }
  | { readonly kind: 'swap'; readonly player: Player; readonly other: Player } // two players traded characters in one action

// A reminder or note placed or edited during a phase and still there when the phase ended. One
// taken off again in the same phase was a slip or a move, so it leaves no trace, and taking an
// older one off is not told: the phase that placed it is where a Storyteller looks for it.
export interface Reminded {
  readonly player: Player
  readonly token: TokenInstance
}

export interface Chapter {
  readonly opened: EventId
  readonly startedAt: number | undefined
  readonly phase: 'night' | 'day'
  readonly night: number
  readonly facts: readonly Fact[]
  readonly reminders: readonly Reminded[]
}

export interface Moment {
  readonly phase: Phase
  readonly night: number
}

// Only what differs from the end of the game: a living player has no death, and a player who
// kept their character and side has no start.
export interface PlayerStory {
  readonly died?: Moment
  readonly startedAs?: CharacterId
  readonly startedOn?: Alignment
}

export interface Chronicle {
  readonly chapters: readonly Chapter[] // the nights and days with something recorded, in order
  readonly players: ReadonlyMap<SeatId, PlayerStory>
  // Keep the deal as it stood. A note rewritten on day two keeps its original wording here.
  readonly setup: ReadonlyMap<SeatId, readonly TokenInstance[]>
}

// A day's nominations and its block are settled when the day ends, so a cancelled nomination
// drops out and the final tally counts. Until then they hold their place among the day's facts.
type Draft = Fact
  | { readonly kind: 'nominated'; readonly opened: EventId; readonly by?: Side; readonly of?: Side; readonly exile?: true; readonly hands: Map<SeatId, Hand> }
  | { readonly kind: 'marked' }

const playerOf = (seat: Seat): Player => ({ id: seat.id, name: seat.name, character: seat.character, alignment: seat.alignment })

const sideOf = (g: Grimoire, id: SeatId | 'storyteller'): Side | undefined => {
  if (id === 'storyteller') return 'storyteller'
  const seat = seatById(g, id)
  return seat && playerOf(seat)
}

export const chronicleOf = (log: readonly Event[], script: Script): Chronicle => {
  const chapters: (Omit<Chapter, 'facts' | 'reminders'> & { drafts: Draft[]; readonly touched: Set<EventId>; reminders: Reminded[] })[] = []
  let chapter: (typeof chapters)[number] | undefined
  let board = emptyGrimoire(script)
  let deal: readonly Seat[] | undefined
  const first = new Map<SeatId, Seat>() // each seat as it first held a character in play
  const meet = (g: Grimoire) => {
    for (const seat of g.seats) if (!first.has(seat.id) && !isEmptySeat(seat.character)) first.set(seat.id, seat)
  }
  const died = new Map<SeatId, Moment>()
  // The last change of character told, so the second half of a swap joins it on one line.
  let changed: { readonly batch: EventId; readonly draft: number; readonly from: CharacterId; readonly player: Player } | undefined

  const settleDay = (g: Grimoire) => {
    if (chapter?.phase !== 'day') return
    const nominations = today(g)?.nominations ?? []
    const block = onTheBlock(g)
    const blocked = block && seatById(g, block)
    const lastMark = chapter.drafts.findLastIndex(d => d.kind === 'marked')
    let lastNomination = -1
    const settled = chapter.drafts.flatMap((d, i): Draft[] => {
      if (d.kind === 'marked') return i === lastMark && blocked ? [{ kind: 'onBlock', player: playerOf(blocked) }] : []
      if (d.kind !== 'nominated') return [d]
      const nomination = nominations.find(n => n.opened === d.opened)
      if (!nomination || !d.by || !d.of) return []
      lastNomination = i
      const hands = nomination.votes.flatMap((id): Hand[] => {
        const seat = seatById(g, id)
        const hand = d.hands.get(id) ?? (seat && { player: playerOf(seat), ghost: false })
        return hand ? [hand] : []
      })
      return [{ kind: 'nomination', opened: d.opened, by: d.by, of: d.of, hands, count: nomination.weight, ...(d.exile ? { exile: true as const } : {}) }]
    })
    // An older day put its leader on the block from the votes alone, with no marker edit.
    if (blocked && lastMark === -1) settled.splice(lastNomination + 1, 0, { kind: 'onBlock', player: playerOf(blocked) })
    chapter.drafts = settled
  }

  const settleReminders = (g: Grimoire) => {
    if (!chapter) return
    chapter.reminders = [...chapter.touched].flatMap((id): Reminded[] => {
      for (const seat of g.seats) {
        const token = seat.tokens.find(t => t.placedBy === id)
        if (token) return [{ player: playerOf(seat), token }]
      }
      return []
    })
  }

  // Setup and the time after the ending have no chapter, so their edits tell no story.
  const record = (draft: Draft) => chapter?.drafts.push(draft)
  const opened = (id: EventId) => chapter?.drafts.find((d): d is Extract<Draft, { kind: 'nominated' }> => d.kind === 'nominated' && d.opened === id)

  for (const event of log) {
    const before = board
    const after = apply(before, event)
    board = after
    if (event.kind === 'phase' || event.kind === 'endGame') {
      // A phase edit that leaves the clock where it was continues the same chapter.
      if (event.kind === 'phase' && after.clock.phase === before.clock.phase && after.clock.night === before.clock.night) continue
      settleDay(before)
      settleReminders(before)
      if (!deal && before.clock.phase === 'setup' && after.clock.phase !== 'setup') {
        deal = before.seats
        meet(after)
      }
      const { phase, night } = after.clock
      chapter = phase === 'night' || phase === 'day'
        ? { opened: event.id, startedAt: event.recordedAt, phase, night, drafts: [], touched: new Set(), reminders: [] }
        : undefined
      if (chapter) chapters.push(chapter)
      continue
    }
    if (after.seats !== before.seats) {
      for (const seat of after.seats) {
        const was = seatById(before, seat.id)
        if (!was) {
          record({ kind: 'joins', player: playerOf(seat) })
        } else if (was !== seat) {
          if (was.name !== seat.name) record({ kind: 'renamed', player: playerOf(seat), was: was.name })
          if (was.alive && !seat.alive) {
            died.set(seat.id, { phase: before.clock.phase, night: before.clock.night })
            record({ kind: 'dies', player: playerOf(was) })
          } else if (!was.alive && seat.alive) {
            died.delete(seat.id)
            record({ kind: 'revives', player: playerOf(seat) })
          }
          if (was.character !== seat.character) {
            // Dealing an empty seat or clearing one changes nobody's character.
            if (!isEmptySeat(was.character) && !isEmptySeat(seat.character) && chapter) {
              const player = playerOf(seat)
              const pair = changed && event.batch === changed.batch && changed.player.character === was.character && changed.from === seat.character
              if (changed && pair) {
                chapter.drafts[changed.draft] = { kind: 'swap', player: changed.player, other: player }
                changed = undefined
              } else {
                changed = event.batch === undefined ? undefined : { batch: event.batch, draft: chapter.drafts.length, from: was.character, player }
                record({ kind: 'becomes', player })
              }
            }
          } else if (was.alignment !== seat.alignment) record({ kind: 'turns', player: playerOf(seat) })
        }
      }
      for (const seat of before.seats) if (!seatById(after, seat.id)) record({ kind: 'leaves', player: playerOf(seat) })
      if (deal) meet(after)
      // Rewriting a note keeps its placement id. Tell only the last wording in each phase.
      if (event.kind === 'placeToken') chapter?.touched.add(event.id)
      if (event.kind === 'setNote') chapter?.touched.add(event.placedBy)
    }
    switch (event.kind) {
      case 'nominate': {
        const by = sideOf(after, event.by)
        const of = sideOf(after, event.of)
        record({ kind: 'nominated', opened: event.id, ...(by ? { by } : {}), ...(of ? { of } : {}), ...(event.exile ? { exile: true } : {}), hands: new Map() })
        break
      }
      case 'vote': {
        const seat = seatById(before, event.seat)
        if (seat) opened(event.nomination)?.hands.set(seat.id, { player: playerOf(seat), ghost: !seat.alive })
        break
      }
      case 'unvote':
        opened(event.nomination)?.hands.delete(event.seat)
        break
      case 'markForExecution':
        record({ kind: 'marked' })
        break
      case 'execute':
      case 'exile': {
        const seat = event.seat === undefined ? undefined : seatById(before, event.seat)
        if (seat) record({ kind: event.kind === 'execute' ? 'executed' : 'exiled', player: playerOf(seat) })
        break
      }
      default:
        break
    }
  }
  settleDay(board)
  settleReminders(board)

  const players = new Map<SeatId, PlayerStory>()
  for (const seat of board.seats) {
    const start = first.get(seat.id)
    const startedAs = start && start.character !== seat.character ? start.character : undefined
    const startedOn = start && start.alignment !== seat.alignment ? start.alignment : undefined
    const death = seat.alive ? undefined : died.get(seat.id)
    if (death || startedAs || startedOn) {
      players.set(seat.id, { ...(death ? { died: death } : {}), ...(startedAs ? { startedAs } : {}), ...(startedOn ? { startedOn } : {}) })
    }
  }
  return {
    chapters: chapters.flatMap(({ drafts, touched: _touched, ...chapter }) => {
      const facts = drafts.filter((d): d is Fact => d.kind !== 'nominated' && d.kind !== 'marked')
      return facts.length || chapter.reminders.length ? [{ ...chapter, facts }] : []
    }),
    players,
    setup: new Map((deal ?? board.seats).filter(s => s.tokens.length).map(s => [s.id, s.tokens])),
  }
}

// Whether the log contains at least one chapter with a recorded fact or surviving reminder,
// short-circuiting during setup or on the first unambiguous in-play fact so the live board
// avoids running a full chronicle reduction on every edit while History is closed.
export const hasRecordedHistory = (log: readonly Event[], script: Script): boolean => {
  let inChapter = false
  let maybe = false
  for (const event of log) {
    if (event.kind === 'phase') {
      inChapter = event.to === 'night' || event.to === 'day'
      continue
    }
    if (event.kind === 'endGame') {
      inChapter = false
      continue
    }
    if (!inChapter) continue
    switch (event.kind) {
      case 'addSeat':
      case 'removeSeat':
        return true
      case 'kill':
      case 'revive':
      case 'setCharacter':
      case 'setAlignment':
      case 'renameSeat':
      case 'placeToken':
      case 'setNote':
      case 'nominate':
      case 'markForExecution':
      case 'execute':
      case 'exile':
      case 'nightProgress':
      case 'dayAction':
      case 'resolveDecision':
      case 'override':
        maybe = true
        break
      default:
        break
    }
  }
  return maybe && chronicleOf(log, script).chapters.length > 0
}
