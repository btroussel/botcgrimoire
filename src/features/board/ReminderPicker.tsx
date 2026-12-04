// Characters in play come first, then the notes already written this game, then the rest of
// the script. The notes row's plus hands the seat to the note window. A tap places and closes.
import { memo, useMemo, useState } from 'react'

import type { Event, Grimoire, SeatId } from '../../engine'
import { Drawer, useOnOpen } from '../../ui/Drawer'
import { AddSlot, ReminderChip } from '../../ui/ReminderChip'
import { palette } from '../../ui/theme'
import { TokenKeys } from '../../ui/TokenKeys'
import type { TokenKeyGroup } from '../../ui/TokenKeys'
import type { ReminderEntry } from './seat'
import { edits, reminderGroups, seatSpan, writtenNotes } from './seat'
import { useEdits } from './useEdits'

export interface ReminderPickerProps {
  readonly target: SeatId | undefined // none closes the drawer
  readonly onClose: () => void
  readonly onWriteNote: (seat: SeatId) => void // the plus: a new note in its own window
}

interface Shown {
  readonly id: string
  readonly name: string // what a screen reader says
  readonly label: string // printed on the disc; empty for the plus
  readonly character?: string // none for a note
  readonly onPress: () => void
}

const emptyChosen: readonly string[] = []
const emptyShown: readonly TokenKeyGroup<Shown>[] = []

export const ReminderPicker = memo(function ReminderPicker({ target, onClose, onWriteNote }: ReminderPickerProps) {
  const e = useEdits()
  const visible = target !== undefined
  // The drawer slides out after the target is cleared, so it keeps the last one it had, and where
  // that seat stood as it opened.
  const [kept, setKept] = useState(target)
  if (target && target !== kept) setKept(target)
  // Read on every opening, the same seat's included: the ring may have been laid out again since.
  const [span, setSpan] = useState<ReturnType<typeof seatSpan>>()
  useOnOpen(visible, () => setSpan(target ? seatSpan(target) : undefined))

  const board = e.board
  const [active, setActive] = useState<{ readonly board: Grimoire | undefined; readonly log: readonly Event[] } | undefined>(
    () => (visible ? { board, log: e.log } : undefined),
  )
  if (visible && (active?.board !== board || active?.log !== e.log)) setActive({ board, log: e.log })

  const activeBoard = active?.board
  const activeLog = active?.log
  const seat = activeBoard?.seats.find((s) => s.id === kept)
  const seatId = seat?.id
  const groups = useMemo(() => (activeBoard ? reminderGroups(activeBoard, e.locale) : []), [activeBoard, e.locale])
  const notes = useMemo(() => (activeLog ? writtenNotes(activeLog) : []), [activeLog])
  const { append, lookingBack, t } = e
  const shown = useMemo<readonly TokenKeyGroup<Shown>[]>(() => {
    if (!active) return emptyShown
    const place = (entry: ReminderEntry) => {
      if (lookingBack || !activeBoard || seatId === undefined) return
      append(edits.placeReminder(entry, seatId))
      onClose()
    }
    const placeNote = (text: string) => {
      if (lookingBack || text.trim() === '' || seatId === undefined) return
      append(edits.placeNote(text.trim(), seatId))
      onClose()
    }
    const reminderChips = (key: string): readonly Shown[] => (groups.find(g => g.key === key)?.entries ?? []).map(entry => ({
      id: entry.key, label: entry.label, character: entry.character,
      name: `${entry.label}, ${entry.characterName}`, onPress: () => place(entry),
    }))
    const add: Shown = { id: 'add', name: t('board.writeNote'), label: '', onPress: () => { if (seatId !== undefined) onWriteNote(seatId) } }
    // The notes row always shows, since its plus is the way to a new note.
    return [
      { key: 'inPlay', label: t('board.inPlayGroup'), color: palette.ink, keys: reminderChips('inPlay') },
      { key: 'notes', label: t('board.notesGroup'), color: palette.ink, keys: [add, ...notes.map((text): Shown => ({
        id: `note/${text}`, label: text, name: t('board.placeWrittenNote', { note: text }), onPress: () => placeNote(text) }))] },
      { key: 'notInPlay', label: t('board.notInPlayGroup'), color: palette.ink, keys: reminderChips('notInPlay') },
    ]
  }, [active, groups, notes, append, lookingBack, t, activeBoard, seatId, onClose, onWriteNote])

  return (
    <Drawer visible={visible} title={t('board.reminderFor', { name: seat?.name ?? '' })}
      onClose={onClose} closeLabel={t('common.close')} {...(span ? { avoid: span } : {})}>
      <TokenKeys groups={shown} chosen={emptyChosen} onPress={(chip) => chip.onPress()} render={(chip, size, press) => chip.id === 'add'
        ? <AddSlot size={size} label={chip.name} onPress={press} />
        : <ReminderChip size={size} discHitArea label={chip.label} {...(chip.character !== undefined ? { character: chip.character } : {})}
          accessibilityLabel={chip.name} onPress={press} />} />
    </Drawer>
  )
})
