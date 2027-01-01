// The sheet is the draft: selected characters and their jinxes. The catalogue stays separate
// so adding several characters never hides the script among the whole roster. Save sits in the
// toolbar, where the reader keeps its actions. On a phone the catalogue is a drawer whose bar
// rests at the foot of the sheet; at half height the sheet stays readable above it, so each
// character added is seen to land. A changed draft is kept on the device until it is saved or
// discarded, and leaving it in the app asks first.
// A homebrew character written from the catalogue, or opened from its row on the sheet, is saved
// to the Storyteller's list. A new one joins the draft; an edited one keeps its id, so the draft
// and every saved script carrying it show the new words.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'
import type { LayoutRectangle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { CharacterId, Homebrew, Team } from '../../content'
import { editionArt } from '../../content/generated/art'
import { useStore } from '../../store'
import { pickFile } from '../../store/browser'
import { isTeensyville, composeTarget, djinnText, jinxesAmong, sheetGroups, teamCounts, unknownNotice } from '../../store/scriptSheet'
import { useBackStep } from '../../ui/back'
import { usePhone } from '../../ui/breakpoint'
import { Button, IconButton } from '../../ui/Button'
import { Confirm } from '../../ui/Confirm'
import { PaperTexture } from '../../ui/PaperTexture'
import { ScriptSheet } from '../../ui/ScriptSheet'
import { useViewport } from '../../ui/Viewport'
import { palette, radius, shadows, space, touch, type } from '../../ui/theme'
import type { CharacterDraft } from './character'
import { CharacterEditor } from './CharacterEditor'
import { ScriptCharacterPicker } from './ScriptCharacterPicker'
import type { Draft } from './compose'
import { composeRoster, draftIds, draftNeedsBootlegger, fileOf, maxName, maxRules, orderIds, recordsOf, restoreIds, toggleId } from './compose'
import type { Stop } from './drawerStops'
import { stopHeights } from './drawerStops'
import { draftOfCharacter, limits } from './character'
import type { KeptCharacter } from './drafts'
import { keepScript, useKept } from './drafts'
import { logoFromFile } from './image'
import { useSheetWords } from './useScripts'

export interface ScriptComposerProps {
  readonly initial: Draft
  readonly resume?: Draft // the kept draft to go on with, changed from initial
  readonly resumeCharacter?: KeptCharacter // a character being written from the catalogue or the sheet
  readonly onBack: () => void
  readonly onSave: (draft: Draft) => Promise<unknown>
  readonly onShare?: (draft: Draft) => Promise<unknown> // saves it, then shares the saved script
}

export const ScriptComposer = ({ initial, resume, resumeCharacter, onBack, onSave, onShare }: ScriptComposerProps) => {
  const { t, settings, characters, saveCharacter } = useStore()
  const locale = settings.locale
  const p = palette
  const insets = useSafeAreaInsets()
  const viewport = useViewport()
  const { width } = viewport
  const wide = width - insets.left - insets.right >= 800
  const phone = usePhone()
  // A phone's toolbar has no room for the title beside Share and Save; the sheet below says what
  // is being written.
  const titled = !(phone && onShare)
  const words = useSheetWords()
  const defaultName = t('scripts.defaultName')
  const [draft, setDraft] = useState<Draft>(() => resume ?? { ...initial, name: initial.name.trim() || defaultName })
  // Only a blank start opens the catalogue. A copy, an edit or a returning writer sees the sheet.
  const [asked, setStop] = useState<Stop>(() =>
    !resume && !resumeCharacter && initial.id === undefined && initial.ids.length === 0 ? 'half' : 'closed')
  const [leaving, setLeaving] = useState(false)
  const [team, setTeam] = useState<Team | 'all'>('all')
  // The phone drawer lies over the sheet's own frame, measured, so the picker keeps one place in
  // the tree and its search and edition survive a change of layout. Full ends under the toolbar,
  // and closed is the bar as it measures, its line wrapped in a long language.
  const [frame, setFrame] = useState<LayoutRectangle>()
  const [toolbar, setToolbar] = useState(touch)
  const [bar, setBar] = useState(barEstimate)
  const heights = useMemo(() => stopHeights(frame?.height ?? 0, toolbar, bar, insets.bottom), [frame?.height, toolbar, bar, insets.bottom])
  // When the keyboard leaves room for only one pane, keep the one being used. Remember
  // it across blur so the first tap on a search result still lands as the keyboard retreats.
  const [shortStop, setShortStop] = useState<'closed' | 'full'>('closed')
  const room = wide || heights.half !== undefined
  const stop = asked === 'half' && !room ? shortStop : asked
  const openPicker = useCallback((team: Team | 'all') => {
    setTeam(team)
    setStop(room ? 'half' : 'full')
  }, [room])
  const picking = stop !== 'closed'
  // The character editor: blank for a new character, or on the record of one already on the draft.
  const [writing, setWriting] = useState<{ readonly initial?: Homebrew; readonly resume?: CharacterDraft } | undefined>(
    () => resumeCharacter && { resume: resumeCharacter.draft, ...(resumeCharacter.initial ? { initial: resumeCharacter.initial } : {}) },
  )
  const [writerChanged, setWriterChanged] = useState(false)
  const closeWriter = () => { setWriting(undefined); setWriterChanged(false) }
  const keepWritten = (character: Homebrew) => saveCharacter(character).then(() => {
    const id = character.id as CharacterId
    setDraft((d) => (d.ids.includes(id) ? d : { ...d, ids: [...d.ids, id] }))
    closeWriter()
  })
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  // The image a tap on the logo picks, made into the script's own logo. Removing it brings the
  // bundled one back, and is also how an imported script drops a link that no longer answers.
  const [logoError, setLogoError] = useState(false)
  const chooseLogo = async () => {
    setLogoError(false)
    const file = await pickFile('image/*')
    if (!file) return
    try {
      const logo = await logoFromFile(file)
      setDraft((d) => ({ ...d, logo }))
    } catch {
      setLogoError(true)
    }
  }
  const removeLogo = () => {
    setLogoError(false)
    setDraft(({ logo: _logo, ...d }) => d)
  }

  const own = useMemo(() => characters.map((c) => c.character), [characters])
  const { ids: draftCharacterIds, rules: draftRules, homebrew: carried } = draft
  const records = useMemo(() => recordsOf(carried, own), [carried, own])
  const openEditor = useCallback((id: string) => {
    const initial = records.get(id)
    if (initial) setWriting({ initial })
  }, [records])
  const roster = useMemo(() => composeRoster(locale, records), [locale, records])
  // Isolate character and rule membership from name, author and logo edits so typing in those
  // fields never rebuilds the roster selection, jinx list or character picker.
  const membership = useMemo<Draft>(() => ({
    name: '', author: '', ids: draftCharacterIds, ...(draftRules ? { rules: draftRules } : {}), ...(carried ? { homebrew: carried } : {}),
  }), [draftCharacterIds, draftRules, carried])
  // Homebrew characters or rules bring the Bootlegger, which stays while they do.
  const shown = useMemo(() => draftIds(membership, records), [membership, records])
  const bootlegged = useMemo(() => draftNeedsBootlegger(membership, records), [membership, records])
  // The script's homebrew characters in the order its file lists them, which a character written
  // here can wake after.
  const onSheet = useMemo(() => orderIds(shown, records).flatMap((id) => records.get(id) ?? []), [shown, records])
  // A new character, under the name the catalogue was searched for when nothing matched it.
  const openCreator = useCallback((name?: string) => setWriting(name ? {
    resume: { ...draftOfCharacter(), team: team === 'all' ? 'townsfolk' : team, name: name.slice(0, limits.name) },
  } : {}), [team])
  const shownSet = useMemo(() => new Set(shown), [shown])
  const chosen = useMemo(() => roster.filter((c) => shownSet.has(c.id)), [roster, shownSet])
  const counts = useMemo(() => teamCounts(chosen), [chosen])
  const target = useMemo(() => composeTarget(counts), [counts])
  const teams = useMemo(
    () =>
      sheetGroups(chosen, words.teams, {
        of: (team: Team) => (target[team] > 0 ? { have: counts[team] ?? 0, of: target[team] } : undefined),
        label: (count) => t('scripts.ofTarget', { have: count.have, of: count.of }),
      }).map(group => ({
        ...group,
        rows: bootlegged ? group.rows.map(row => (row.id === 'bootlegger' ? { ...row, implied: true } : row)) : group.rows,
        add: { label: t(`scripts.add_${group.team}`), onPress: () => openPicker(group.team) },
      })),
    [chosen, words, target, counts, t, openPicker, bootlegged],
  )
  const jinxes = useMemo(() => jinxesAmong(chosen, locale), [chosen, locale])
  const djinn = useMemo(() => djinnText(locale), [locale])
  const unknown = useMemo(() => unknownNotice(fileOf(membership, own), t), [membership, own, t])
  const removeLabel = useCallback((name: string) => t('scripts.removeCharacter', { name }), [t])
  const editLabel = useCallback((name: string) => t('scripts.editCharacterNamed', { name }), [t])
  const conjunction = useMemo(() => new Intl.ListFormat(locale, { type: 'conjunction' }), [locale])

  const namedDraft = { ...draft, name: draft.name.trim() || defaultName }
  const changed = namedDraft.name !== (initial.name.trim() || defaultName)
    || draft.author.trim() !== initial.author.trim()
    || draft.logo !== initial.logo
    || draft.ids.length !== initial.ids.length
    || draft.ids.some((id) => !initial.ids.includes(id))
    || (draft.rules ?? []).join('\n') !== (initial.rules ?? []).join('\n')
  // Even the very first character needs its script back after a reload.
  const keepDraft = changed || writerChanged
  useKept(keepScript, useMemo(() => (keepDraft ? { draft, initial } : undefined), [keepDraft, draft, initial]))
  // A draft with no saved script behind it, a new one or a copy, has something to save from the start.
  const unsaved = changed || initial.id === undefined
  const back = () => (changed ? setLeaving(true) : onBack())
  useBackStep(back)
  // Saved, the kept draft goes; failed, it stays, and so does the screen, saying so. Share saves
  // first, since a link is made from a saved script, and a draft is handed to another device as
  // often as a finished one.
  const store = (then: (draft: Draft) => Promise<unknown>) => {
    if (saving) return
    setSaving(true)
    setSaveFailed(false)
    then(namedDraft).then(() => keepScript(undefined), () => {
      setSaving(false)
      setSaveFailed(true)
    })
  }
  const save = () => store(onSave)
  const toggle = useCallback((id: string) => setDraft((d) => ({ ...d, ids: toggleId(d.ids, id as CharacterId) })), [])
  // A cross on the sheet removes at once, and a line at the foot offers back everything removed
  // while it shows, so a second tap landing on the cross that slid under the finger loses nothing.
  const ids = useRef(draft.ids)
  useEffect(() => { ids.current = draft.ids })
  const [removed, setRemoved] = useState<readonly { readonly id: CharacterId; readonly index: number }[]>([])
  const remove = useCallback((id: string) => {
    const index = ids.current.indexOf(id as CharacterId)
    setDraft(d => ({ ...d, ids: d.ids.filter(chosen => chosen !== id) }))
    if (index >= 0) setRemoved(list => [...list, { id: id as CharacterId, index }])
  }, [])
  // A character added back from the catalogue is no longer the line's to offer back, and the line
  // goes once it offers nothing.
  if (removed.some(({ id }) => draft.ids.includes(id))) setRemoved(removed.filter(({ id }) => !draft.ids.includes(id)))
  // The line waits while a finger, pointer or keyboard focus is on it.
  const [held, setHeld] = useState({ focus: false, hover: false })
  const holding = held.focus || held.hover
  useEffect(() => {
    if (removed.length === 0 || holding) return
    const timer = setTimeout(() => setRemoved([]), undoFor)
    return () => clearTimeout(timer)
  }, [removed, holding])
  const [seen, setSeen] = useState(draft.ids)
  const [reveal, setReveal] = useState<{ readonly id: string; readonly key: number; readonly focus?: boolean }>()
  const undo = () => {
    const first = removed[0]
    if (!first) return
    const restored = restoreIds(draft.ids, removed)
    setDraft(d => ({ ...d, ids: restored }))
    setRemoved([])
    setHeld({ focus: false, hover: false })
    // Undo leaves with the line, so focus goes to the first row it brought back.
    setSeen(restored)
    setReveal(r => ({ id: first.id, key: (r?.key ?? 0) + 1, focus: true }))
  }
  const removedNames = useMemo(() => {
    const names = removed.flatMap(({ id }) => roster.find(c => c.id === id)?.name ?? [])
    return names.length > 0 ? conjunction.format(names) : undefined
  }, [removed, roster, conjunction])
  const [undoHeight, setUndoHeight] = useState(touch)
  // Whatever joins the draft, from the catalogue or the editor, is shown on the sheet.
  if (seen !== draft.ids) {
    setSeen(draft.ids)
    const added = draft.ids.filter(id => !seen.includes(id)).at(-1)
    if (added) setReveal(r => ({ id: added, key: (r?.key ?? 0) + 1 }))
  }

  // What the sheet scrolls clear of: the floating control beside a closed catalogue, or the
  // drawer where it rests, which at full height still counts as half, the sheet being covered.
  // The Undo line counts too, so nothing ever covers the last row.
  const resting = stop === 'closed' || heights.half === undefined ? heights.closed : heights.half
  const covered = wide ? touch + space.lg * 2 + insets.bottom : resting + space.lg
  const undoBottom = wide ? (picking ? 0 : touch + space.sm) + space.lg + insets.bottom : resting + space.sm
  // At full height the drawer covers the rows the line would offer back, so it waits under it.
  const undoShown = removedNames !== undefined && (wide || stop !== 'full')
  // A line that left under the pointer or with focus holds nothing any more.
  if (!undoShown && holding) setHeld({ focus: false, hover: false })

  const updateFrame = useCallback((next: LayoutRectangle) => setFrame((prev) =>
    prev && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height ? prev : next), [])

  const sheetInsets = wide && picking ? { ...insets, right: 0 } : insets
  return (
    <View style={[styles.root, { maxHeight: viewport.height || undefined, top: viewport.top }]}>
      <View style={styles.sheet} onFocus={() => setShortStop('closed')} onLayout={event => updateFrame(event.nativeEvent.layout)}>
        <ScriptSheet teensyville={isTeensyville(counts)}
          mode="compose" insets={sheetInsets}
          {...(draft.logo ? { logo: { uri: draft.logo } } : editionArt.custom !== undefined ? { logo: editionArt.custom } : {})}
          logoField={{
            label: t(draft.logo ? 'scripts.changeLogo' : 'scripts.chooseLogo'),
            onPick: () => void chooseLogo(),
            ...(draft.logo ? { own: { pick: t('scripts.chooseImage'), remove: t('scripts.removeLogo'), onRemove: removeLogo } } : {}),
            ...(logoError ? { error: t('scripts.imageUnreadable') } : {}),
          }}
          bottomInset={covered + (undoShown ? undoHeight + space.sm : 0)}
          onToolbarHeight={setToolbar}
          {...(reveal ? { reveal } : {})}
          nameField={{
            value: draft.name,
            placeholder: defaultName,
            label: t('scripts.nameLabel'),
            maxLength: maxName,
            onChange: (name) => setDraft((d) => ({ ...d, name })),
            onBlur: () => setDraft((d) => ({ ...d, name: d.name.trim() || defaultName })),
          }}
          authorField={{ value: draft.author, placeholder: t('scripts.authorPlaceholder'), label: t('scripts.authorPlaceholder'), onChange: (author) => setDraft((d) => ({ ...d, author })) }}
          teams={teams}
          jinxes={jinxes}
          djinn={djinn}
          rulesField={{
            values: draft.rules ?? [],
            onChange: (rules) => setDraft((d) => ({ ...d, rules })),
            ...((draft.rules?.length ?? 0) < maxRules ? { add: t('scripts.addRule') } : {}),
            text: (n) => t('scripts.ruleText', { n }),
            remove: (n) => t('scripts.removeRule', { n }),
          }}
          {...(unknown ? { notice: unknown } : {})}
          selected={shown}
          labels={words.labels}
          onRemoveCharacter={remove}
          removeLabel={removeLabel}
          onEditCharacter={openEditor}
          editLabel={editLabel}
          onBack={back}
          backLabel={t('common.back')}
          {...(!saveFailed && titled ? { toolbarTitle: t('scripts.compose') } : {})}
          actions={
            <View style={styles.actions}>
              {saveFailed ? <Text accessibilityRole="alert" style={[type.text.small, styles.failed, { color: p.text }]}>{t('scripts.saveFailed')}</Text> : null}
              {onShare ? <IconButton icon="share" label={t('scripts.share')} onPress={() => store(onShare)} disabled={saving} /> : null}
              {/* An outline while there is nothing to save, so the ink one means there is. */}
              <Button
                label={t('common.save')}
                accessibilityLabel={t('scripts.saveScript')}
                onPress={save}
                variant={unsaved ? 'primary' : 'secondary'}
                surface="felt"
                disabled={saving}
              />
            </View>
          }
        />
        {/* Beside the open catalogue there is nothing left for it to open. A phone has the
            drawer's bar instead. */}
        {!wide || picking ? null : (
          <View id="script-sheet-footer" pointerEvents="box-none" style={[styles.footer, { bottom: space.lg + insets.bottom }]}>
            <View style={{ backgroundColor: p.parchment, borderRadius: radius.control }}>
              <PaperTexture page radius={radius.control} />
              <Button label={t('scripts.addCharacters')} icon="add" variant="primary" onPress={() => openPicker('all')} surface="paper" />
            </View>
          </View>
        )}
        {/* Mounted before anything is removed, so a screen reader hears the line when it comes. */}
        <View accessibilityLiveRegion="polite" pointerEvents="box-none" style={[styles.undo, { bottom: undoBottom, marginLeft: insets.left, marginRight: sheetInsets.right }]}>
          {undoShown ? (
            <div onFocus={() => setHeld(h => ({ ...h, focus: true }))} onBlur={() => setHeld(h => ({ ...h, focus: false }))}
              onPointerEnter={() => setHeld(h => ({ ...h, hover: true }))} onPointerLeave={() => setHeld(h => ({ ...h, hover: false }))}
              style={{ display: 'contents' }}>
              <View id="script-sheet-undo" onLayout={event => setUndoHeight(event.nativeEvent.layout.height)} style={[styles.undoLine, { backgroundColor: p.ink }]}>
                <Text style={[type.text.body, styles.grow, { color: p.parchment }]}>{t('scripts.removedCharacters', { names: removedNames })}</Text>
                <Button label={t('common.undo')} onPress={undo} variant="text" />
              </View>
            </div>
          ) : null}
        </View>
      </View>
      <View pointerEvents="box-none" onFocus={() => setShortStop('full')} style={wide ? picking ? [styles.picker, { width: 380 + insets.right, borderLeftColor: p.parchmentShade }] : styles.closedPicker
        : [styles.drawerFrame, frame ? { left: frame.x, top: frame.y, width: frame.width, height: frame.height } : styles.closedPicker]}>
        {wide || frame ? (
          <ScriptCharacterPicker stop={stop} onStop={setStop} wide={wide} heights={heights} onBarHeight={setBar} roster={roster} selected={shown} counts={counts} target={target} team={team} onTeamChange={setTeam} onToggle={toggle} onCreate={openCreator} />
        ) : null}
      </View>
      {/* Escape does not close it: the editor's own back asks before a written character is lost.
          Web modals stack in the order they mount, so the editor mounts only when it opens, above
          the phone catalogue. */}
      {writing ? (
        <Modal visible transparent animationType="none" onRequestClose={() => {}}>
          <CharacterEditor
            {...(writing.initial ? { initial: writing.initial } : {})}
            {...(writing.resume ? { resume: writing.resume } : {})}
            script={shown}
            homebrew={onSheet}
            {...(team !== 'all' ? { defaultTeam: team } : {})}
            onDirtyChange={setWriterChanged}
            onBack={closeWriter}
            onSave={keepWritten}
          />
        </Modal>
      ) : null}
      <Confirm page
        visible={leaving}
        title={t('scripts.discardTitle')}
        message={t('scripts.discardMessage')}
        confirmLabel={t('scripts.discardConfirm')}
        cancelLabel={t('scripts.keepEditing')}
        danger
        onCancel={() => setLeaving(false)}
        onConfirm={() => { setLeaving(false); keepScript(undefined); onBack() }}
      />
    </View>
  )
}

// The bar's height before it has been measured: its grabber, the title and one line under it.
const barEstimate = touch + space.xl + space.xs
// Long enough to read the name and reach Undo, short enough not to linger over the rows.
const undoFor = 5000

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: palette.masthead },
  sheet: { flex: 1, minWidth: 0, overflow: 'hidden' },
  picker: { borderLeftWidth: 1, overflow: 'hidden' },
  closedPicker: { width: 0 },
  drawerFrame: { position: 'absolute', overflow: 'hidden' },
  undo: { position: 'absolute', left: space.sm, right: space.sm },
  undoLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch, paddingLeft: space.lg, paddingRight: space.xs, borderRadius: radius.control, boxShadow: shadows.lifted },
  grow: { flex: 1, minWidth: 0 },
  footer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1, minWidth: 0, paddingRight: space.xs },
  failed: { flexShrink: 1 },
})
