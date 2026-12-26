import { memo, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { CharacterId } from '../../content'
import { useStore } from '../../store'
import type { Listed } from '../../store/scriptSheet'
import { sheetGroups, teamLabels } from '../../store/scriptSheet'
import { Button } from '../../ui/Button'
import { Drawer } from '../../ui/Drawer'
import { palette, space, type } from '../../ui/theme'
import { TokenKeys } from '../../ui/TokenKeys'

// The character a Drunk or Lunatic in the bag shows its player. Clearing hands the
// choice back to the bag, so it is offered only once a character is chosen.
export const ShownPicker = memo(function ShownPicker({ name, choices, chosen, visible, onClose, onChoose }: {
  readonly name: string; readonly choices: readonly Listed[]; readonly chosen: CharacterId | undefined
  readonly visible: boolean; readonly onClose: () => void; readonly onChoose: (shown: CharacterId | undefined) => void
}) {
  const { t } = useStore()
  const [shownChoices, setShownChoices] = useState<readonly Listed[] | undefined>(() => (visible ? choices : undefined))
  if (visible && shownChoices !== choices) setShownChoices(choices)
  const groups = useMemo(() => sheetGroups(shownChoices ?? [], teamLabels(t)).map(group => ({ key: group.team, label: group.label,
    color: palette.teamOnPaper[group.team], keys: group.rows.map(row => ({ id: row.id, name: row.name })) })), [shownChoices, t])
  return <Drawer page visible={visible} title={t('setup.disguiseTitle', { name })} onClose={onClose} closeLabel={t('common.close')}
    // At the foot, apart from the cross, as a seat's Clear character is.
    {...(chosen ? { dock: <View style={styles.clear}><Button variant="text" surface="paper" label={t('setup.disguiseClear')} onPress={() => onChoose(undefined)} /></View> } : {})}>
    {choices.length === 0 ? <Text style={[type.text.body, styles.empty, { color: palette.inkMuted }]}>{t('board.nothingMatches')}</Text> : null}
    <TokenKeys groups={groups} chosen={chosen ? [chosen] : []} onPress={k => onChoose(k.id as CharacterId)} />
  </Drawer>
})

const styles = StyleSheet.create({
  clear: { alignItems: 'flex-start' },
  empty: { paddingVertical: space.lg, textAlign: 'center' },
})
