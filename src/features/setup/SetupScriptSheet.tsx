import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native'

import type { CharacterId, Script } from '../../content'
import { editionAuthor, isLoose, scriptAuthor, scriptName, scriptRules } from '../../content'
import { useStore } from '../../store'
import { djinnText, jinxesAmong, listed, sheetGroups, sheetLabels, teamLabels, unknownNotice } from '../../store/scriptSheet'
import { Button, IconButton } from '../../ui/Button'
import { listedLogo } from '../../ui/ScriptListRow'
import { ScriptSheet } from '../../ui/ScriptSheet'
import { Token } from '../../ui/Token'
import { Tour } from '../../ui/Tour'
import { bagTour } from '../../ui/tourSteps'
import { useTour } from '../../ui/useTour'
import { palette, radius, shadows, space, tabular, touch, type } from '../../ui/theme'
import { ShownPicker } from './BagPicker'
import { bagDisguises } from './draw'
import { randomBag } from './randomBag'
import { dealTarget, scriptLoose, seatedCharacters, showsCopies } from './setup'

const setupNotes: Readonly<Record<string, string>> = {
  drunk: 'setup.prepareDrunk',
  lunatic: 'setup.prepareLunatic',
  marionette: 'setup.prepareMarionette',
  bountyhunter: 'setup.prepareBountyHunter',
  alchemist: 'setup.prepareAbilities',
  boffin: 'setup.prepareAbilities',
  hermit: 'setup.prepareHermit',
  kazali: 'setup.prepareKazali',
  lordoftyphon: 'setup.prepareTyphon',
  lilmonsta: 'setup.prepareLilMonsta',
}

export const SetupScriptSheet = ({ script, count, bag, shows, busy, error, onCount, onBag, onShow, onCreate }: {
  readonly script: Script
  readonly count: number
  readonly bag: readonly CharacterId[]
  readonly shows: ReadonlyMap<CharacterId, CharacterId> // what the Storyteller chose a disguise shows its player
  readonly busy: boolean
  readonly error: boolean
  readonly onCount: (count: number) => void
  readonly onBag: (bag: readonly CharacterId[]) => void
  readonly onShow: (character: CharacterId, shown: CharacterId | undefined) => void
  readonly onCreate: () => void
}) => {
  const store = useStore()
  const { t, settings } = store
  // The sheet's one hidden gesture, the long press that adds a copy, is shown once on a device.
  const tour = useTour({ store, quiet: !busy, tour: bagTour })
  const locale = settings.locale
  const [shuffleError, setShuffleError] = useState(false)
  const [footerHeight, setFooterHeight] = useState(touch)
  // The disguise whose shown character is being chosen, kept while its picker closes.
  const [choosing, setChoosing] = useState<{ readonly character: CharacterId; readonly open: boolean }>()
  const { width } = useWindowDimensions()
  const compact = width < 640
  const { roles, roleById } = useMemo(() => {
    const map = new Map(listed(script, locale).map(role => [role.id, role]))
    return { roles: [...map.values()], roleById: map }
  }, [script, locale])
  const nameOf = (id: CharacterId) => roleById.get(id)?.name ?? id
  const seated = useMemo(() => seatedCharacters(bag), [bag])
  const bagCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const id of bag) map.set(id, (map.get(id) ?? 0) + 1)
    return map
  }, [bag])
  const target = useMemo(() => dealTarget(count, bag), [count, bag])
  // A disguise left alone shows what its setup note says; the Storyteller may pick instead.
  const disguises = useMemo(() => bagDisguises(bag, roles, shows).filter(open => open.choices.length > 0), [bag, roles, shows])
  const editing = disguises.find(open => open.character === choosing?.character)
  const closeChoice = useCallback(() => setChoosing(current => current && { ...current, open: false }), [])
  const baseGroups = useMemo(() => sheetGroups(roles, teamLabels(t)), [roles, t])
  const jinxes = useMemo(() => jinxesAmong(roles, locale), [roles, locale])
  const djinn = useMemo(() => djinnText(locale), [locale])
  const labels = useMemo(() => sheetLabels(t), [t])
  const rules = useMemo(() => scriptRules(script), [script])
  const unknown = useMemo(() => unknownNotice(script, t), [script, t])

  // Ref-stable callbacks keep memoized ScriptSheet rows from re-rendering when another role is tapped.
  const latest = useRef({ busy, bag, seatedLength: seated.length, count, onBag })
  useLayoutEffect(() => { latest.current = { busy, bag, seatedLength: seated.length, count, onBag } })
  const toggle = useCallback((id: string) => {
    const { busy: isBusy, bag: current, seatedLength, count: seats, onBag: setBag } = latest.current
    if (isBusy) return
    setShuffleError(false)
    const role = id as CharacterId
    if (current.includes(role)) setBag(current.filter(selected => selected !== role))
    else if (isLoose(role) || seatedLength < seats) setBag([...current, role])
  }, [])
  const addCopy = useCallback((id: string) => {
    const { busy: isBusy, bag: current, seatedLength, count: seats, onBag: setBag } = latest.current
    if (isBusy || seatedLength >= seats) return
    setShuffleError(false)
    setBag([...current, id as CharacterId])
  }, [])
  // A character that takes no seat has no second token, so a slow tap on it still selects it.
  const longPress = useCallback((id: string) => (isLoose(id as CharacterId) ? toggle(id) : addCopy(id)), [toggle, addCopy])
  const removeCopy = useCallback((id: string) => {
    const { busy: isBusy, bag: current, onBag: setBag } = latest.current
    if (isBusy) return
    setShuffleError(false)
    const at = current.lastIndexOf(id as CharacterId)
    setBag([...current.slice(0, at), ...current.slice(at + 1)])
  }, [])

  const teams = baseGroups.map(group => {
    // The script's Fabled and Loric take no seat, so their bands count nothing.
    const loose = group.team === 'fabled' || group.team === 'loric'
    let have = 0
    if (!loose) {
      for (const row of group.rows) {
        if (!isLoose(row.id as CharacterId)) have += bagCounts.get(row.id) ?? 0
      }
    }
    const of = target[group.team]
    return {
      ...group,
      ...(loose ? {} : { count: of !== undefined ? { have, of, label: t('scripts.ofTarget', { have, of }) } : { have, of: 0, label: String(have) } }),
      rows: group.rows.map(row => {
        const inBag = bagCounts.get(row.id) ?? 0
        const note = loose ? 'setup.looseNote' : roleById.get(row.id as CharacterId)?.homebrew ? 'setup.prepareHomebrew'
          : row.id === 'villageidiot' && inBag > 1 ? 'setup.prepareVillageIdiot' : setupNotes[row.id]
        const copies = showsCopies(row.id as CharacterId, inBag)
        const disguise = inBag ? disguises.find(open => open.character === row.id) : undefined
        return { ...row, inBag, ...(copies || disguise || (inBag && note) ? {
          below: <>
            {inBag && note ? <Text style={[type.text.small, { color: palette.inkMuted }]}>{t(note)}</Text> : null}
            {/* Once picked, the token the player will draw stands for the choice, and a tap changes it. */}
            {disguise?.chosen ? <Token size={64} character={disguise.chosen} name={nameOf(disguise.chosen)} printName markers={false}
              accessibilityLabel={t('setup.disguise', { name: row.name, shown: nameOf(disguise.chosen) })} disabled={busy} style={styles.choice}
              onPress={() => setChoosing({ character: disguise.character, open: true })} />
              : disguise ? <Button surface="paper" style={styles.choice} disabled={busy} label={t('setup.disguiseChoose', { name: row.name })}
                onPress={() => setChoosing({ character: disguise.character, open: true })} /> : null}
            {copies ? <View style={styles.copies}>
              <IconButton icon="minus" label={t('setup.removeCopy', { name: row.name })} surface="paper" style={styles.step}
                disabled={busy} onPress={() => removeCopy(row.id)} />
              <IconButton icon="add" label={t('setup.addCopy', { name: row.name })} surface="paper" style={styles.step}
                disabled={busy || seated.length >= count} onPress={() => addCopy(row.id)} />
            </View> : null}
          </>,
        } : {}) }
      }),
    }
  })
  const author = typeof script === 'string' ? editionAuthor : scriptAuthor(script)
  const shuffle = () => {
    const next = randomBag(roles, count)
    setShuffleError(next === undefined)
    // Shuffle draws the seats; the Fabled and Loric chosen for the board stay as they were.
    if (next) onBag([...next, ...scriptLoose(roles).filter(id => bag.includes(id))])
  }
  const changeCount = (next: number) => {
    setShuffleError(false)
    onCount(next)
  }
  // Both notices sit with the buttons that caused them, which may be far below the header.
  const notice = error ? t('setup.createError') : shuffleError ? t('setup.shuffleUnavailable') : undefined
  return <View style={styles.root}>
    <ScriptSheet mode="deal" teams={teams} jinxes={jinxes} djinn={djinn} selected={bag}
    {...(unknown ? { notice: unknown } : {})}
    rules={rules}
    bottomInset={footerHeight + space.md + space.lg}
    onTapCharacter={toggle} onLongPressCharacter={longPress}
    labels={labels}
    scrollHeader={<View style={[styles.heading, compact && styles.stacked]}>
      <View style={[styles.identity, compact && styles.stackedIdentity]}>
        <Image source={listedLogo(script)} style={styles.logo} resizeMode="contain" />
        <View style={styles.identityText}>
          <Text style={[type.text.strong, { color: palette.ink }]}>{scriptName(script, locale)}</Text>
          {author ? <Text style={[type.text.small, { color: palette.inkMuted }]}>{t('scripts.byAuthor', { author })}</Text> : null}
        </View>
      </View>
      <View style={[styles.stepper, compact && styles.centered]}>
        <IconButton icon="minus" label={t('setup.fewerPlayers')} surface="paper" style={styles.step}
          disabled={busy || count <= 1} onPress={() => changeCount(count - 1)} />
        <Text accessibilityLiveRegion="polite" style={[type.text.strong, tabular, styles.count, { color: palette.ink }]}>{t('setup.playersCount', { count })}</Text>
        <IconButton icon="add" label={t('setup.morePlayers')} surface="paper" style={styles.step}
          disabled={busy || count >= 20} onPress={() => changeCount(count + 1)} />
      </View>
    </View>} />
    <View pointerEvents="box-none" style={styles.footer} onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}>
      {notice ? <Text accessibilityRole="alert" style={[type.text.small, styles.notice, { color: palette.danger }]}>{notice}</Text> : null}
      <View pointerEvents="box-none" style={styles.actions}>
        {/* A phone has room for one labelled button; the shuffle glyph is familiar enough alone. */}
        {width < 440
          ? <IconButton surface="paper" icon="shuffle" label={t('setup.shuffleBag')} style={[styles.floating, styles.step]}
            disabled={busy || roles.length === 0} onPress={shuffle} />
          : <Button surface="paper" icon="shuffle" label={t('setup.shuffle')} accessibilityLabel={t('setup.shuffleBag')}
            style={styles.floating} disabled={busy || roles.length === 0} onPress={shuffle} />}
        <Button surface="paper" variant="primary" icon="play" label={t('setup.manualOpen')} disabled={busy} onPress={onCreate} />
      </View>
    </View>
    <ShownPicker visible={!!choosing?.open && !!editing} name={editing ? nameOf(editing.character) : ''}
      choices={editing ? editing.choices.flatMap(id => roleById.get(id) ?? []) : []} chosen={editing?.chosen}
      onClose={closeChoice} onChoose={shown => { if (editing) onShow(editing.character, shown); closeChoice() }} />
    <Tour steps={tour.steps} t={t} firstGameAt={tour.firstGameAt} onSeen={tour.onSeen} />
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  stackedIdentity: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' },
  logo: { width: 88, height: 56, flexShrink: 0 },
  identityText: { flex: 1, minWidth: 0, gap: space.xs },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 0 },
  copies: { flexDirection: 'row', gap: space.sm },
  choice: { alignSelf: 'flex-start', maxWidth: '100%', marginTop: space.xs },
  step: { borderColor: palette.parchmentShade },
  // Wide enough for "20 joueurs", so the buttons stay put while the number changes.
  count: { minWidth: 96, textAlign: 'center' },
  centered: { alignSelf: 'center' },
  footer: { position: 'absolute', left: space.sm, right: space.sm, bottom: space.md, gap: space.sm, alignItems: 'center' },
  notice: { maxWidth: 480, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.control,
    backgroundColor: palette.parchment, borderWidth: 1, borderColor: palette.parchmentShade, boxShadow: shadows.card },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.sm, maxWidth: '100%' },
  // A secondary button is see-through by design; floating over rows it needs the paper behind it.
  floating: { backgroundColor: palette.parchment, borderRadius: radius.control, boxShadow: shadows.card },
})
