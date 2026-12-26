// The bag of a game that is open, changed on the sheet that filled it for a new game. It holds
// the whole table, and saving lands back on the setup window.
import { useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useWindowDimensions } from 'react-native'

import { isLoose } from '../../content'
import type { CharacterId } from '../../content'
import type { Grimoire, Payload } from '../../engine'
import type { Draw } from '../../store'
import { countInGame, useStore } from '../../store'
import { listed } from '../../store/scriptSheet'
import { useBackStep } from '../../ui/back'
import { Enter } from '../../ui/Enter'
import { Screen } from '../../ui/Screen'
import { bagContents, bagFor, besideBag, chosenTokens, recast, settledTokens, withShown } from './draw'
import { dealTarget, seatedCharacters } from './setup'
import { SetupScriptSheet, paneFrom } from './SetupScriptSheet'
import { useOpenGame } from './useOpenGame'

export const BagScreen = ({ id }: { readonly id: string }) => {
  const { session, t } = useStore()
  const router = useRouter()
  const { board, missing } = useOpenGame(id)
  const editable = board && session?.lookingAt === undefined && board.clock.phase === 'setup' ? board : undefined
  const leave = () => router.setParams({ bag: '' })
  // The board says what is wrong with a game that is gone, and shows one whose setup is over.
  const pointless = missing || (!!board && !editable)
  useEffect(() => { if (pointless) router.setParams({ bag: '' }) }, [pointless, router])
  if (!editable) return <Screen title={t('setup.changeBag')} surface="paper" onBack={leave} backLabel={t('setup.drawBack')}>{null}</Screen>
  return <EditBag board={editable} saved={session?.game.draw} onLeave={leave} />
}

const EditBag = ({ board, saved, onLeave }: { readonly board: Grimoire; readonly saved: Draw | undefined; readonly onLeave: () => void }) => {
  const { settings, t, deal } = useStore()
  const { width } = useWindowDimensions()
  const roles = useMemo(() => listed(board.script, settings.locale), [board.script, settings.locale])
  const draw = useMemo(() => bagFor(board, saved, roles), [board, saved, roles])
  const settled = useMemo(() => settledTokens(board, draw, roles), [board, draw, roles])
  const count = board.seats.length - besideBag(board, roles).size
  const faceDown = draw ? bagContents(board, draw).faceDown : []
  // The whole table is picked at once, so what players hold is on the sheet beside the bag, with
  // the characters that take no seat.
  const [bag, setBag] = useState<readonly CharacterId[]>(() => {
    const cast = [...settled, ...faceDown].map(token => token.character)
    return [...new Set([...board.loose, ...cast.filter(isLoose)]), ...seatedCharacters(cast)]
  })
  const [shows, setShows] = useState<ReadonlyMap<CharacterId, CharacterId>>(() =>
    new Map(faceDown.flatMap(token => token.chosen && token.shown ? [[token.character, token.shown]] : [])))
  useBackStep(onLeave)
  const save = () => {
    countInGame('setup.fillBag')
    const next = recast(board, draw, bag, roles, chosenTokens(shows))
    const loose = [...new Set(bag.filter(isLoose))]
    const changes: Payload[] = [
      ...next.events,
      ...loose.filter(id => !board.loose.includes(id)).map((character): Payload => ({ kind: 'addLoose', character })),
      // Only what the sheet lists can be taken out on it.
      ...board.loose.filter(id => !loose.includes(id) && roles.some(role => role.id === id)).map((character): Payload => ({ kind: 'removeLoose', character })),
    ]
    deal(changes, next.draw)
    onLeave()
  }
  return <Screen title={t(draw || settled.length > 0 ? 'setup.changeBag' : 'setup.fillBag')} onBack={onLeave} backLabel={t('setup.drawBack')} surface="paper" scroll={false}
    {...(width >= paneFrom ? { contentMax: width } : {})}>
    <Enter>
      <SetupScriptSheet editing script={board.script} count={count} target={dealTarget(count, bag)} bag={bag} settled={settled} shows={shows}
        onBag={setBag} onShow={(character, shown) => setShows(current => withShown(current, character, shown))} onDone={save} />
    </Enter>
  </Screen>
}
