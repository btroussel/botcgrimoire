import { useContext, useMemo } from 'react'
import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { isEmptySeat } from '../../content'
import { countInGame, useStore } from '../../store'
import { bluffsOf } from '../../store/bluffs'
import { wantsFirstNight } from '../../store/firstNight'
import { listed } from '../../store/scriptSheet'
import { Button, IconButton } from '../../ui/Button'
import { Panel, PanelActionsContext, PanelVisibilityContext } from '../../ui/Panel'
import { Token } from '../../ui/Token'
import { space } from '../../ui/theme'
import { FirstNightTokens } from './FirstNightTokens'
import { bagContents, dealDraw, dealTaken, drawTurns } from './draw'
import { inSheetOrder } from './setup'
import { SetupStep } from './SetupStep'

export const SetupPanel = () => {
  const { board, session, settings, t, append, appendAll, deal } = useStore()
  const visibility = useContext(PanelVisibilityContext)
  const actions = useContext(PanelActionsContext)
  const router = useRouter()
  const script = board?.script
  const open = visibility?.open ?? true
  const roles = useMemo(() => (open && script ? listed(script, settings.locale) : []), [open, script, settings.locale])
  const log = session?.game.log
  const bluffs = useMemo(() => (open && board && log ? bluffsOf(board, log) : []), [open, board, log])
  if (!board) return null
  const empty = board.seats.filter(s => isEmptySeat(s.character))
  const live = session?.lookingAt === undefined
  const draw = live ? session?.game.draw : undefined
  // A bag waits until the seats it could fill are gone.
  const bag = draw && drawTurns(board, draw).length > 0 ? draw : undefined
  const { taken, faceDown } = bag ? bagContents(board, bag) : { taken: [], faceDown: [] }
  const started = taken.length > 0
  // A refill leaves the players' own tokens alone, so it fills only the seats that have none.
  const room = empty.length - taken.length
  const seats = board.seats.length
  const dealt = empty.length === 0
  const someDealt = empty.length < seats
  const changeBag = () => router.setParams({ bag: '1' })
  return <Panel title={t('board.setup')}>
    <View>
      {/* First, so the players can take their seats on their phones before the deal, and without a
          number, since most tables do without it. */}
      {actions?.shareTown ? <SetupStep mark="share" state={actions.sharing ? 'done' : 'later'} title={t('town.share')} onPress={actions.shareTown} /> : null}
      <SetupStep mark={1} state={dealt ? 'done' : 'now'} {...(bag && room > 0 ? {
        action: <IconButton icon="edit" label={t('setup.changeBag')} surface="paper" onPress={changeBag} /> } : {})} title={dealt ? t('setup.stepDealt', { count: seats })
        : bag ? t('setup.stepDeal', { count: bag.tokens.length }) : t('setup.assignedCount', { have: seats - empty.length, of: seats })}>
        {bag ? <>
          {/* Once players draw, one of them may be handing the device back, so the bag stays shut. */}
          {started ? null : <View style={styles.tokens}>
            {inSheetOrder(faceDown.map(token => token.character), roles).map((id, i) => <View key={i} style={styles.token}><Token size={tokenSize} character={id} /></View>)}
          </View>}
          <View style={styles.keys}>
            <Button surface="paper" variant="primary" stacked style={styles.key} icon="players" label={t(started ? 'setup.drawResume' : 'setup.drawBegin')}
              onPress={() => { countInGame('setup.draw'); router.setParams({ draw: 'ready' }) }} />
            {/* The window steps aside so the Storyteller watches the tokens land. */}
            <Button surface="paper" variant="primary" stacked style={styles.key} icon="shuffle" label={t('setup.dealRandom')} onPress={() => {
              countInGame('setup.dealRandom')
              deal(dealDraw(board, bag, Math.random, roles))
              visibility?.onClose()
            }} />
          </View>
        </> : null}
        {room > 0 && !bag ? <Button surface="paper" variant="primary" icon="character" label={t('setup.fillBag')} onPress={changeBag} /> : null}
      </SetupStep>
      <SetupStep mark={2} state={!someDealt ? 'later' : wantsFirstNight(board) ? 'now' : 'done'} title={t('setup.stepPrepare')}>
        {/* Once the seats have characters, what the first night wants out before anyone wakes. */}
        {open && someDealt ? <FirstNightTokens board={board} bluffs={bluffs} locale={settings.locale} live={live} t={t}
          append={append} appendAll={appendAll} onBluffs={actions?.chooseBluffs} /> : null}
      </SetupStep>
      <SetupStep mark={3} state={someDealt ? 'now' : 'later'} last>
        <Button surface="paper" variant={someDealt ? 'primary' : 'secondary'} label={t('setup.startFirstNight')} disabled={!live}
          onPress={() => deal([...(draw ? dealTaken(board, draw, roles) : []), { kind: 'phase', to: 'night', night: 1 }])} />
      </SetupStep>
    </View>
  </Panel>
}

const tokenSize = 34

const styles = StyleSheet.create({
  // The bag at a glance: small discs that overlap a little, so ten stand on one line of a phone.
  tokens: { flexDirection: 'row', flexWrap: 'wrap', paddingLeft: space.sm, rowGap: space.xs },
  token: { marginLeft: -space.sm },
  keys: { flexDirection: 'row', gap: space.sm },
  key: { flex: 1 },
})
