import { memo, useMemo, useState } from 'react'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'

import type { CharacterId, Script, Translate } from '../../content'
import { isLoose } from '../../content'
import { useStore } from '../../store'
import type { Listed } from '../../store/scriptSheet'
import { listed, sheetGroups, teamLabels } from '../../store/scriptSheet'
import { Button, IconButton } from '../../ui/Button'
import { Drawer, useOnOpen } from '../../ui/Drawer'
import { palette, space, tabular, type } from '../../ui/theme'
import type { TokenKeyGroup } from '../../ui/TokenKeys'
import { TokenKeys } from '../../ui/TokenKeys'
import { randomBag } from './randomBag'

const emptyGroups: readonly TokenKeyGroup[] = []

// The same team rows of token keys as the seat's character drawer, so a bag is picked by art.
const keyGroups = (roles: readonly Listed[], t: Translate) =>
  sheetGroups(roles, teamLabels(t)).map(group => ({ key: group.team, label: group.label, color: palette.teamOnPaper[group.team],
    keys: group.rows.map(row => ({ id: row.id, name: row.name })) }))

// The keys pick the bag as the bluffs drawer picks bluffs: a tap puts a character in or takes it
// back out, the ticked keys are the bag and the count stands for what is scrolled away. A long
// press puts in one more copy, as on the new game sheet, and the key's badge counts them. The bag
// holds as many tokens as there are seats for it.
export const BagPicker = memo(function BagPicker({ script, count, selected, visible, onClose, onFill }: {
  readonly script: Script; readonly count: number; readonly selected: readonly CharacterId[]
  readonly visible: boolean; readonly onClose: () => void; readonly onFill: (bag: readonly CharacterId[]) => void
}) {
  const { t, settings } = useStore()
  const { width } = useWindowDimensions()
  const [bag, setBag] = useState<readonly CharacterId[]>(() => selected.slice(0, count))
  useOnOpen(visible, () => setBag(selected.slice(0, count)))
  const [shownScript, setShownScript] = useState<Script | undefined>(() => (visible ? script : undefined))
  if (visible && shownScript !== script) setShownScript(script)
  const [shuffleError, setShuffleError] = useState(false)
  useOnOpen(visible, () => setShuffleError(false))
  const { empty, roles, groups } = useMemo(() => {
    if (!shownScript) return { empty: true, roles: [], groups: emptyGroups }
    const roles = listed(shownScript, settings.locale).filter(role => !isLoose(role.id))
    return { empty: roles.length === 0, roles, groups: keyGroups(roles, t) }
  }, [shownScript, settings.locale, t])
  const full = bag.length >= count
  const pick = (next: readonly CharacterId[]) => { setShuffleError(false); setBag(next) }
  const toggle = (id: CharacterId) => pick(bag.includes(id) ? bag.filter(have => have !== id) : full ? bag : [...bag, id])
  const addCopy = (id: CharacterId) => { if (!full) pick([...bag, id]) }
  // The same draw as the new game sheet's Shuffle, for the seats this bag fills. The sheet offers
  // only characters that take a seat, so the draw does too and everything it picks is in sight.
  const shuffle = () => {
    const next = randomBag(roles, count)
    setShuffleError(next === undefined)
    if (next) setBag(next)
  }
  return <Drawer visible={visible} title={t('setup.fillBag')} onClose={onClose} closeLabel={t('common.close')}
    dock={<View style={styles.dock}>
      {shuffleError ? <Text accessibilityRole="alert" style={[type.text.small, { color: palette.danger }]}>{t('setup.shuffleUnavailable')}</Text> : null}
      <View style={styles.actions}>
        <Text accessibilityLiveRegion="polite" style={[type.text.strong, tabular, { color: palette.ink }]}>{t('setup.ofCount', { have: bag.length, of: count })}</Text>
        {/* Beside Save, as on the new game sheet's foot: the glyph alone on a phone, labelled where there is room. */}
        {width < 440
          ? <IconButton icon="shuffle" label={t('setup.shuffleBag')} surface="paper" style={styles.step} disabled={empty} onPress={shuffle} />
          : <Button surface="paper" icon="shuffle" label={t('setup.shuffle')} accessibilityLabel={t('setup.shuffleBag')} disabled={empty} onPress={shuffle} />}
        <Button label={t('common.save')} onPress={() => onFill(bag)} variant="primary" surface="paper" disabled={bag.length === 0} style={styles.save} />
      </View>
    </View>}>
    {empty ? <Text style={[type.text.body, styles.empty, { color: palette.inkMuted }]}>{t('setup.manualEmptyBag')}</Text> : null}
    <TokenKeys groups={groups} chosen={bag} full={full}
      onPress={k => toggle(k.id as CharacterId)} onLongPress={k => addCopy(k.id as CharacterId)} />
  </Drawer>
})

// The character a Drunk or Lunatic in the bag shows its player. Clearing hands the
// choice back to the bag, so it is offered only once a character is chosen.
export const ShownPicker = memo(function ShownPicker({ name, choices, chosen, visible, onClose, onChoose }: {
  readonly name: string; readonly choices: readonly Listed[]; readonly chosen: CharacterId | undefined
  readonly visible: boolean; readonly onClose: () => void; readonly onChoose: (shown: CharacterId | undefined) => void
}) {
  const { t } = useStore()
  const [shownChoices, setShownChoices] = useState<readonly Listed[] | undefined>(() => (visible ? choices : undefined))
  if (visible && shownChoices !== choices) setShownChoices(choices)
  const groups = useMemo(() => (shownChoices ? keyGroups(shownChoices, t) : emptyGroups), [shownChoices, t])
  return <Drawer page visible={visible} title={t('setup.disguiseTitle', { name })} onClose={onClose} closeLabel={t('common.close')}
    // At the foot, apart from the cross, as a seat's Clear character is.
    {...(chosen ? { dock: <View style={styles.clear}><Button variant="text" surface="paper" label={t('setup.disguiseClear')} onPress={() => onChoose(undefined)} /></View> } : {})}>
    {choices.length === 0 ? <Text style={[type.text.body, styles.empty, { color: palette.inkMuted }]}>{t('board.nothingMatches')}</Text> : null}
    <TokenKeys groups={groups} chosen={chosen ? [chosen] : []} onPress={k => onChoose(k.id as CharacterId)} />
  </Drawer>
})

const styles = StyleSheet.create({
  clear: { alignItems: 'flex-start' },
  // The count keeps its place and Save fills the rest of the row, as the bluffs drawer's buttons do.
  dock: { gap: space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  save: { flex: 1 },
  step: { borderWidth: 1, borderColor: palette.fieldEdge },
  empty: { paddingVertical: space.lg, textAlign: 'center' },
})
