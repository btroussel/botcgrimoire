// The script laid out as the printed player sheet (docs/ui.md): ink on parchment, the teams in
// the fixed order as bands whose word sits on the divider rule, one row per character, the
// Bootlegger's homebrew rules under its row, the count table, night orders and jinxes below.
// The browser shortcut prints this plain sheet. Scripts also offers an A4 preview with artwork.
// The one rule it keeps: it is told what every word says and what a tap means. Read, compose
// and deal are one sheet with different rows lit; the feature decides which and why.
import type { ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native'
import type { LayoutChangeEvent, ScrollViewInstance } from 'react-native'

import type { Team } from '../content'
import { IconButton, focusStyle, isFocused, isHovered } from './Button'
import { CharacterIcon } from './CharacterIcon'
import { useFocusVisible } from './focus'
import { Frieze } from './Frieze'
import { Icon } from './icons'
import { grain, InkTexture } from './InkTexture'
import { durationFor, useReducedMotion } from './motion'
import { PaperTexture } from './PaperTexture'
import { MenuItem, menuClass, menuSurface, togglePopover } from './popover'
import { Band, JinxLine, Row } from './scriptSheet/CharacterRows'
import { fitPrintedRoles, printCss } from './scriptSheet/print'
import { CountTable, NightOrder, ReferenceRow, ReferenceTeam, SheetLogo } from './scriptSheet/Reference'
import { RuleList, Rules } from './scriptSheet/Rules'
import { bandHeight, styles } from './scriptSheet/styles'
import type { ScriptSheetProps, ScriptSheetRow } from './scriptSheet/types'
import { hoverWash, motion, palette, type } from './theme'

export type * from './scriptSheet/types'

const teensyvilleMaxPlayers = 6

export const ScriptSheet = (props: ScriptSheetProps) => {
  const { width: windowWidth } = useWindowDimensions()
  const [sheetWidth, setSheetWidth] = useState<number | null>(null)
  const twoColumns = (sheetWidth ?? windowWidth) >= 640
  const { mode, title, logo, logoField, nameField, authorField, teams, jinxes = [], counts, nightOrders, labels } = props
  const { selected = [], onTapCharacter, onBack, backLabel, actions } = props
  const p = palette
  const teensyville = props.teensyville === true
  const [nameFocused, setNameFocused] = useState(false)
  const [authorFocused, setAuthorFocused] = useState(false)
  const focusVisible = useFocusVisible()
  const reduced = useReducedMotion()
  const logoButton = useRef<HTMLDivElement>(null)
  const logoMenu = useRef<HTMLDivElement>(null)
  const fromLogoMenu = (action: () => void) => {
    logoMenu.current?.hidePopover()
    logoButton.current?.querySelector<HTMLElement>('[role="button"]')?.focus()
    action()
  }

  useEffect(() => {
    window.addEventListener('beforeprint', fitPrintedRoles)
    return () => window.removeEventListener('beforeprint', fitPrintedRoles)
  }, [])

  const rowsById = useMemo(() => new Map(teams.flatMap((g) => g.rows.map((r) => [r.id, r] as const))), [teams])

  // A row added while the catalogue covers the foot is brought into the clear part of the paper,
  // under the sticky band, so the Storyteller sees what the tap did. Only a new key starts it, so
  // the inset settling afterwards scrolls nothing.
  const scroll = useRef<ScrollViewInstance>(null)
  const { reveal, bottomInset = 0 } = props
  const revealed = useRef<number | undefined>(undefined)
  const latest = useRef({ teams, onRemove: props.onRemoveCharacter, removeLabel: props.removeLabel })
  useEffect(() => { latest.current = { teams, onRemove: props.onRemoveCharacter, removeLabel: props.removeLabel } })
  const paper = () => scroll.current?.getScrollableNode() as HTMLElement | undefined
  const button = (node: HTMLElement | undefined, label: string) => node?.querySelector<HTMLElement>(`[role="button"][aria-label="${CSS.escape(label)}"]`)
  useEffect(() => {
    if (!reveal || revealed.current === reveal.key) return
    revealed.current = reveal.key
    const node = paper()
    const row = node?.querySelector<HTMLElement>(`#script-sheet-row-${CSS.escape(reveal.id)}`)
    if (!node || !row) return
    const top = row.getBoundingClientRect().top - node.getBoundingClientRect().top + node.scrollTop
    const clear = node.clientHeight - bottomInset
    if (top < node.scrollTop + bandHeight || top + row.offsetHeight > node.scrollTop + clear) {
      scroll.current?.scrollTo({ y: Math.max(0, top - Math.max(bandHeight, (clear - row.offsetHeight) / 2)), animated: !reduced })
    }
    row.animate([{ backgroundColor: p.paperPressed }, { backgroundColor: 'transparent' }], { duration: durationFor(motion.duration.added, reduced, true), easing: motion.css.ease })
    const name = rowsById.get(reveal.id)?.name
    const { removeLabel } = latest.current
    if (reveal.focus && name !== undefined && removeLabel) button(row, removeLabel(name))?.focus({ preventScroll: true })
  }, [reveal, bottomInset, reduced, p, rowsById])

  // A row removed from under keyboard focus hands it to the next row's remove control, else the
  // one before, else its team's add control, so a screen reader keeps its place in the list.
  const refocus = useRef<readonly string[] | undefined>(undefined)
  const removeRow = useCallback((id: string) => {
    const { teams: groups, onRemove, removeLabel } = latest.current
    const row = paper()?.querySelector(`#script-sheet-row-${CSS.escape(id)}`)
    const group = groups.find((g) => g.rows.some((r) => r.id === id))
    if (row?.contains(document.activeElement) && group && removeLabel) {
      const rows = group.rows.filter((r) => !r.implied)
      const at = rows.findIndex((r) => r.id === id)
      refocus.current = [...rows.slice(at + 1), ...rows.slice(0, at).reverse()].map((r) => removeLabel(r.name)).concat(group.add ? [group.add.label] : [])
    }
    onRemove?.(id)
  }, [])
  useEffect(() => {
    const labels = refocus.current
    if (!labels) return
    refocus.current = undefined
    const node = paper()
    for (const label of labels) {
      const target = button(node, label)
      if (target) { target.focus(); return }
    }
  })

  const selectedSet = useMemo(() => new Set(selected), [selected])
  const visibleJinxes = useMemo(() => jinxes.filter((j) => rowsById.has(j.a) && rowsById.has(j.b)), [jinxes, rowsById])
  const jinxPartners = useMemo(() => {
    const partners = new Map<string, ScriptSheetRow[]>()
    for (const { a, b } of jinxes) {
      const left = rowsById.get(a)
      const right = rowsById.get(b)
      if (!left || !right) continue
      for (const [id, partner] of [[a, right], [b, left]] as const) {
        const list = partners.get(id) ?? []
        if (!list.some((row) => row.id === partner.id)) list.push(partner)
        partners.set(id, list)
      }
    }
    return partners
  }, [jinxes, rowsById])

  const children: ReactNode[] = props.scrollHeader ? [<View key="intro">{props.scrollHeader}</View>] : []
  const teamOf = (team: Team) => teams.find((group) => group.team === team && group.rows.length > 0)
  // Print-only duplicates belong to the printable sheet reader; compose and deal never print.
  const printable = mode === 'read'
  const npcs = printable ? [teamOf('fabled'), teamOf('loric')].flatMap((group) => group?.rows ?? []) : []

  // The deal supplies its own introduction instead of a logo and title; an
  // empty head would still take its padding.
  const headEmpty = !nameField && logo === undefined && !title
  if (!headEmpty) children.push(
    <View key="head" id="script-sheet-head" style={styles.head}>
      <View style={styles.identity}>
        {logo !== undefined && logoField ? (
          <div ref={logoButton} style={{ flexShrink: 0 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={logoField.label}
              onPress={logoField.own ? () => togglePopover(logoMenu.current, logoButton.current, { left: true, reduced }) : logoField.onPick}
              style={(state) => [styles.logoButton, focusStyle(p, isFocused(state) && focusVisible, 'paper'), { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
              <View id="script-sheet-logo"><SheetLogo source={logo} /></View>
              <View id="script-sheet-logo-badge" style={[styles.logoBadge, { backgroundColor: p.parchment, borderColor: p.fieldEdge }]}>
                <Icon name="edit" color={p.wine} size={14} />
              </View>
            </Pressable>
            {logoField.own ? (
              <div ref={logoMenu} popover="auto" aria-label={logoField.label} className={menuClass} style={{ ...menuSurface(176), backgroundImage: grain }}>
                <MenuItem icon="edit" label={logoField.own.pick} onPress={() => fromLogoMenu(logoField.onPick)} />
                <MenuItem icon="trash" label={logoField.own.remove} onPress={() => fromLogoMenu(logoField.own!.onRemove)} />
              </div>
            ) : null}
          </div>
        ) : logo !== undefined ? (
          <View id="script-sheet-logo"><SheetLogo source={logo} /></View>
        ) : null}
        <View style={styles.identityText}>
          {nameField ? (
            <TextInput
              value={nameField.value}
              onChangeText={nameField.onChange}
              placeholder={nameField.placeholder}
              placeholderTextColor={p.inkMuted}
              accessibilityLabel={nameField.label}
              {...(nameField.maxLength !== undefined ? { maxLength: nameField.maxLength } : {})}
              selectTextOnFocus
              onFocus={() => setNameFocused(true)}
              onBlur={() => { setNameFocused(false); nameField.onBlur?.() }}
              style={[type.display.page, styles.nameField, { color: p.ink, borderBottomColor: nameFocused ? p.wine : p.parchmentShade }]}
            />
          ) : title ? <Text id="script-sheet-title" role="heading" style={[type.display.page, { color: p.ink }]}>{title}</Text> : null}
          {authorField ? (
            <TextInput
              value={authorField.value}
              onChangeText={authorField.onChange}
              placeholder={authorField.placeholder}
              placeholderTextColor={p.inkMuted}
              accessibilityLabel={authorField.label}
              selectTextOnFocus
              onFocus={() => setAuthorFocused(true)}
              onBlur={() => { setAuthorFocused(false); authorField.onBlur?.() }}
              style={[type.text.body, styles.nameField, { color: p.inkMuted, borderBottomColor: authorFocused ? p.wine : p.parchmentShade }]}
            />
          ) : props.author ? <Text id="script-sheet-author" style={[type.text.detail, { color: p.inkMuted }]}>{props.author}</Text> : null}
        </View>
        {/* Paper names the Fabled and Loric beside the title, since their text waits on the next page. */}
        {npcs.length > 0 ? (
          <div className="script-print-only script-sheet-npcs">
            {npcs.map((row) => (
              <span key={row.id} className={`script-sheet-npc-${row.team}`}>
                <CharacterIcon id={row.id} team={row.team} size={24} />
                <span>{row.name}</span>
              </span>
            ))}
          </div>
        ) : null}
      </View>
      {logoField?.error ? (
        <Text accessibilityRole="alert" style={[type.text.small, { color: p.danger, alignSelf: 'stretch' }]}>{logoField.error}</Text>
      ) : null}
    </View>,
  )

  // The count table reads first at the deal, where the bag is counted against it; on the
  // printed sheet it follows the characters.
  const countTable = counts ? (
    <CountTable
      key="counts"
      table={counts}
      columns={teensyville ? counts.players.filter((n) => n <= teensyvilleMaxPlayers) : counts.players}
      heading={labels.counts}
      p={p}
    />
  ) : null
  if (countTable && mode === 'deal') children.push(countTable)

  const rules = props.rulesField || (props.rules?.length ?? 0) > 0
    ? <Rules label={labels.rules} {...(props.rulesField ? { field: props.rulesField } : { rules: props.rules ?? [] })} p={p} />
    : null

  // Compose: a team with no usual count and nothing on it yet has no band to fill, so the
  // Travellers, Fabled and Loric still empty share one line of add controls under the teams.
  const offered = teams.filter((group) => group.add && !group.count && group.rows.length === 0)

  teams.forEach((group) => {
    if (offered.includes(group)) return
    const color = p.teamOnPaper[group.team]
    // The Fabled and Loric are few, with long text, and the Bootlegger carries its rules under
    // it: one column keeps them readable where two would leave a narrow, ragged half. Other teams
    // keep both halves on a phone too, stacked, since printing sets them side by side.
    const columns = group.team === 'fabled' || group.team === 'loric'
      ? [group.rows]
      : [group.rows.slice(0, Math.ceil(group.rows.length / 2)), group.rows.slice(Math.ceil(group.rows.length / 2))]
    // Each team is its own block so its band sticks only until the team's last row leaves.
    children.push(
      <View key={`team-${group.team}`} id={`script-sheet-block-${group.team}`}>
        <Band group={group} color={color} deal={mode === 'deal'} p={p} />
        <View id={`script-sheet-team-${group.team}`} style={styles.rows}>
          {columns.map((column, index) => (
            <View key={index} id={`script-sheet-column-${group.team}-${index}`} style={twoColumns && columns.length > 1 ? styles.half : styles.full}>
              {column.map((row) => {
                return (
                  <View key={row.id} style={styles.full} id={`script-sheet-row-${row.id}`}>
                    <Row
                      {...row}
                      below={row.id === 'bootlegger' && rules ? <>{rules}{row.below}</> : row.below}
                      jinxPartners={jinxPartners.get(row.id)}
                      color={color}
                      mode={mode}
                      selected={selectedSet.has(row.id)}
                      onTap={onTapCharacter}
                      onTapIcon={onTapCharacter}
                      onLongPress={props.onLongPressCharacter}
                      onRemove={props.onRemoveCharacter ? removeRow : undefined}
                      removeLabel={props.removeLabel?.(row.name)}
                      onEdit={props.onEditCharacter}
                      editLabel={props.editLabel?.(row.name)}
                    />
                  </View>
                )
              })}
            </View>
          ))}
        </View>
      </View>,
    )
  })

  if (offered.length > 0) children.push(
    <View key="offered" id="script-sheet-offered" style={[styles.offered, { borderTopColor: p.parchmentShade }]}>
      {offered.map((group) => (
        <Pressable key={group.team} accessibilityRole="button" accessibilityLabel={group.add!.label} onPress={group.add!.onPress}
          style={(state) => [styles.offer, isHovered(state) ? { backgroundColor: hoverWash.paper } : null, focusStyle(p, isFocused(state) && focusVisible, 'paper'), { opacity: state.pressed ? motion.pressedOpacity : 1 }]}>
          <Icon name="add" color={p.ink} size={20} />
          <Text style={[type.text.strong, { color: p.teamOnPaper[group.team] }]}>{group.label}</Text>
        </Pressable>
      ))}
    </View>,
  )

  // Always there, as on the official sheet: nearly every script has an asterisk, and guessing from
  // the night order missed some, like the Lleech, which wakes on the first night yet reads "Each night*".
  children.push(
    <Text key="footnote" id="script-sheet-footnote" style={[type.text.small, styles.footnote, { color: p.inkMuted }]}>
      {`* ${labels.footnote}`}
    </Text>,
  )

  if (props.notice) {
    children.push(
      <Text key="notice" id="script-sheet-notice" style={[type.text.small, styles.footnote, { color: p.inkMuted }]}>
        {props.notice}
      </Text>,
    )
  }

  const references: ReactNode[] = []
  if (countTable && mode !== 'deal') references.push(countTable)

  if (nightOrders) {
    references.push(
      <View key="nights" id="script-sheet-nights" style={[styles.section, styles.nights]}>
        <NightOrder heading={labels.firstNight} items={nightOrders.first} p={p} />
        <NightOrder heading={labels.otherNights} items={nightOrders.other} p={p} />
      </View>,
    )
  }

  // The Djinn heads the jinxes, as on the official sheet: its rule is what they are. Each jinx sits
  // indented under it.
  const djinn = visibleJinxes.length > 0 ? props.djinn : undefined
  const jinxSection = visibleJinxes.length > 0 ? (
    <View id="script-sheet-jinxes" role="group" aria-label={labels.jinxes} style={styles.section}>
      {djinn ? <ReferenceRow row={{ id: 'djinn', team: 'fabled', ...djinn }} color={p.teamOnPaper.fabled} p={p} /> : null}
      <View id="script-sheet-jinxlist" style={[styles.jinxList, djinn ? styles.jinxIndent : null]}>
        {visibleJinxes.map((j) => (
          <JinxLine key={`${j.a}-${j.b}`} jinx={j} rowsById={rowsById} p={p} />
        ))}
      </View>
    </View>
  ) : null

  // A few Travellers, Fabled or Loric would leave a page almost empty after the Demons, so paper
  // lists them on this page instead, and print hides their bands. Like the official sheet, the
  // Fabled and Loric need no heading there; the Travellers, being optional, sit under a band.
  // The Bootlegger's rules follow it, read only.
  const paperRules = printable ? (props.rules ?? props.rulesField?.values ?? []).filter((rule) => rule.trim() !== '') : []
  const onPaper = (team: Team) => {
    if (!printable) return null
    const group = teamOf(team)
    const rows = group?.rows.filter((row) => !(djinn && row.id === 'djinn')) ?? []
    return group && rows.length > 0 ? (
      <div className="script-print-only">
        <ReferenceTeam group={{ ...group, rows }} color={p.teamOnPaper[team]} p={p} band={team === 'traveller'}
          below={(id) => id === 'bootlegger' && paperRules.length > 0 ? <RuleList label={labels.rules} rules={paperRules} text={type.text.small} p={p} /> : null} />
      </div>
    ) : null
  }

  // On paper the night orders take the outer columns and the rest stacks between them.
  if (references.length > 0 || jinxSection) children.push(
    <View key="references" id="script-sheet-references">
      {references}
      <View id="script-sheet-centre">
        <div className="script-reference-title">
          <div>{title ?? nameField?.value}</div>
          {props.author || authorField?.value ? <small>{props.author ?? authorField?.value}</small> : null}
        </div>
        {jinxSection}
        {onPaper('fabled')}
        {onPaper('loric')}
        {onPaper('traveller')}
      </View>
    </View>,
  )

  const hasToolbar = onBack !== undefined || actions !== undefined
  // New game already draws paper across the screen, beyond the sheet's text column.
  const ownPaper = mode !== 'deal'
  // Only the controls and text keep clear of the notch. The deal is already inside Screen.
  const { insets } = props
  const toolbarInsets = insets && { paddingLeft: insets.left, paddingRight: insets.right, paddingTop: insets.top }
  return (
    <View id="script-sheet" style={[styles.paper, ownPaper && { backgroundColor: p.parchment }]}>
      {ownPaper && <PaperTexture page />}
      <style href="script-sheet-layout" precedence="default">
        {printCss}
      </style>
      {hasToolbar ? (
        <View id="script-sheet-toolbar" style={[styles.masthead, toolbarInsets]}
          {...(props.onToolbarHeight ? { onLayout: (event: LayoutChangeEvent) => props.onToolbarHeight?.(event.nativeEvent.layout.height) } : {})}>
          <Frieze />
          <InkTexture />
          <View style={styles.toolbar}>
            {onBack ? <IconButton icon="back" label={backLabel ?? ''} onPress={onBack} /> : null}
            <View style={styles.grow}>
              {props.toolbarTitle ? <Text role="heading" style={[type.display.band, { color: p.text }]}>{props.toolbarTitle}</Text> : null}
            </View>
            {actions}
          </View>
        </View>
      ) : null}
      <ScrollView
        ref={scroll}
        id="script-sheet-scroll"
        showsVerticalScrollIndicator={false}
        style={[styles.grow, insets && { marginLeft: insets.left, marginRight: insets.right }]}
        onLayout={event => setSheetWidth(event.nativeEvent.layout.width)}
        contentContainerStyle={[styles.content, props.bottomInset ? { paddingBottom: props.bottomInset } : null]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      <div id="script-sheet-page-foot">
        <span>{labels.credit}</span>
        <span>{`* ${labels.footnote}`}</span>
      </div>
    </View>
  )
}
