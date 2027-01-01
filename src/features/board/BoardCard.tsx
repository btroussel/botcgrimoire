// The card as a board brings it up: its dialog, the script's characters as its keys, what it
// offers while empty and its labels. It is mounted only while a card is up, so none of that is
// built for a board that shows none. The Storyteller's board and a player's screen of a shared
// town bring up the same card.
import { useMemo } from 'react'
import { Modal } from 'react-native'

import type { BoardColour, CharacterId } from '../../content'
import { useBackCloses } from '../../ui/back'
import { useBoardInteraction } from '../../ui/BoardInteraction'
import type { CardSpec } from '../../ui/BoardInteraction'
import { Card } from './Card'
import { characterGroups } from './seat'
import { useCardOffers } from './useCards'
import { useEdits } from './useEdits'

export const BoardCard = ({ spec, colour, bluffs, onBluffs }: {
  readonly spec: CardSpec
  readonly colour: BoardColour // the scenery of the board that brings it up, which it stands on
  readonly bluffs: readonly CharacterId[] // the saved ones, which the not-in-play phrase writes
  readonly onBluffs: () => void // opens the bluffs drawer, on the way to that card
}) => <CardDialog spec={spec} colour={colour} offers={useCardOffers(bluffs, onBluffs)} />

// The card on a player's own screen of a shared town: the same blank card, offering nothing
// written, since the answers, the phrases and a script's cards are the Storyteller's to give.
const nothing = { answers: [], presets: [] }
export const PlayerCard = ({ spec, colour }: { readonly spec: CardSpec; readonly colour: BoardColour }) => <CardDialog spec={spec} colour={colour} offers={nothing} />

const CardDialog = ({ spec, colour, offers }: { readonly spec: CardSpec; readonly colour: BoardColour; readonly offers: ReturnType<typeof useCardOffers> }) => {
  const e = useEdits()
  const { closeCard } = useBoardInteraction()
  useBackCloses(true)
  const script = e.board?.script
  const keyGroups = e.keyGroups
  const keys = useMemo(() => (script ? keyGroups(characterGroups(script)) : []), [script, keyGroups])
  if (!e.board) return null
  const t = e.t
  return (
    // A card's words and tokens change as they are typed, so the dialog is named for the action.
    <Modal visible animationType="none" onRequestClose={closeCard} aria-label={t('board.show')}>
      <Card spec={spec} colour={colour} keys={keys} answers={offers.answers} presets={offers.presets}
        onDismiss={closeCard}
        labels={{
          close: t('common.close'), placeholder: t('board.notePlaceholder'), message: t('board.noteMessage'),
          keyboard: t('board.noteKeyboard'), letters: t('board.noteLetters'), tokens: t('board.noteTokens'),
        }} />
    </Modal>
  )
}
