// The board's edits bound to the store: the open board and log, the words in the locale, and one
// `append` for every edit on the board. The seat menu, the pickers and the corners read this;
// the pure module beside it decides what each row shows and what each tap appends.
import { createContext, useCallback, useContext, useMemo } from 'react'

import type { Locale, Team, Translate } from '../../content'
import { asCharacterId, gameText } from '../../content'
import type { Event, Grimoire, Payload } from '../../engine'
import { useStore } from '../../store'
import { teamLabels } from '../../store/scriptSheet'
import { palette } from '../../ui/theme'
import type { TokenKeyGroup } from '../../ui/TokenKeys'
import type { CharacterGroup } from './seat'

export interface Edits {

  readonly locale: Locale
  readonly t: Translate
  readonly board?: Grimoire
  readonly log: readonly Event[]
  readonly lookingBack: boolean // every appending control is disabled while set
  readonly name: (id: string) => string // a character's name in the locale
  readonly ability: (id: string) => string
  readonly teamLabel: (team: Team) => string
  readonly keyGroups: (groups: readonly CharacterGroup[]) => readonly TokenKeyGroup[] // token keys, each team under its label and colour
  readonly append: (payload: Payload) => void
  readonly appendAll: (payloads: readonly Payload[]) => void
}

// A grimoire that is not the open game's, such as a player's own grimoire of a shared town, hands
// its board and its appends to the same pieces through this.
export interface LocalGrimoire {
  readonly board: Grimoire
  readonly log: readonly Event[]
  readonly append: (payload: Payload) => void
  readonly appendAll: (payloads: readonly Payload[]) => void
}
export const LocalGrimoireContext = createContext<LocalGrimoire | undefined>(undefined)

export const useEdits = (): Edits => {
  const local = useContext(LocalGrimoireContext)
  const store = useStore()
  const locale = store.settings.locale
  const t = store.t
  const text = useMemo(() => gameText(locale), [locale])
  const name = useCallback((id: string) => text.role(asCharacterId(id)).name, [text])
  const ability = useCallback((id: string) => text.role(asCharacterId(id)).ability, [text])
  const teams = useMemo(() => teamLabels(t), [t])
  const teamLabel = useCallback((team: Team) => teams[team], [teams])
  const keyGroups = useCallback((groups: readonly CharacterGroup[]) => groups.map((g) => ({
    key: g.team, label: teams[g.team], color: palette.teamOnPaper[g.team], keys: g.ids.map((id) => ({ id, name: name(id) })),
  })), [teams, name])
  const board = local ? local.board : store.board
  const log = local ? local.log : store.session?.game.log
  const lookingBack = !local && store.session?.lookingAt !== undefined
  const { append, appendAll } = local ?? store

  // One record, remade only when the board or the words move, so a sheet reading it does not
  // re-render on every store tick.
  return useMemo<Edits>(
    () => ({
      locale,
      t,
      ...(board ? { board } : {}),
      log: log ?? [],
      lookingBack,
      name,
      ability,
      teamLabel,
      keyGroups,
      append,
      appendAll,
    }),
    [locale, t, board, log, lookingBack, name, ability, teamLabel, keyGroups, append, appendAll],
  )
}
