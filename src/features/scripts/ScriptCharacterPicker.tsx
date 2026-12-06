// The character catalogue for the composer: beside the draft when both fit, and on a phone a
// drawer at the foot of the draft (CatalogueDrawer) whose bar opens it and says what the script
// still lacks. Homebrew characters sit among the official ones and have their own edition filter.
// The team filter is a row of chips that carry each team's count, so what the script still lacks
// shows while choosing, when the drawer at full height covers the sheet that says it. Writing a
// new character waits at the end of the list and where a search found nothing, the moment it is
// wanted.
import { memo, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import type { ScrollViewInstance, TextInputInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { CharacterId, Team } from '../../content'
import { characters, editions, gameText } from '../../content'
import { useStore } from '../../store'
import type { Listed } from '../../store/scriptSheet'
import { sheetTeams } from '../../store/scriptSheet'
import { AbilityText } from '../../ui/AbilityText'
import { Button, IconButton, focusStyle, isFocused } from '../../ui/Button'
import { CharacterIcon } from '../../ui/CharacterIcon'
import { layerAbove, useFocusVisible } from '../../ui/focus'
import { hover } from '../../ui/hover'
import { Icon } from '../../ui/icons'
import { durationFor, useReducedMotion } from '../../ui/motion'
import { PaperTexture } from '../../ui/PaperTexture'
import { border, focusRing, motion, palette, radius, space, touch, type } from '../../ui/theme'
import { useViewport } from '../../ui/Viewport'
import { CatalogueDrawer } from './CatalogueDrawer'
import { searchCharacters, searchPick, shortfall } from './compose'
import type { Stop, StopHeights } from './drawerStops'
import { tapStop } from './drawerStops'
import { useSheetWords } from './useScripts'

interface Props {
  readonly stop: Stop // beside the sheet, any open stop shows the panel
  readonly onStop: (stop: Stop) => void
  readonly wide: boolean
  readonly heights: StopHeights // the phone drawer's stops
  readonly onBarHeight: (height: number) => void
  readonly roster: readonly Listed[]
  readonly selected: readonly CharacterId[]
  readonly counts: Readonly<Partial<Record<Team, number>>> // on the script, by team
  readonly target: Readonly<Record<Team, number>> // the usual count, zero for a team that has none
  readonly team: Team | 'all'
  readonly onTeamChange: (team: Team | 'all') => void
  readonly onToggle: (id: string) => void
  readonly onCreate: (name?: string) => void // write a new homebrew character, named as the search that found nothing
}

export const ScriptCharacterPicker = ({ stop, onStop, wide, heights, onBarHeight, roster, selected, counts, target, team, onTeamChange, onToggle, onCreate }: Props) => {
  const { t, settings } = useStore()
  const { teams } = useSheetWords()
  const p = palette
  const insets = useSafeAreaInsets()
  const viewport = useViewport()
  const reduced = useReducedMotion()
  const visible = stop !== 'closed'
  const onClose = () => onStop('closed')
  // The drawer's list is built on its first opening, not with the composer, and kept after.
  const [mounted, setMounted] = useState(visible)
  if (visible && !mounted) setMounted(true)
  const [entry] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (!visible || !wide) return
    entry.setValue(0)
    const run = Animated.timing(entry, { toValue: 1, duration: durationFor(motion.duration.sheetIn, reduced, true), easing: motion.ease, useNativeDriver: false })
    run.start()
    return () => run.stop()
  }, [visible, wide, reduced, entry])
  // Keep the edition choice when the picker closes or changes size.
  const [edition, setEdition] = useState('all')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [searchFocused, setSearchFocused] = useState(false)
  const focusVisible = useFocusVisible()
  const searchRef = useRef<TextInputInstance>(null)
  const teamGroup = useId()
  const lackId = useId()
  // A tick can wrap or unwrap the bar's line, which grows or shrinks the bar inside an open drawer
  // of fixed height; the list scrolls by the same amount, so the row under the finger stays put.
  const listRef = useRef<ScrollViewInstance>(null)
  const lastBar = useRef<number | undefined>(undefined)
  const barHeight = (height: number) => {
    if (lastBar.current === height) return
    const node = listRef.current?.getScrollableNode() as HTMLElement | undefined
    if (lastBar.current !== undefined && node) node.scrollTop += height - lastBar.current
    lastBar.current = height
    onBarHeight(height)
  }
  const [doneWidth, setDoneWidth] = useState(0)
  const chips = useRef<HTMLDivElement>(null)
  // The list opens at its top, and a band's add control opens it on its team's top. That team's
  // chip may lie past the edge of its row, so the row scrolls sideways to it, and only the row:
  // scrollIntoView would also scroll the list, which on a phone opens while the drawer is still a
  // bar's height, so the chip lies below it and the first characters would go under the filters.
  useEffect(() => {
    if (!visible) return
    const node = listRef.current?.getScrollableNode() as HTMLElement | undefined
    if (node) node.scrollTop = 0
    const row = chips.current
    const chip = row?.querySelector('input:checked')?.parentElement
    if (!row || !chip) return
    const edge = row.getBoundingClientRect()
    const box = chip.getBoundingClientRect()
    const bleed = space.sm + space.xs
    if (box.left < edge.left + bleed) row.scrollLeft -= edge.left + bleed - box.left
    else if (box.right > edge.right - bleed) row.scrollLeft += box.right - (edge.right - bleed)
  }, [visible, team])
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  const drawer = useRef<HTMLDivElement>(null)
  // Opening and closing are read from `visible` alone: crossing the width where the catalogue
  // moves beside the sheet is neither, and must not hand focus back as a close would.
  const isWide = useRef(wide)
  useEffect(() => { isWide.current = wide })
  // What opens the catalogue in the layout of the moment: the drawer's bar, or beside the sheet the
  // composer's control at its foot, for focus whose control left with a layout.
  const focusOpener = () => (isWide.current
    ? document.querySelector<HTMLElement>('#script-sheet-footer [role="button"]')
    : drawer.current?.querySelector<HTMLElement>('[aria-expanded]'))?.focus()
  useEffect(() => {
    if (!visible) return
    // Beside the sheet the search takes focus, the panel being where the keys go next. The
    // drawer leaves focus on what opened it, since focusing the search would go to full height.
    const opener = document.activeElement
    const frame = drawer.current
    if (isWide.current) searchRef.current?.focus()
    // Escape closes the catalogue, and not the character editor's window over it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !layerAbove()) { event.preventDefault(); close.current() }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      // Closing a drawer that held focus gives it back to its opener, or to what opens the
      // catalogue now when the opener was the bar itself or has gone with a change of layout.
      // Done has left the page by now, so focus that fell to the body was the drawer's too.
      const active = document.activeElement
      const held = active === null || active === document.body || frame?.contains(active) === true
      if (!isWide.current && !held) return
      const inside = opener instanceof Node && frame?.contains(opener) === true
      if (opener instanceof HTMLElement && opener.isConnected && !inside) opener.focus()
      else focusOpener()
    }
  }, [visible])
  // The catalogue is drawn anew in the other layout. A search that had focus takes it back; focus
  // on a row, which fell to the body, goes to the search beside the sheet or to the drawer's bar,
  // since the search would take the drawer to full height.
  const searching = useRef(false)
  useEffect(() => { searching.current = searchFocused })
  const layout = useRef(wide)
  useEffect(() => {
    if (layout.current === wide) return
    layout.current = wide
    const lost = document.activeElement === null || document.activeElement === document.body
    if (searching.current || (visible && lost && wide)) searchRef.current?.focus()
    else if (visible && lost) focusOpener()
  }, [wide, visible])
  const filteredRoster = useMemo(() => roster.filter(c =>
    (team === 'all' || c.team === team) &&
    (edition === 'all' || (c.homebrew ? 'homebrew' : characters.get(c.id)?.edition) === edition),
  ), [roster, team, edition])
  const search = useMemo(() => searchCharacters(filteredRoster, deferredQuery), [filteredRoster, deferredQuery])
  const { shown } = search
  const anyHomebrew = useMemo(() => roster.some(c => c.homebrew), [roster])
  const selectedIds = useMemo(() => new Set(selected), [selected])
  const text = useMemo(() => gameText(settings.locale), [settings.locale])
  const unitList = useMemo(() => new Intl.ListFormat(settings.locale, { style: 'short', type: 'unit' }), [settings.locale])
  const pinned = !viewport.height || viewport.height >= pinFrom
  const selectStyle = {
    backgroundColor: 'transparent', color: p.ink, border: `1px solid ${p.parchmentShade}`,
    borderRadius: radius.control, fontFamily: type.text.body.fontFamily, fontSize: type.text.body.fontSize, minHeight: touch, padding: space.sm,
    flex: 'none', maxWidth: '45%', minWidth: 0,
  }
  // A team's count against its usual number, or alone for a team that has none.
  const countOf = (value: Team) => {
    const have = counts[value] ?? 0
    return target[value] > 0 ? { short: `${have}/${target[value]}`, said: t('scripts.ofTarget', { have, of: target[value] }) } : have > 0 ? { short: String(have), said: String(have) } : undefined
  }
  const create = <Button label={t('scripts.createCharacter')} icon="add" onPress={() => onCreate(query.trim() || undefined)} surface="paper" />

  if (wide && !visible) return null

  const list = (
      <ScrollView ref={listRef} style={styles.grow} contentContainerStyle={styles.roster} keyboardShouldPersistTaps="handled">
        {/* Search and the filters stick under the header so they stay in reach down the list. In a
            window too short for them and two rows, they scroll away with the rest instead. */}
        <View style={[styles.filters, pinned ? [styles.pinned, { backgroundColor: p.parchment }] : null]}>
          {pinned ? <PaperTexture /> : null}
          <View style={styles.filterRow}>
            <View style={[styles.search, focusStyle(p, searchFocused && focusVisible, 'paper')]}>
              <Icon name="search" size={20} color={p.inkMuted} />
              <TextInput ref={searchRef} value={query} onChangeText={setQuery} accessibilityLabel={t('scripts.searchCharacters')}
                placeholder={t('scripts.searchCharacters')} placeholderTextColor={p.inkMuted} returnKeyType="search"
                // Enter on a single match adds it, so typing a name and Enter builds a script quickly.
                onSubmitEditing={() => { const pick = searchPick(query === deferredQuery ? search : searchCharacters(filteredRoster, query)); if (pick) { onToggle(pick.id); setQuery('') } }} blurOnSubmit={false}
                // The keyboard would cover a half-height drawer, so a search takes the full one.
                onFocus={() => { setSearchFocused(true); if (!wide && stop !== 'full') onStop('full') }} onBlur={() => setSearchFocused(false)}
                style={[type.text.body, styles.searchInput, { color: p.ink }]} />
              {query !== '' ? <IconButton icon="close" label={t('scripts.clearSearch')} onPress={() => { setQuery(''); searchRef.current?.focus() }} surface="paper" /> : null}
            </View>
            <select aria-label={t('scripts.filterEdition')} value={edition} onChange={event => setEdition(event.target.value)} style={selectStyle}>
              <option value="all">{t('scripts.allEditions')}</option>
              {editions.map(value => <option key={value.id} value={value.id}>{text.edition(value.id).name}</option>)}
              <option value="carousel">{t('scripts.experimental')}</option>
              {anyHomebrew || edition === 'homebrew' ? <option value="homebrew">{t('scripts.homebrew')}</option> : null}
            </select>
          </View>
          <ChipStyles />
          <div ref={chips} role="radiogroup" aria-label={t('scripts.filterTeam')} className="picker-teams">
            <label className="picker-team" data-hover="paper">
              <input type="radio" name={teamGroup} checked={team === 'all'} aria-label={t('scripts.allTeams')} onChange={() => onTeamChange('all')} />
              <span className="picker-team-name" style={{ color: p.ink }}>{t('scripts.allTeams')}</span>
            </label>
            {sheetTeams.map(value => {
              const count = countOf(value)
              return (
                <label key={value} className="picker-team" data-hover="paper">
                  <input type="radio" name={teamGroup} checked={team === value} aria-label={count ? `${teams[value]}, ${count.said}` : teams[value]} onChange={() => onTeamChange(value)} />
                  <span className="picker-team-name" style={{ color: p.teamOnPaper[value] }}>{teams[value]}</span>
                  {count ? <span className="picker-team-count">{count.short}</span> : null}
                </label>
              )
            })}
          </div>
        </View>
        {shown.length === 0 ? (
          <View style={styles.empty}>
            <Text accessibilityLiveRegion="polite" style={[type.text.body, { color: p.inkMuted }]}>{t('scripts.nothingMatches')}</Text>
            {create}
            <Button label={t('scripts.clearFilters')} onPress={() => { setQuery(''); setEdition('all'); onTeamChange('all') }} surface="paper" variant="text" />
          </View>
        ) : <>
          {shown.map(c => (
            <PickerRow key={c.id} character={c} selected={selectedIds.has(c.id)} label={t(selectedIds.has(c.id) ? 'scripts.removeCharacter' : 'scripts.addCharacter', { name: c.name })} onToggle={onToggle} />
          ))}
          <View style={styles.last}>{create}</View>
        </>}
      </ScrollView>
  )

  if (wide) {
    const slide = entry.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : space.xl, 0] })
    return (
      <Animated.View style={[styles.grow, { opacity: entry, transform: [{ translateX: slide }] }]}>
        <View id="script-character-picker" style={[styles.panel, { backgroundColor: p.parchment, paddingBottom: insets.bottom }]}>
          <PaperTexture />
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[type.display.title, styles.grow, { color: p.ink }]}>{t('scripts.addCharacters')}</Text>
            <Button label={t('common.done')} onPress={onClose} surface="paper" variant="text" />
          </View>
          {list}
        </View>
      </Animated.View>
    )
  }

  // The bar says what the script still lacks, team word then number, so no language needs a
  // plural for it, joined the way the language joins a list.
  const short = shortfall(counts, target)
  const lacking = short.length === 0 ? t('scripts.allFull') : t('scripts.stillShort', {
    teams: unitList.format(short.map(({ team: value, missing }) => t('scripts.shortTeam', { team: teams[value], n: missing }))),
  })
  // The line is the bar's point, so it wraps rather than cut off, under the title and Done both:
  // a narrow phone in a long language needs the bar's whole width for it. The drawer measures the
  // bar, so the stops and the sheet's inset follow its height.
  const head = (
    <View style={styles.bar}>
      <Pressable {...hover('paper')} accessibilityRole="button" accessibilityLabel={t('scripts.addCharacters')} aria-expanded={visible} aria-describedby={lackId}
        onPress={() => onStop(tapStop(stop, heights))}
        style={state => [styles.open, focusStyle(p, isFocused(state) && focusVisible, 'paper'), { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
        <View style={[styles.titleRow, visible ? { paddingRight: doneWidth } : null]}>
          <View style={[styles.plus, { backgroundColor: p.ink }]}><Icon name="add" color={p.parchment} size={20} /></View>
          <Text style={[type.text.strong, styles.grow, { color: p.ink }]}>{t('scripts.addCharacters')}</Text>
        </View>
        <Text id={lackId} style={[type.text.small, styles.lack, { color: p.inkMuted }]}>{lacking}</Text>
      </Pressable>
      {visible ? (
        <View style={styles.done} onLayout={event => setDoneWidth(event.nativeEvent.layout.width)}>
          <Button label={t('common.done')} onPress={onClose} surface="paper" variant="text" />
        </View>
      ) : null}
    </View>
  )
  return (
    <div ref={drawer} id="script-character-picker" style={{ display: 'contents' }}>
      <CatalogueDrawer stop={stop} heights={heights} onStop={onStop} onHeadHeight={barHeight} bottomInset={insets.bottom} label={t('scripts.addCharacters')} head={head}>
        {mounted ? list : null}
      </CatalogueDrawer>
    </div>
  )
}

// The window height that fits the header and the pinned search and chips, about 170 points, with
// two rows of 74 to 92 below them. A phone on its side just fits; a keyboard over one does not.
const pinFrom = 340

// The team filter: native radios, one tab stop and arrow keys, each lying unseen over its chip.
// The row scrolls sideways under the thumb and bleeds to the panel's edges, so a chip cut by
// the edge says there are more. Every element is positioned like the views around it, or the
// paper texture paints over it.
const ChipStyles = () => <style href="grimoire-picker-teams" precedence="default">{`
  .picker-teams {
    position: relative; display: flex; gap: ${space.xs}px; overflow-x: auto; scrollbar-width: none;
    margin: 0 -${space.sm + space.xs}px; padding: ${focusRing.width + focusRing.offset}px ${space.sm + space.xs}px;
  }
  .picker-teams::-webkit-scrollbar { display: none; }
  .picker-team {
    position: relative; flex: none; display: flex; align-items: center; gap: ${space.xs}px; min-height: ${touch}px; box-sizing: border-box;
    padding: 0 ${space.md}px; cursor: pointer; border: ${border}px solid ${palette.parchmentShade}; border-radius: ${radius.control}px;
    -webkit-tap-highlight-color: transparent;
    transition: border-color ${motion.duration.mark}ms ${motion.css.ease}, background-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .picker-team input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; opacity: 0; margin: 0; cursor: pointer; }
  .picker-team:active { opacity: ${motion.pressedOpacity}; }
  .picker-team:has(input:focus-visible) { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  .picker-team:has(input:checked) { border-color: ${palette.accent}; background-color: ${palette.paperPressed}; }
  .picker-team-name { font: ${type.text.small.fontSize}px/${type.text.small.lineHeight}px ${type.text.strong.fontFamily}; white-space: nowrap; }
  .picker-team-count {
    font: ${type.text.small.fontSize}px/${type.text.small.lineHeight}px ${type.text.small.fontFamily}; font-variant-numeric: tabular-nums;
    color: ${palette.inkMuted}; white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) { .picker-team { transition: none; } }
`}</style>

const PickerRow = memo(function PickerRow({ character, selected, label, onToggle }: {
  readonly character: Listed
  readonly selected: boolean
  readonly label: string
  readonly onToggle: (id: string) => void
}) {
  const p = palette
  const focusVisible = useFocusVisible()
  return (
    <Pressable {...hover('paper')} accessibilityRole="checkbox" accessibilityLabel={label} aria-checked={selected} onPress={() => onToggle(character.id)} style={state => [styles.row, focusStyle(p, isFocused(state) && focusVisible, 'paper'), { backgroundColor: selected ? p.paperPressed : 'transparent', opacity: state.pressed ? 0.7 : 1 }]}>
      <CharacterIcon id={character.id} team={character.team} size={56} lazy />
      <View style={styles.grow}>
        <Text style={[type.text.strong, { color: p.teamOnPaper[character.team] }]}>{character.name}</Text>
        <Text style={[type.text.small, { color: p.ink }]}><AbilityText text={character.ability} /></Text>
      </View>
      <Icon name={selected ? 'check' : 'add'} size={20} color={p.inkMuted} />
    </Pressable>
  )
})

// The bar's plus disc, which the title's first line centres on.
const barDisc = 32

const styles = StyleSheet.create({
  panel: { flex: 1, minHeight: 0, minWidth: 0 },
  grow: { flex: 1, minWidth: 0, minHeight: 0 },
  bar: { paddingHorizontal: space.sm, paddingBottom: space.xs },
  open: { flex: 1, minWidth: 0, minHeight: touch, paddingHorizontal: space.xs, paddingVertical: space.xs, borderRadius: radius.control },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: barDisc },
  plus: { width: barDisc, height: barDisc, borderRadius: barDisc / 2, alignItems: 'center', justifyContent: 'center' },
  // Under the title, past the plus, across the full width under Done.
  lack: { paddingLeft: barDisc + space.md },
  // Done's touch target ends with the title row, reaching up into the grabber's margin instead, so
  // a tap on the line under it never closes the drawer.
  done: { position: 'absolute', top: space.xs + barDisc - touch, right: space.sm },
  header: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  // The top padding keeps the search's focus ring inside the scroll area.
  filters: { paddingHorizontal: space.xs, paddingTop: space.sm, gap: space.xs },
  // It spans the list's side padding too, so no row shows beside it. React Native's types lack
  // sticky, which only the web draws.
  pinned: { position: 'sticky', top: 0, zIndex: 1, paddingBottom: space.xs, marginHorizontal: -space.sm, paddingHorizontal: space.sm + space.xs } as object,
  filterRow: { flexDirection: 'row', gap: space.sm },
  search: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch, paddingLeft: space.md, borderRadius: radius.control, backgroundColor: palette.paperInset, borderWidth: 1, borderColor: palette.parchmentShade },
  // The browser's own ring on a focused input has style auto, which ignores a zero width, so the
  // style is set too and only the pill's ring shows.
  searchInput: { flex: 1, minWidth: 0, minHeight: touch, paddingVertical: 0, outlineStyle: 'solid', outlineWidth: 0 },
  roster: { paddingHorizontal: space.sm, paddingBottom: space.lg, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.control },
  empty: { alignItems: 'center', padding: space.lg, gap: space.sm },
  last: { paddingTop: space.md, paddingHorizontal: space.xs },
})
