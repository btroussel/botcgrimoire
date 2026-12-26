// The bag of a game that is open, changed on the sheet that filled it for a new game. Saving
// refills only what is still face down, and lands back on the setup window.
import { useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useWindowDimensions } from 'react-native'

import { isEmptySeat, isLoose } from '../../content'
import type { CharacterId } from '../../content'
import type { Grimoire, Payload } from '../../engine'
import type { Draw } from '../../store'
import { countInGame, useStore } from '../../store'
import { listed } from '../../store/scriptSheet'
import { useBackStep } from '../../ui/back'
import { Enter } from '../../ui/Enter'
import { Screen } from '../../ui/Screen'
import { bagContents, chosenTokens, outsideBag, refillBag, withShown } from './draw'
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
  if (!editable) return <Screen title={t(session?.game.draw ? 'setup.changeBag' : 'setup.fillBag')} surface="paper" onBack={leave} backLabel={t('setup.drawBack')}>{null}</Screen>
  return <EditBag board={editable} draw={session?.game.draw} onLeave={leave} />
}

const EditBag = ({ board, draw, onLeave }: { readonly board: Grimoire; readonly draw: Draw | undefined; readonly onLeave: () => void }) => {
  const { settings, t, appendAll, setDraw } = useStore()
  const { width } = useWindowDimensions()
  const roles = useMemo(() => listed(board.script, settings.locale), [board.script, settings.locale])
  const { taken, faceDown } = draw ? bagContents(board, draw) : { taken: [], faceDown: [] }
  const outside = useMemo(() => outsideBag(board, draw), [board, draw])
  // A player who drew keeps their token, so the bag is for the empty seats that have none.
  const room = board.seats.filter(seat => isEmptySeat(seat.character)).length - taken.length
  // The characters off the seats are picked on the same sheet, so they come along.
  const [bag, setBag] = useState<readonly CharacterId[]>(() =>
    [...new Set([...board.loose, ...faceDown.map(token => token.character).filter(isLoose)]), ...seatedCharacters(faceDown.map(token => token.character)).slice(0, room)])
  const [shows, setShows] = useState<ReadonlyMap<CharacterId, CharacterId>>(() =>
    new Map(faceDown.flatMap(token => token.chosen && token.shown ? [[token.character, token.shown]] : [])))
  useBackStep(onLeave)
  const save = () => {
    countInGame('setup.fillBag')
    const loose = [...new Set(bag.filter(isLoose))]
    const changes: Payload[] = [
      ...loose.filter(id => !board.loose.includes(id)).map((character): Payload => ({ kind: 'addLoose', character })),
      // Only what the sheet lists can be taken out on it.
      ...board.loose.filter(id => !loose.includes(id) && roles.some(role => role.id === id)).map((character): Payload => ({ kind: 'removeLoose', character })),
    ]
    if (changes.length > 0) appendAll(changes)
    setDraw(refillBag(board, draw, seatedCharacters(bag), roles, chosenTokens(shows)))
    onLeave()
  }
  return <Screen title={t(draw ? 'setup.changeBag' : 'setup.fillBag')} onBack={onLeave} backLabel={t('setup.drawBack')} surface="paper" scroll={false}
    {...(width >= paneFrom ? { contentMax: width } : {})}>
    <Enter>
      {/* The usual counts are for a whole table, so a bag for some of its seats aims for none. */}
      <SetupScriptSheet editing script={board.script} count={room} target={room === board.seats.length ? dealTarget(room, bag) : {}} bag={bag} outside={outside} shows={shows}
        onBag={setBag} onShow={(character, shown) => setShows(current => withShown(current, character, shown))} onDone={save} />
    </Enter>
  </Screen>
}
