// What the board's keys do, as the help window lists them. Each key is handled by the piece that
// owns its action (the board, its toolbar, the ring, the day's timer and vote); this is the one
// list of them all, so the help never promises a key that is not there. A letter is the same on
// every layout and in every language, so a key named here never moves with the translation.
import type { Translate } from '../../content'
import type { ShortcutGroup } from '../../ui/ShortcutHelp'

export const boardKeys = {
  help: '?',
  phase: 'p',
  show: 's',
  bluffs: 'b',
  timer: 't',
  more: 'm',
  reminder: 'r',
  character: 'c',
  alignment: 'a',
  life: 'd',
  ghostVote: 'v',
  nominate: 'n',
} as const

// The reference drawer's tabs, by digit: 1 the characters, 2 the first night, 3 the others.
export const referenceDigits = ['characters', 'first', 'other'] as const

const upper = (key: string) => key.toUpperCase()

export const shortcutGroups = (t: Translate, mac: boolean): readonly ShortcutGroup[] => [
  { title: t('board.shortcutsEverywhere'), rows: [
    { label: t('board.shortcutHelp'), keys: [[boardKeys.help]] },
    { label: t('common.undo'), keys: [[mac ? '⌘' : 'Ctrl', 'Z']] },
    { label: t('board.shortcutClose'), keys: [[t('board.keyEscape')]] },
  ] },
  { title: t('board.shortcutsBoard'), rows: [
    { label: t('board.referenceCharacters'), keys: [['1']] },
    { label: t('board.sheetFirstNight'), keys: [['2']] },
    { label: t('board.sheetOtherNights'), keys: [['3']] },
    { label: t('board.shortcutPhase'), keys: [[upper(boardKeys.phase)]] },
    { label: t('board.show'), keys: [[upper(boardKeys.show)]] },
    { label: t('board.bluffsTitle'), keys: [[upper(boardKeys.bluffs)]] },
    { label: t('board.shortcutTimer'), keys: [[upper(boardKeys.timer)]] },
    { label: t('common.more'), keys: [[upper(boardKeys.more)]] },
  ] },
  { title: t('board.shortcutsPlayers'), note: t('board.shortcutsPlayersNote'), rows: [
    { label: t('board.shortcutPlayer'), keys: [['←', '→'], ['[', ']']] },
    { label: t('board.shortcutMenu'), keys: [[t('board.keyEnter')]] },
    { label: t('board.addReminder'), keys: [[upper(boardKeys.reminder)]] },
    { label: t('board.changeCharacter'), keys: [[upper(boardKeys.character)]] },
    { label: t('board.shortcutAlignment'), keys: [[upper(boardKeys.alignment)]] },
    { label: t('board.shortcutLife'), keys: [[upper(boardKeys.life)]] },
    { label: t('board.shortcutGhostVote'), keys: [[upper(boardKeys.ghostVote)]] },
    { label: t('board.shortcutNominate'), keys: [[upper(boardKeys.nominate)]] },
  ] },
  { title: t('board.shortcutsVote'), rows: [
    { label: t('day.noHand'), keys: [['←']] },
    { label: t('day.handUp'), keys: [['→']] },
    { label: t('day.endVote'), keys: [[t('board.keyEscape')]] },
  ] },
]
