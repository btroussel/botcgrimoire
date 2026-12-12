import { memo, useMemo } from 'react'
import type { Locale, Translate } from '../../content'
import { seatName } from '../../content'
import type { SeatId } from '../../engine'
import type { Chapter, Side } from '../../store/chronicle'
import { Icon } from '../../ui/icons'
import { palette } from '../../ui/theme'

interface Props {
  readonly chapters: readonly Chapter[]
  readonly players: readonly { readonly id: SeatId; readonly text: string }[]
  readonly locale: Locale
  readonly t: Translate
}

// A tally may have been entered by hand. Keep it even when nobody's hand was recorded.
export const VoteTable = memo(function VoteTable({ chapters, players, locale, t }: Props) {
  const votes = useMemo(() => chapters.flatMap(chapter => chapter.facts.flatMap(fact => fact.kind === 'nomination'
    ? [{ chapter, fact, hands: new Map(fact.hands.map(hand => [hand.player.id, hand])) }] : [])), [chapters])
  if (votes.length === 0) return null
  const side = (player: Side) => player === 'storyteller' ? t('board.storyteller') : seatName(locale, player.name)
  const voters = players.filter(p => votes.some(v => v.hands.has(p.id)))
  return (
    <details className="history-votes">
      <summary>
        <Icon name="hand" size={20} color={palette.wine} />
        {t('history.voteTable')}
        <Icon name="chevronDown" size={18} color={palette.wine} />
      </summary>
      <div className="history-vote-scroll" tabIndex={0} role="region" aria-label={t('history.voteTable')}>
        <table aria-label={t('history.voteTable')}>
          <thead>
            <tr>
              <th scope="col">{t('history.voters')}</th>
              {votes.map(({ chapter, fact }) => (
                <th scope="col" key={fact.opened}>
                  <span>{t(`board.${chapter.phase}`, { n: chapter.night })}</span>
                  {fact.exile ? t('day.exileOf', { of: side(fact.of) }) : <>{side(fact.by)} → {side(fact.of)}</>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {voters.map(voter => (
              <tr key={voter.id}>
                <th scope="row">{voter.text}</th>
                {votes.map(({ fact, hands }) => {
                  const hand = hands.get(voter.id)
                  const label = hand?.ghost ? t('history.voterGhost', { name: side(hand.player) }) : t('day.handUp')
                  return (
                    <td key={fact.opened}>
                      {hand ? <span role="img" aria-label={label} title={label}>
                        <Icon name="hand" size={18} color={hand.ghost ? palette.inkMuted : palette.wine} />
                        {hand.ghost ? <Icon name="skull" size={16} color={palette.inkMuted} /> : null}
                      </span> : null}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t('history.votes')}</th>
              {votes.map(({ fact }) => <td key={fact.opened}>{fact.count}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      {voters.length ? null : <p className="history-muted">{t('day.noVoters')}</p>}
    </details>
  )
})
