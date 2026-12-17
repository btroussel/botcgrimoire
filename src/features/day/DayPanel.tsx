import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Translate } from '../../content'
import type { EventId, Nomination } from '../../engine'
import { asEventId, exileThreshold, nominationThresholds, onTheBlock, today } from '../../engine'
import { useStore } from '../../store'
import { readOpenBallot, writeOpenBallot } from '../../store/openBallot'
import { useBoardInteraction } from '../../ui/BoardInteraction'
import { Button, IconButton, focusRingProps } from '../../ui/Button'
import { Confirm } from '../../ui/Confirm'
import { Panel } from '../../ui/Panel'
import { Icon, NominationArrow } from '../../ui/icons'
import { palette, radius, space, type } from '../../ui/theme'
import { DayTimerControls } from './DayTimer'
import { askedSeats, countOrder, votingOrder } from './votes'
import { NominationControls } from './NominationControls'
import type { VoteKeys } from './NominationControls'
import { blockByHand, cancelNomination, confirmNomination, countEdits, countResult, endDay } from './nominationEdits'

export const DayPanel = () => {
  const { board, session, append, appendAll, settings, t } = useStore()
  const interaction = useBoardInteraction()
  const [expanded, setExpanded] = useState<EventId>()
  const [activeId, setActiveId] = useState<EventId | undefined>(() => readOpenBallot(session?.game.id))
  const gameId = session?.game.id
  useEffect(() => { if (gameId) writeOpenBallot(gameId, activeId) }, [gameId, activeId])
  const { cancelRequest, setSeatAction, setNominate, setExile, setCenterPanel, setCountStart } = interaction
  useEffect(() => cancelRequest, [cancelRequest])
  const nominations = useMemo(() => board ? today(board)?.nominations ?? [] : [], [board])
  // Undoing the answer that closed a vote gives the ballot back unconfirmed, so the count reopens
  // on it even after its result was put away.
  const log = session?.game.log
  const [seen, setSeen] = useState(log)
  if (log !== seen) {
    setSeen(log)
    const undone = log && seen && log.length < seen.length ? seen.slice(log.length).find(e => e.kind === 'setVoteTotal') : undefined
    if (undone?.kind === 'setVoteTotal' && nominations.some(n => n.opened === undone.nomination)) setActiveId(undone.nomination)
  }
  const current = nominations.find(n => n.opened === activeId)
  const replaying = session?.lookingAt !== undefined
  // The seat the count is asking, read from the log so Undo, a reload and a second window agree on
  // it. A closed vote asks no one: its result stays up until the Storyteller puts it away.
  const result = useMemo(() => log && current ? countResult(log, current) : undefined, [log, current])
  const asked = useMemo(() => {
    if (!board || !log || !current || result) return undefined
    const order = countOrder(board.seats.map(seat => seat.id), current.of)
    return order[askedSeats(log, current.opened, order)]
  }, [board, log, current, result])
  const name = useCallback((id: string) => board?.seats.find(seat => seat.id === id)?.name ?? t('board.storyteller'), [board, t])
  const ballotTitle = useCallback((n: Nomination) => n.exile ? t('day.exileOf', { of: name(n.of) })
    : t('day.nominationArrow', { by: name(n.by), of: name(n.of) }), [name, t])
  // The ring hands back its seats' ids as plain strings; each one names a seat on this board.
  const seatIn = useCallback((id: string) => board?.seats.find(seat => seat.id === id)?.id, [board])

  const closeVoting = useCallback(() => setActiveId(undefined), [])
  const cancel = useCallback((nomination: Nomination) => {
    if (!session || replaying) return
    appendAll(cancelNomination(session.game.log, nomination))
    if (expanded === nomination.opened) setExpanded(undefined)
    if (current?.opened === nomination.opened) closeVoting()
  }, [session, replaying, appendAll, expanded, current, closeVoting])

  // Ref-backed handlers let DayPanel register nominate, exile and vote tapping once instead of
  // tearing down and re-registering through BoardInteractionProvider on every board edit.
  const latest = useRef({ board, session, replaying, current, append, appendAll, seatIn })
  useLayoutEffect(() => { latest.current = { board, session, replaying, current, append, appendAll, seatIn } })

  // A tap on a token toggles that player's hand. On the seat being asked or one further round it
  // is an answer, so the count moves on past it and the seats it jumped kept their hands down.
  const tapVote = useCallback((id: string) => {
    const { board: curBoard, current: active, session: curSession, seatIn: findSeat, appendAll: pushAll } = latest.current
    const seat = findSeat(id)
    if (!curBoard || !curSession || !active || !seat) return
    pushAll(countEdits(curBoard, curSession.game.log, active, seat, !active.votes.includes(seat)))
  }, [])

  // While the count runs every token takes a tap. A dead player with no ghost vote left still
  // raises a hand, since an ability can let them vote again. Each hand shows its place in the
  // count, the number the Storyteller says out loud. Once the vote has closed the seats open
  // their menus again.
  const counting = !!current && !result && !replaying
  useEffect(() => {
    if (!board || !current || !counting) {
      setSeatAction(undefined)
      return
    }
    const allowed = board.seats.map(seat => seat.id)
    setSeatAction({
      allowed,
      marked: votingOrder(allowed, current.of, current.votes),
      markedLabel: place => t('day.voteNumber', { n: place }),
      ...(asked ? { current: asked, currentLabel: t('day.asked') } : {}),
      onTap: tapVote,
    })
  }, [board, current, counting, asked, t, tapVote, setSeatAction])
  useEffect(() => () => setSeatAction(undefined), [setSeatAction])

  const nominate = useCallback((nominator: string, nominee: string) => {
    const { board: curBoard, session: curSession, replaying: isReplaying, appendAll: pushAll, seatIn: findSeat } = latest.current
    if (!curBoard || !curSession || isReplaying || curBoard.clock.phase !== 'day') return
    const day = today(curBoard)
    const by = findSeat(nominator)
    const of = findSeat(nominee)
    if (!by || !of) return
    const initializeMarker = day?.markedForExecution === undefined
    pushAll([
      ...(initializeMarker ? [{ kind: 'markForExecution' as const, seat: onTheBlock(curBoard) ?? null }] : []),
      { kind: 'nominate', by, of },
    ])
    setActiveId(asEventId(curSession.game.log.length + (initializeMarker ? 1 : 0)))
    setExpanded(undefined)
  }, [])
  useEffect(() => {
    setNominate(nominate)
    return () => setNominate(undefined)
  }, [nominate, setNominate])

  // An exile leaves the execution's marker alone, so it opens with no marker edit.
  const exile = useCallback((traveller: string) => {
    const { board: curBoard, session: curSession, replaying: isReplaying, append: push, seatIn: findSeat } = latest.current
    if (!curBoard || !curSession || isReplaying || curBoard.clock.phase !== 'day') return
    const of = findSeat(traveller)
    if (!of) return
    push({ kind: 'nominate', by: 'storyteller', of, exile: true })
    setActiveId(asEventId(curSession.game.log.length))
    setExpanded(undefined)
  }, [])
  useEffect(() => {
    setExile(exile)
    return () => setExile(undefined)
  }, [exile, setExile])

  // A vote that closes without putting its nominee on the block asks whether to put them there
  // anyway. The question waits half a second, as the dock's result keys do, so a tap meant for the
  // count can't answer it. Each closing of the count asks once, so an Undo and a recount ask again.
  const byHand = useMemo(() => board && current && result && !result.onBlock && !replaying ? blockByHand(board, current) : [],
    [board, current, result, replaying])
  const closing = byHand.length && current && log ? `${current.opened}@${log.length}` : undefined
  const [questioned, setQuestioned] = useState<string>()
  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(() => setQuestioned(closing), 500)
    return () => clearTimeout(timer)
  }, [closing])
  const names = useMemo(() => new Intl.ListFormat(settings.locale, { type: 'conjunction' }), [settings.locale])
  const holder = board ? onTheBlock(board) : undefined
  const asking = !!closing && questioned === closing
  const question = current ? <Confirm visible={asking}
    title={t('day.blockQuestion', { name: name(current.of) })}
    message={[current.votes.length ? t('day.blockHands', { count: current.weight, names: names.format(current.votes.map(name)) }) : t('day.noVoters'),
      holder && holder !== current.of ? t('day.blockReplaces', { name: name(holder) }) : ''].filter(Boolean).join(' ')}
    confirmLabel={t('board.onBlock')} cancelLabel={t('day.blockNo')}
    onConfirm={() => { appendAll(byHand); closeVoting() }} onCancel={closeVoting} /> : null

  const controls = useMemo(() => {
    if (!board || !current || !log || replaying) return null
    // The question takes the dock's place: both of its answers put the vote away, so the dock's
    // own Done under it would be a second window for the same thing. The vote is still open, so
    // the board is handed an empty panel and holds its foot, its birds and the tour as they are.
    if (asking) return <></>
    // Leaving a count early closes it as the last answer would, the seats not reached keeping
    // their hands down. Escape does it on a keyboard; Done does where every seat has answered and
    // the vote is still open, as one left open by an older version can be.
    const close = () => {
      if (!result) appendAll(confirmNomination(board, log, current))
      closeVoting()
    }
    // End vote closes the count where it stands, as the nominee's own answer would: the seats not
    // reached keep their hands down and the result comes up, so Undo opens the count again.
    const keys: VoteKeys = asked ? { kind: 'count', asked: name(asked), onAnswer: up => appendAll(countEdits(board, log, current, asked, up)),
      onEnd: () => appendAll(confirmNomination(board, log, current)) }
      : result?.onBlock ? { kind: 'block', onKeep: closeVoting, onCancel: () => { append({ kind: 'markForExecution', seat: result.before }); closeVoting() } }
      : { kind: 'done', onDone: close }
    return <NominationControls title={ballotTitle(current)} by={name(current.by)} of={name(current.of)} exile={!!current.exile} count={current.weight}
      thresholds={current.exile ? { execute: exileThreshold(board) } : nominationThresholds(board, current.opened)} keys={keys} onEscape={close} t={t} />
  }, [board, current, log, replaying, asking, result, asked, ballotTitle, name, t, closeVoting, append, appendAll])
  useEffect(() => {
    setCenterPanel(controls)
  }, [controls, setCenterPanel])
  useEffect(() => () => setCenterPanel(null), [setCenterPanel])
  const countStart = useMemo(
    () => (current && counting ? { nominee: current.of, label: ballotTitle(current) } : undefined),
    [current, counting, ballotTitle],
  )
  useEffect(() => {
    setCountStart(countStart)
  }, [countStart, setCountStart])
  useEffect(() => () => setCountStart(undefined), [setCountStart])
  if (activeId !== undefined && !current) closeVoting()
  if (!board) return null
  const title = t('board.day', { n: board.clock.night })
  const blocked = onTheBlock(board)
  // The skull sits on a seat, so its chip goes on that player's latest nomination.
  const blockRow = nominations.findLast(n => !n.exile && n.of === blocked)?.opened
  const next = board.clock.night + 1
  const startNight = (execute: boolean) => appendAll(endDay(board, { execute }))
  // With the skull on a player the day ends in one of two ways. The heading says once what both
  // keys do next, so each key names only its own answer, with Execute under the right thumb.
  const nightTitle = t('day.startNight', { n: next })
  const footer = blocked ? <View style={styles.endDay}>
    <Text accessibilityRole="header" aria-level={2} style={[type.display.title, styles.ink, styles.endDayTitle]}>{nightTitle}</Text>
    <View role="group" accessibilityLabel={nightTitle} style={styles.endDayKeys}>
      <Button surface="paper" label={t('day.noExecution')} disabled={replaying} onPress={() => startNight(false)} style={styles.endDayKey} />
      <Button surface="paper" variant="primary" label={t('day.execute', { name: name(blocked) })} disabled={replaying}
        onPress={() => startNight(true)} style={styles.endDayKey} />
    </View>
  </View> : <Button surface="paper" variant="primary" label={t('day.manualNight')} disabled={replaying} onPress={() => startNight(false)} />
  return <>{question}<Panel title={title} footer={footer}>
    <DayTimerControls />
    {nominations.map(n => <NominationRow key={n.opened} by={name(n.by)} of={name(n.of)} exile={!!n.exile} count={n.weight}
      voters={n.votes.map(name)} onBlock={n.opened === blockRow} expanded={expanded === n.opened} t={t}
      onToggle={() => setExpanded(expanded === n.opened ? undefined : n.opened)} onCancel={() => cancel(n)} />)}
  </Panel></>
}

// A ledger line: the names, the count in a column on the right where the eye compares the day's
// votes, and the skull's own chip on the row that put a player on the block, so the list says
// what the board says. A tap on the row lists the hands.
const NominationRow = ({ by, of, exile, count, voters, onBlock, expanded, t, onToggle, onCancel }: {
  readonly by: string
  readonly of: string
  readonly exile: boolean
  readonly count: number
  readonly voters: readonly string[]
  readonly onBlock: boolean
  readonly expanded: boolean
  readonly t: Translate
  readonly onToggle: () => void
  readonly onCancel: () => void
}) => (
  <View style={styles.row}>
    <View style={styles.rowLine}>
      <Pressable {...focusRingProps('paper')} accessibilityRole="button" aria-expanded={expanded}
        accessibilityLabel={[t(exile ? 'day.manualExile' : 'day.manualNomination', { by, of, count }), onBlock ? t('board.onBlock') : ''].filter(Boolean).join('. ')}
        onPress={onToggle}
        style={state => [styles.summary, (expanded || state.pressed) && styles.summaryOpen]}>
        <View style={styles.names}>
          <Text style={[type.text.strong, styles.ink]}>
            {exile ? t('day.exileOf', { of }) : <>{by} <NominationArrow color={palette.wine} /> {of}</>}
          </Text>
          {onBlock ? <View style={styles.block}>
            <Icon name="skull" size={13} color={palette.parchment} />
            <Text style={[type.text.small, styles.blockLabel]}>{t('board.onBlock')}</Text>
          </View> : null}
        </View>
        <Text style={styles.tally}>
          <Text style={styles.count}>{count}</Text>
          {'\n'}
          <Text style={[type.text.small, styles.muted]}>{t('day.votesLabel', { count })}</Text>
        </Text>
      </Pressable>
      <IconButton surface="paper" icon="close" label={t(exile ? 'day.cancelExile' : 'day.cancelNomination', { by, of })} onPress={onCancel} />
    </View>
    {expanded ? <View style={styles.voters}>
      {voters.length ? voters.map((voter, i) => <Text key={i} style={[type.text.body, styles.ink, styles.voter]}>{voter}</Text>)
        : <Text style={[type.text.small, styles.muted]}>{t('day.noVoters')}</Text>}
    </View> : null}
  </View>
)

const styles = StyleSheet.create({
  row: { borderBottomWidth: 1, borderColor: palette.parchmentShade },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  summary: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.xs,
    borderRadius: radius.control },
  summaryOpen: { backgroundColor: palette.paperInset },
  names: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: space.xxs },
  block: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, backgroundColor: palette.ink, borderRadius: 999,
    paddingLeft: space.xxs + 1, paddingRight: space.sm, paddingVertical: 1 },
  blockLabel: { color: palette.parchment, fontSize: 12, lineHeight: 16 },
  tally: { textAlign: 'right', fontSize: 12, lineHeight: 14 },
  count: { ...type.text.tally, fontSize: 24, lineHeight: 26, color: palette.ink },
  ink: { color: palette.ink },
  muted: { color: palette.inkMuted },
  voters: { paddingHorizontal: space.md, paddingBottom: space.md, flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xs },
  voter: { width: '50%', minWidth: 0, paddingRight: space.sm },
  endDay: { gap: space.md },
  endDayTitle: { textAlign: 'center' },
  endDayKeys: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  endDayKey: { flex: 1, minWidth: 0 },
})
