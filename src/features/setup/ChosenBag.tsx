// The bag being filled on the new game sheet, drawn as its tokens in the sheet's own order: beside
// the sheet where the window has room for both, and in a last look before the grimoire opens
// where it has not. The usual counts beside the teams are only what the bag aims for.
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'

import type { CharacterId, Team, Translate } from '../../content'
import type { ButtonProps } from '../../ui/Button'
import { Button } from '../../ui/Button'
import { Drawer } from '../../ui/Drawer'
import { Token } from '../../ui/Token'
import { PageVelvet } from '../../ui/Velvet'
import { border, drawer, hairline, palette, space, tabular, type } from '../../ui/theme'

export interface BagTeam {
  readonly team: Team
  readonly label: string
  readonly have: number // the seats its tokens take
  readonly of: number | undefined // the usual count, for a team that has one
  readonly tokens: readonly { readonly id: CharacterId; readonly name: string }[] // one per copy
}

export const bagPaneWidth = 380
const paneToken = 76
const across = 5
const gap = 6

const inBag = (team: BagTeam) => team.tokens.length > 0 || !!team.of
const countOf = ({ have, of }: BagTeam, t: Translate) => of !== undefined && of !== have ? t('scripts.ofTarget', { have, of }) : String(have)

// Good, evil, then what stands outside the two, each side starting a line of its own.
const sides: readonly (readonly Team[])[] = [['townsfolk', 'outsider'], ['minion', 'demon'], ['traveller', 'fabled', 'loric']]

export const BagCheck = ({ teams, visible, busy, notice, t, onClose, onOpen }: {
  readonly teams: readonly BagTeam[]
  readonly visible: boolean
  readonly busy: boolean
  readonly notice: string | undefined
  readonly t: Translate
  readonly onClose: () => void
  readonly onOpen: () => void
}) => {
  const { width } = useWindowDimensions()
  // Five stand across the narrowest phone, so fifteen players fit without scrolling.
  const size = Math.min(paneToken, Math.floor((Math.min(width, drawer.maximum) - 2 * space.lg - (across - 1) * gap) / across))
  return <Drawer page visible={visible} title={t('setup.checkBag')} onClose={onClose} closeLabel={t('common.close')}
    dock={<View style={styles.dock}>
      {notice ? <Text accessibilityRole="alert" style={[type.text.small, { color: palette.danger }]}>{notice}</Text> : null}
      <View style={styles.actions}>
        <Button surface="paper" label={t('scripts.edit')} disabled={busy} onPress={onClose} />
        <Button surface="paper" variant="primary" icon="play" style={styles.open} label={t('setup.manualOpen')} disabled={busy} onPress={onOpen} />
      </View>
    </View>}>
    <View style={styles.check}>
      {sides.map((side, i) => {
        const shown = teams.filter(team => side.includes(team.team) && team.tokens.length > 0)
        return shown.length ? <View key={i} style={styles.side}>
          {shown.flatMap(team => team.tokens.map((token, copy) =>
            <Token key={`${token.id}/${copy}`} size={size} character={token.id} name={token.name} printName markers={false} />))}
        </View> : null
      })}
      <View style={styles.counts}>
        {teams.filter(team => inBag(team) && (team.have > 0 || team.of)).map(team =>
          <Text key={team.team} style={[type.text.strong, tabular, { color: palette.teamOnPaper[team.team] }]}>{`${team.label} ${countOf(team, t)}`}</Text>)}
      </View>
    </View>
  </Drawer>
}

export const BagPane = ({ title, teams, have, count, busy, notice, stepper, done, t, onTakeOut, onShuffle }: {
  readonly title: string
  readonly teams: readonly BagTeam[]
  readonly have: number
  readonly count: number
  readonly busy: boolean
  readonly notice: string | undefined
  readonly stepper: ReactNode
  readonly done: Pick<ButtonProps, 'label' | 'icon' | 'disabled' | 'onPress'>
  readonly t: Translate
  readonly onTakeOut: (id: CharacterId) => void
  readonly onShuffle: () => void
}) => <View style={styles.pane}>
  <PageVelvet />
  <View style={styles.head}>
    <View style={styles.titleRow}>
      <Text accessibilityRole="header" style={[type.display.page, { color: palette.text }]}>{title}</Text>
      <Text accessibilityLiveRegion="polite" style={[type.display.title, tabular, { color: palette.accent }]}>{t('setup.ofCount', { have, of: count })}</Text>
    </View>
    {stepper}
  </View>
  <ScrollView style={styles.scroll} contentContainerStyle={styles.teams}>
    {teams.filter(inBag).map(team => <View key={team.team} style={styles.team}>
      <View style={styles.titleRow}>
        <Text style={[type.display.title, { color: palette.text }]}>{team.label}</Text>
        {team.have > 0 || team.of ? <Text style={[type.text.strong, tabular, { color: palette.muted }]}>{countOf(team, t)}</Text> : null}
      </View>
      <View style={styles.tokens}>
        {team.tokens.map((token, copy) => <Token key={`${token.id}/${copy}`} size={paneToken} character={token.id} name={token.name} printName markers={false}
          disabled={busy} accessibilityLabel={t('setup.removeCopy', { name: token.name })} onPress={() => onTakeOut(token.id)} />)}
        {/* An empty circle for each token the team still lacks, while the bag has room for one. */}
        {Array.from({ length: Math.min(count - have, Math.max(0, (team.of ?? 0) - team.have)) }, (_, i) =>
          <View key={i} aria-hidden style={styles.missing} />)}
      </View>
    </View>)}
  </ScrollView>
  <View style={styles.foot}>
    {notice ? <Text accessibilityRole="alert" style={[type.text.small, { color: palette.text }]}>{notice}</Text> : null}
    <View style={styles.actions}>
      <Button icon="shuffle" label={t('setup.shuffle')} accessibilityLabel={t('setup.shuffleBag')} disabled={busy} onPress={onShuffle} />
      <Button variant="primary" style={styles.open} {...done} />
    </View>
  </View>
</View>

const styles = StyleSheet.create({
  dock: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  open: { flex: 1 },
  check: { gap: space.md },
  side: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap },
  counts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.lg, rowGap: space.xxs },
  pane: { width: bagPaneWidth, flexShrink: 0, borderLeftWidth: hairline, borderLeftColor: palette.masthead },
  head: { padding: space.xl, paddingBottom: space.md, gap: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  scroll: { flex: 1, minHeight: 0 },
  teams: { paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.lg },
  team: { gap: space.sm },
  tokens: { flexDirection: 'row', flexWrap: 'wrap', gap },
  missing: { width: paneToken, height: paneToken, borderRadius: paneToken / 2, borderWidth: border, borderStyle: 'dashed', borderColor: palette.muted, opacity: 0.6 },
  foot: { padding: space.lg, gap: space.sm, borderTopWidth: hairline, borderTopColor: palette.muted },
})
