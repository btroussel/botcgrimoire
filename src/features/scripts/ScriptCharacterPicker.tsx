// On a phone the catalogue shares a single row with its search. Type and edition are
// one tap away, leaving the rows visible with the keyboard up. Beside the script on a
// wide screen both menus stay open. The same filters and search survive a change of layout.
import { memo, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import type { ScrollViewInstance, TextInputInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { CharacterId, Team } from '../../content'
import { characters, editions, gameText } from '../../content'
import { useStore } from '../../store'
import type { Listed } from '../../store/scriptSheet'
import { sheetTeams } from '../../store/scriptSheet'
import { AbilityText } from '../../ui/AbilityText'
import { useBackCloses } from '../../ui/back'
import { Button, IconButton, focusRingProps, focusStyle, isHovered } from '../../ui/Button'
import { CharacterIcon } from '../../ui/CharacterIcon'
import { layerAbove, useFocusVisible } from '../../ui/focus'
import { Icon } from '../../ui/icons'
import { Enter } from '../../ui/Enter'
import { PaperTexture } from '../../ui/PaperTexture'
import { focusRing, hoverWash, motion, palette, radius, space, touch, type } from '../../ui/theme'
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

export const ScriptCharacterPicker = memo(function ScriptCharacterPicker({ stop, onStop, wide, heights, onBarHeight, roster, selected, counts, target, team, onTeamChange, onToggle, onCreate }: Props) {
  const { t, settings } = useStore()
  const { teams } = useSheetWords()
  const p = palette
  const insets = useSafeAreaInsets()
  const viewport = useViewport()
  const visible = stop !== 'closed'
  const onClose = () => onStop('closed')
  useBackCloses(visible)
  // The drawer's list is built on its first opening, not with the composer, and kept after.
  const [mounted, setMounted] = useState(visible)
  if (visible && !mounted) setMounted(true)
  // Keep the edition choice when the picker closes or changes size.
  const [edition, setEdition] = useState('all')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [searchFocused, setSearchFocused] = useState(false)
  const focusVisible = useFocusVisible()
  const searchRef = useRef<TextInputInstance>(null)
  const lackId = useId()
  const listRef = useRef<ScrollViewInstance>(null)
  const filterButton = useRef<HTMLButtonElement>(null)
  const [filters, setFilters] = useState(false)
  if (filters && (!visible || wide)) setFilters(false)
  const finishFilter = () => {
    if (!filters) return
    setFilters(false)
    filterButton.current?.focus()
  }
  // The list opens at its top. Changing any filter starts with the first match.
  useEffect(() => {
    if (!visible) return
    const node = listRef.current?.getScrollableNode() as HTMLElement | undefined
    if (node) node.scrollTop = 0
  }, [visible, team, edition, deferredQuery, filters])
  const escape = useRef(onClose)
  useEffect(() => { escape.current = filters ? finishFilter : onClose })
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
  const wasClosed = useRef(false)
  useEffect(() => {
    if (!visible) { wasClosed.current = true; return }
    // Only opening the side panel takes focus. Arriving on a blank script must leave its name
    // in reach, without raising a keyboard or taking a phone drawer to full height.
    // A name field can still have focus when the keyboard goes away and half fits again. It did
    // not open the drawer, so Done must never send focus back to it and raise the keyboard.
    const opener = document.activeElement?.closest<HTMLElement>('[role="button"]')
    const frame = drawer.current
    if (isWide.current && wasClosed.current) searchRef.current?.focus()
    // Escape closes the catalogue, and not the character editor's window over it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || layerAbove()) return
      event.preventDefault()
      escape.current()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      // Closing a drawer that held focus gives it back to its opener, or to what opens the
      // catalogue now when the opener was the bar itself or has gone with a change of layout.
      // Done has left the page by now, so focus that fell to the body was the drawer's too.
      const active = document.activeElement
      const held = active === null || active === document.body || frame?.contains(active) === true
      if (!held) return
      if (opener?.isConnected && !frame?.contains(opener)) opener.focus()
      else focusOpener()
    }
  }, [visible])
  // The catalogue is drawn anew in the other layout. A search that had focus takes it back; focus
  // on a row, which fell to the body, goes to the search beside the sheet or to the drawer's bar.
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
  const pinned = wide && (!viewport.height || viewport.height >= pinFrom)
  // A team's count against its usual number, or alone for a team that has none.
  const countOf = (value: Team) => {
    const have = counts[value] ?? 0
    return target[value] > 0 ? { short: `${have}/${target[value]}`, said: t('scripts.ofTarget', { have, of: target[value] }) } : have > 0 ? { short: String(have), said: String(have) } : undefined
  }
  const teamCount = team === 'all' ? undefined : countOf(team)
  const editionName = edition === 'all' ? t('scripts.allEditions')
    : edition === 'carousel' ? t('scripts.experimental')
    : edition === 'homebrew' ? t('scripts.homebrew')
    : text.edition(edition).name
  const create = <Button label={t('scripts.createCharacter')} icon="add" onPress={() => onCreate(shown.length === 0 ? query.trim() || undefined : undefined)} surface="paper" />

  if (wide && !visible) return null

  const activeFilters = [
    ...(team === 'all' ? [] : [teamCount ? `${teams[team]} ${teamCount.short}` : teams[team]]),
    ...(edition === 'all' ? [] : [editionName]),
  ]
  const active = activeFilters.join(' · ')
  // The empty field has room for both choices, one per line. A query takes that space back.
  const showChoices = !wide && active !== '' && !searchFocused && !query
  const field = (
    <View style={[styles.search, focusStyle(p, searchFocused && focusVisible, 'paper')]}>
      <Icon name="search" size={20} color={p.inkMuted} />
      <TextInput ref={searchRef} value={query} onChangeText={setQuery} accessibilityLabel={t('scripts.searchCharacters')}
        placeholder={showChoices ? '' : t(wide ? 'scripts.searchCharacters' : 'scripts.search')} placeholderTextColor={p.inkMuted} returnKeyType="search"
        // Enter on a single match adds it, so typing a name and Enter builds a script quickly.
        onSubmitEditing={() => { const pick = searchPick(query === deferredQuery ? search : searchCharacters(filteredRoster, query)); if (pick) { onToggle(pick.id); setQuery('') } }} blurOnSubmit={false}
        onFocus={() => { setFilters(false); setSearchFocused(true) }} onBlur={() => setSearchFocused(false)}
        style={[type.text.body, styles.searchInput, { color: p.ink }]} />
      {showChoices && <View pointerEvents="none" aria-hidden style={styles.choices}>
        {activeFilters.map(label => (
          <Text key={label} numberOfLines={1} style={[type.text.small, { color: p.inkMuted }]}>{label}</Text>
        ))}
      </View>}
      {query !== '' ? <IconButton icon="close" label={t('scripts.clearSearch')} onPress={() => { setQuery(''); searchRef.current?.focus() }} surface="paper" /> : null}
    </View>
  )
  const menus = (
    <div className="picker-menus">
      <label className="picker-menu">
        <span className="picker-menu-name" style={{ color: team === 'all' ? p.ink : p.teamOnPaper[team] }}>{team === 'all' ? t('scripts.allTeams') : teams[team]}</span>
        {teamCount ? <span className="picker-menu-count">{teamCount.short}</span> : null}
        <Icon name="chevronDown" size={16} color={p.inkMuted} />
        <select aria-label={t('scripts.filterTeam')} value={team} onChange={event => { onTeamChange(event.target.value as Team | 'all'); finishFilter() }}>
          <option value="all">{t('scripts.allTeams')}</option>
          {sheetTeams.map(value => {
            const count = countOf(value)
            return <option key={value} value={value}>{count ? `${teams[value]}, ${count.said}` : teams[value]}</option>
          })}
        </select>
      </label>
      <label className="picker-menu">
        <span className="picker-menu-name" style={{ color: p.ink }}>{editionName}</span>
        <Icon name="chevronDown" size={16} color={p.inkMuted} />
        <select aria-label={t('scripts.filterEdition')} value={edition} onChange={event => { setEdition(event.target.value); finishFilter() }}>
          <option value="all">{t('scripts.allEditions')}</option>
          {editions.map(value => <option key={value.id} value={value.id}>{text.edition(value.id).name}</option>)}
          <option value="carousel">{t('scripts.experimental')}</option>
          {anyHomebrew || edition === 'homebrew' ? <option value="homebrew">{t('scripts.homebrew')}</option> : null}
        </select>
      </label>
    </div>
  )
  const list = (
      <ScrollView ref={listRef} style={styles.grow} contentContainerStyle={styles.roster} keyboardShouldPersistTaps="handled">
        <MenuStyles />
        {wide || filters ? (
          <View style={[styles.filters, pinned && styles.pinned]}>
            {pinned && <PaperTexture page />}
            {wide && field}
            {menus}
            {!wide && active ? (
              <Button variant="text" surface="paper" label={t('scripts.clearFilters')}
                onPress={() => { setEdition('all'); onTeamChange('all'); finishFilter() }} />
            ) : null}
          </View>
        ) : null}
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
    return (
      <Enter from="right" style={styles.grow}>
        <View id="script-character-picker" role="region" aria-label={t('scripts.addCharacters')}
          style={[styles.panel, { backgroundColor: p.parchment, paddingTop: insets.top, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
          <PaperTexture page />
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[type.display.title, styles.grow, { color: p.wine }]}>{t('scripts.addCharacters')}</Text>
            <Button label={t('common.done')} onPress={onClose} surface="paper" variant="text" />
          </View>
          {list}
        </View>
      </Enter>
    )
  }

  // The bar suggests additions up to the usual counts, team word then number, so no language needs a
  // plural for it, joined the way the language joins a list.
  const short = shortfall(counts, target)
  const suggestions = short.length === 0 ? t('scripts.allFull') : t('scripts.suggestions', {
    teams: unitList.format(short.map(({ team: value, missing }) => t('scripts.shortTeam', { team: teams[value], n: missing }))),
  })
  // Keep the search, filters and Done on one line. The closed bar has room for the
  // shortfall. Its description stays available on the chevron while the drawer is open.
  const head = (
    <Pressable {...focusRingProps('paper')} accessibilityRole="button" accessibilityLabel={t('scripts.addCharacters')} aria-expanded={visible} aria-describedby={lackId}
      onPress={() => onStop(tapStop(stop, heights))}
      style={state => [visible ? styles.resize : styles.open,
        isHovered(state) && { backgroundColor: hoverWash.paper }, state.pressed && { opacity: motion.pressedOpacity }]}>
      {visible ? <Icon name={stop === 'half' ? 'chevronUp' : 'chevronDown'} color={p.wine} size={24} /> : (
        <View style={styles.titleRow}>
          <View style={styles.plus}><Icon name="add" color={p.parchment} size={20} /></View>
          <Text style={[type.display.title, styles.grow, { color: p.wine }]}>{t('scripts.addCharacters')}</Text>
        </View>
      )}
      <Text id={lackId} style={[type.text.small, styles.lack, visible && { display: 'none' }]}>{suggestions}</Text>
    </Pressable>
  )
  const controls = <>
    {field}
    <button ref={filterButton} type="button" className="picker-filter-button" aria-label={t('scripts.filters')}
      aria-description={active || undefined} aria-expanded={filters} title={active || t('scripts.filters')}
      onClick={() => setFilters(value => !value)}>
      <Icon name="filter" color={filters ? p.text : p.wine} size={23} />
      {active && <span aria-hidden>{activeFilters.length}</span>}
    </button>
    <Pressable {...focusRingProps('paper')} accessibilityRole="button" onPress={onClose} style={state => [styles.done,
      isHovered(state) && { backgroundColor: hoverWash.paper }, state.pressed && { opacity: motion.pressedOpacity }]}>
      <Text style={[type.text.strong, { color: p.wine }]}>{t('common.done')}</Text>
    </Pressable>
  </>
  return (
    <div ref={drawer} id="script-character-picker" style={{ display: 'contents' }}>
      <CatalogueDrawer stop={stop} heights={heights} onStop={onStop} onHeadHeight={onBarHeight} insets={insets} label={t('scripts.addCharacters')} head={head} controls={controls}>
        {mounted ? list : null}
      </CatalogueDrawer>
    </div>
  )
})

// Only pin the side panel filters if there is still room to scroll past two characters.
const pinFrom = 340

// The native selects cover their labels. Long names wrap inside each button.
const MenuStyles = () => <style href="grimoire-picker-menus" precedence="default">{menuCss}</style>

const menuCss = `
  #script-character-picker [role="checkbox"] { content-visibility: auto; contain-intrinsic-size: auto 72px; }
  .picker-filter-button {
    position: relative; flex: none; display: grid; place-items: center; padding: 0; cursor: pointer;
    width: ${touch}px; height: ${touch}px; margin: 0 ${space.xs}px;
    border: 0; border-radius: ${radius.control}px; background: transparent;
  }
  .picker-filter-button:hover { background-color: ${hoverWash.paper}; }
  .picker-filter-button[aria-expanded=true] { background-color: ${palette.wine}; }
  .picker-filter-button:focus-visible { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  .picker-filter-button span {
    position: absolute; right: 0; top: 0; width: 16px; height: 16px; border-radius: 50%;
    color: ${palette.text}; background: ${palette.wine}; border: 1px solid ${palette.parchment};
    font: 12px/16px ${type.text.strong.fontFamily};
  }
  .picker-menus { position: relative; display: flex; gap: ${space.xs}px; padding: ${focusRing.width + focusRing.offset}px 0; }
  .picker-menu {
    position: relative; flex: auto; min-width: 0; display: flex; align-items: center; gap: ${space.xs}px; min-height: ${touch}px; box-sizing: border-box;
    padding: 0 ${space.xs}px 0 ${space.sm}px; cursor: pointer; border: 1px solid ${palette.fieldEdge}; border-radius: ${radius.control}px;
    -webkit-tap-highlight-color: transparent;
    transition: background-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .picker-menu select {
    position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; opacity: 0; margin: 0; cursor: pointer;
    font-size: 16px; /* a smaller font makes a phone zoom when the list opens */
  }
  .picker-menu:hover { background-color: ${hoverWash.paper}; }
  .picker-menu:active { opacity: ${motion.pressedOpacity}; }
  .picker-menu:has(select:focus-visible) { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
  .picker-menu-name {
    font: ${type.text.small.fontSize}px/${type.text.small.lineHeight}px ${type.text.strong.fontFamily};
    flex: 1; min-width: 0; overflow-wrap: anywhere; text-wrap: balance;
  }
  .picker-menu-count {
    flex: none; font: ${type.text.small.fontSize}px/${type.text.small.lineHeight}px ${type.text.small.fontFamily}; font-variant-numeric: tabular-nums;
    color: ${palette.inkMuted}; white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) { .picker-menu { transition: none; } }
`

const PickerRow = memo(function PickerRow({ character, selected, label, onToggle }: {
  readonly character: Listed
  readonly selected: boolean
  readonly label: string
  readonly onToggle: (id: string) => void
}) {
  const p = palette
  return (
    <Pressable {...focusRingProps('paper')} accessibilityRole="checkbox" accessibilityLabel={label} aria-checked={selected} onPress={() => onToggle(character.id)} style={state => [styles.row, { backgroundColor: selected ? p.paperPressed : 'transparent', opacity: state.pressed ? 0.7 : 1 }]}>
      <CharacterIcon id={character.id} team={character.team} size={48} lazy />
      <View style={styles.grow}>
        <Text style={[type.text.strong, { color: p.teamOnPaper[character.team] }]}>{character.name}</Text>
        <Text style={[type.text.small, { color: p.ink }]}><AbilityText text={character.ability} /></Text>
      </View>
      <Icon name={selected ? 'check' : 'add'} size={20} color={p.wine} />
    </Pressable>
  )
})

// The bar's plus disc, which the title's first line centres on.
const barDisc = 32

const styles = StyleSheet.create({
  panel: { flex: 1, minHeight: 0, minWidth: 0 },
  grow: { flex: 1, minWidth: 0, minHeight: 0 },
  resize: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  open: { minHeight: touch, justifyContent: 'center', paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.control },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: barDisc },
  plus: { width: barDisc, height: barDisc, borderRadius: barDisc / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.wine },
  lack: { paddingLeft: barDisc + space.md, color: palette.inkMuted },
  done: { minHeight: touch, minWidth: touch, paddingHorizontal: space.sm, justifyContent: 'center', alignItems: 'center', borderRadius: radius.control },
  header: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, paddingLeft: space.lg },
  // The top padding keeps the search's focus ring inside the scroll area.
  filters: { paddingHorizontal: space.sm, paddingTop: space.sm, gap: space.xs },
  // It spans the list's side padding too, so no row shows beside it. React Native's types lack
  // sticky, which only the web draws.
  pinned: { backgroundColor: palette.parchment, position: 'sticky', top: 0, zIndex: 1, paddingBottom: space.xs, marginHorizontal: -space.sm, paddingHorizontal: space.lg } as object,
  search: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: touch, paddingLeft: space.sm, borderRadius: radius.control, backgroundColor: palette.paperInset, borderWidth: 1, borderColor: palette.fieldEdge },
  choices: { position: 'absolute', left: space.sm + 20 + space.xs, right: space.xs, top: 0, bottom: 0, justifyContent: 'center' },
  // The browser's own ring on a focused input has style auto, which ignores a zero width, so the
  // style is set too and only the field's ring shows.
  searchInput: { flex: 1, minWidth: 0, minHeight: touch, paddingRight: space.xs, paddingVertical: 0, outlineStyle: 'solid', outlineWidth: 0 },
  roster: { paddingHorizontal: space.sm, paddingBottom: space.lg, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 72, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.control },
  empty: { alignItems: 'center', padding: space.lg, gap: space.sm },
  last: { paddingTop: space.md, paddingHorizontal: space.xs },
})
