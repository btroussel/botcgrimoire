// The editors' unsaved work, kept on the device as it changes (docs/app.md, Scripts), so a
// reload, an automatic update, the browser's Back or a closed tab never loses it. Each editor
// keeps its own: the script composer its draft, the character editor its own, and the screen
// reopens whichever it finds. A record is read back through a shape check, since it may have
// been written by an older version of the app.
import { useEffect, useRef } from 'react'

import type { Homebrew } from '../../content'
import type { DraftSlot } from '../../store/db'
import { flushDraftSync, getDraft, putDraft } from '../../store'
import type { CharacterDraft } from './character'
import { draftWake } from './character'
import type { Draft } from './compose'

export interface KeptScript {
  readonly draft: Draft
  readonly initial: Draft // what it opened as, so Back still asks before discarding
}

export interface KeptCharacter {
  readonly draft: CharacterDraft
  readonly initial?: Homebrew // the saved character being edited
}

export interface Kept {
  readonly script?: KeptScript
  readonly character?: KeptCharacter
}

const draftDelay = 150
const timers: Partial<Record<DraftSlot, ReturnType<typeof setTimeout>>> = {}
const pending: Partial<Record<DraftSlot, { readonly value: unknown }>> = {}
const chains: Record<DraftSlot, Promise<void>> = { script: Promise.resolve(), character: Promise.resolve() }

const writeSlot = (slot: DraftSlot, value: unknown) => {
  chains[slot] = chains[slot].then(() => putDraft(slot, value)).catch(() => {})
}

const cancelSlot = (slot: DraftSlot) => {
  clearTimeout(timers[slot])
  delete timers[slot]
  delete pending[slot]
}

const flushSlotSync = (slot: DraftSlot) => {
  const queued = pending[slot]
  if (!queued) return
  cancelSlot(slot)
  flushDraftSync(slot, queued.value)
}

const scheduleSlot = (slot: DraftSlot, value: unknown) => {
  clearTimeout(timers[slot])
  pending[slot] = { value }
  timers[slot] = setTimeout(() => {
    const queued = pending[slot]
    delete timers[slot]
    delete pending[slot]
    if (queued) writeSlot(slot, queued.value)
  }, draftDelay)
}

// A failed write leaves the previous record, and the editor keeps working either way.
const writeNow = (slot: DraftSlot, value: unknown) => {
  cancelSlot(slot)
  writeSlot(slot, value)
}

export const keepScript = (kept: KeptScript | undefined) => writeNow('script', kept)
export const keepCharacter = (kept: KeptCharacter | undefined) => writeNow('character', kept)

const slotFor = (keep: unknown): DraftSlot | undefined =>
  keep === keepScript ? 'script' : keep === keepCharacter ? 'character' : undefined

// Keeps an editor's record while it differs from what it opened as, and clears it once it no
// longer does. An editor that opens unchanged leaves the slot alone, so it never wipes a record
// the screen has not reopened yet. Typing is debounced and flushed synchronously on hide/unload.
export const useKept = <T>(keep: (kept: T | undefined) => void, kept: T | undefined) => {
  const holding = useRef(false)
  const slot = slotFor(keep)
  useEffect(() => {
    if (kept !== undefined) {
      if (slot) scheduleSlot(slot, kept)
      else keep(kept)
    } else if (holding.current) {
      keep(undefined)
    }
    holding.current = kept !== undefined
  }, [keep, kept, slot])
  useEffect(() => {
    if (!slot) return
    const flush = () => flushSlotSync(slot)
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      const queued = pending[slot]
      if (queued) {
        cancelSlot(slot)
        writeSlot(slot, queued.value)
      }
    }
  }, [slot])
}

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isStrings = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string')
const isOptional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value)
const isString = (value: unknown) => typeof value === 'string'
const isNight = (value: unknown) => typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))
const isHomebrew = (value: unknown) => isObject(value) && isString(value.id) && isString(value.name) && isString(value.team)

const isDraft = (value: unknown): value is Draft =>
  isObject(value) && isString(value.name) && isString(value.author) && isStrings(value.ids)
  && isOptional(value.id, isString) && isOptional(value.logo, isString)
  && isOptional(value.kept, isObject) && isOptional(value.rules, isStrings)
  && isOptional(value.homebrew, (list) => Array.isArray(list) && list.every(isHomebrew))

const isCharacterDraft = (value: unknown): value is CharacterDraft =>
  isObject(value) && isString(value.name) && isString(value.team) && isString(value.ability)
  && isOptional(value.image, (image) => isString(image) || isStrings(image)) && isStrings(value.reminders)
  && isOptional(value.firstNight, isNight) && isString(value.firstNightReminder)
  && isOptional(value.otherNight, isNight) && isString(value.otherNightReminder) && typeof value.setup === 'boolean'
  && isOptional(value.jinxWith, isString) && isOptional(value.jinxReason, isString)

const scriptOf = (value: unknown): KeptScript | undefined =>
  isObject(value) && isDraft(value.draft) && isDraft(value.initial) ? { draft: value.draft, initial: value.initial } : undefined

const characterOf = (value: unknown): KeptCharacter | undefined => {
  if (!isObject(value) || !isCharacterDraft(value.draft) || !isOptional(value.initial, isHomebrew)) return undefined
  const initial = value.initial as Homebrew | undefined
  // An older version kept no jinx fields, and a draft with no jinx saves its record without the
  // first one. So its draft opens on that jinx; a newer draft always has a reason, cleared or not.
  const first = value.draft.jinxReason === undefined ? initial?.jinxes?.[0] : undefined
  return {
    draft: {
      ...value.draft, firstNight: draftWake('first', value.draft.firstNight), otherNight: draftWake('other', value.draft.otherNight),
      jinxWith: first?.id ?? value.draft.jinxWith, jinxReason: first?.reason ?? value.draft.jinxReason ?? '',
    },
    ...(initial ? { initial } : {}),
  }
}

// Storage that cannot be read, as in some private windows, has nothing to give back.
export const readKept = async (): Promise<Kept> => {
  try {
    const [rawScript, rawCharacter] = await Promise.all([getDraft('script'), getDraft('character')])
    const script = scriptOf(rawScript)
    const character = characterOf(rawCharacter)
    return { ...(script ? { script } : {}), ...(character ? { character } : {}) }
  } catch {
    return {}
  }
}
