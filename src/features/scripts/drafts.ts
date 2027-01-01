// The editors' unsaved work, kept on the device as it changes (docs/store.md, Drafts), so a
// reload, an automatic update, the browser's Back or a closed tab never loses it. Each editor
// keeps its own: the script composer its draft, the character editor its own, and the screen
// reopens whichever it finds. A record is read back through a shape check, since it may have
// been written by an older version of the app.
import { useEffect, useRef } from 'react'

import type { Homebrew } from '../../content'
import type { DraftSlot } from '../../store/db'
import { flushDraftSync, getDrafts, putDraft } from '../../store'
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

interface SlotState {
  timer: ReturnType<typeof setTimeout> | undefined
  debounced: { readonly value: unknown } | undefined
  writing: boolean
  queued: { readonly value: unknown } | undefined
  lastValue: unknown
  lastTextField: string | undefined
  lastWriteAt: number
}

const slots: Record<DraftSlot, SlotState> = {
  script: { timer: undefined, debounced: undefined, writing: false, queued: undefined, lastValue: undefined, lastTextField: undefined, lastWriteAt: 0 },
  character: { timer: undefined, debounced: undefined, writing: false, queued: undefined, lastValue: undefined, lastTextField: undefined, lastWriteAt: 0 },
}

const runNext = (slot: DraftSlot) => {
  const state = slots[slot]
  if (state.writing || !state.queued) return
  const next = state.queued
  state.queued = undefined
  state.writing = true
  void putDraft(slot, next.value)
    .catch(() => {})
    .finally(() => {
      state.writing = false
      runNext(slot)
    })
}

const enqueue = (slot: DraftSlot, value: unknown) => {
  const state = slots[slot]
  state.queued = { value }
  state.lastWriteAt = Date.now()
  runNext(slot)
}

const cancelDebounce = (slot: DraftSlot) => {
  const state = slots[slot]
  clearTimeout(state.timer)
  state.timer = undefined
  state.debounced = undefined
}

const changedStringIndex = (a: readonly string[] | undefined, b: readonly string[] | undefined): number | undefined => {
  const left = a ?? []
  const right = b ?? []
  if (left.length !== right.length) return undefined
  let index: number | undefined
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) {
      if (index !== undefined) return undefined
      index = i
    }
  }
  return index
}

// Identifies when an update only edited one text field on the same draft, so continuous typing
// coalesces while discrete edits (adding a character, changing team, night or logo) write at once.
export const draftTextField = (slot: DraftSlot, prev: unknown, next: unknown): string | undefined => {
  if (slot === 'script') {
    const a = (prev as KeptScript | undefined)?.draft
    const b = (next as KeptScript | undefined)?.draft
    if (!a || !b) return undefined
    if (a.id !== b.id || a.logo !== b.logo || a.ids !== b.ids || a.kept !== b.kept || a.homebrew !== b.homebrew) return undefined
    let field: string | undefined
    if (a.name !== b.name) field = 'name'
    if (a.author !== b.author) {
      if (field) return undefined
      field = 'author'
    }
    if (a.rules !== b.rules) {
      const idx = changedStringIndex(a.rules, b.rules)
      if (idx === undefined || field) return undefined
      field = `rule:${idx}`
    }
    return field
  }
  const a = (prev as KeptCharacter | undefined)?.draft
  const b = (next as KeptCharacter | undefined)?.draft
  if (!a || !b) return undefined
  if (
    a.team !== b.team || a.image !== b.image || a.firstNight !== b.firstNight
    || a.otherNight !== b.otherNight || a.setup !== b.setup || a.jinxWith !== b.jinxWith
  ) return undefined
  let field: string | undefined
  for (const key of ['name', 'ability', 'firstNightReminder', 'otherNightReminder', 'jinxReason'] as const) {
    if (a[key] !== b[key]) {
      if (field) return undefined
      field = key
    }
  }
  if (a.reminders !== b.reminders) {
    const idx = changedStringIndex(a.reminders, b.reminders)
    if (idx === undefined || field) return undefined
    field = `reminder:${idx}`
  }
  return field
}

const flushSlotSync = (slot: DraftSlot) => {
  const state = slots[slot]
  const pending = state.debounced ?? state.queued
  if (!pending) return
  cancelDebounce(slot)
  state.queued = undefined
  flushDraftSync(slot, pending.value)
}

const scheduleSlot = (slot: DraftSlot, value: unknown) => {
  const state = slots[slot]
  const field = draftTextField(slot, state.lastValue, value)
  const initial = (value as { readonly initial?: unknown }).initial
  const activeField = field ?? (
    state.lastValue === undefined && slot === 'script' && initial
      ? draftTextField(slot, { draft: initial }, value)
      : undefined
  )
  const continuousTyping = field !== undefined
    && field === state.lastTextField
    && (state.timer !== undefined || Date.now() - state.lastWriteAt < draftDelay)

  state.lastValue = value
  if (continuousTyping) {
    clearTimeout(state.timer)
    state.debounced = { value }
    state.timer = setTimeout(() => {
      const queued = state.debounced
      state.timer = undefined
      state.debounced = undefined
      if (queued) enqueue(slot, queued.value)
    }, draftDelay)
    return
  }

  state.lastTextField = activeField
  cancelDebounce(slot)
  enqueue(slot, value)
}

// A failed write leaves the previous record, and the editor keeps working either way.
const writeNow = (slot: DraftSlot, value: unknown) => {
  const state = slots[slot]
  cancelDebounce(slot)
  state.lastValue = value
  state.lastTextField = undefined
  enqueue(slot, value)
}

export const keepScript = (kept: KeptScript | undefined) => writeNow('script', kept)
export const keepCharacter = (kept: KeptCharacter | undefined) => writeNow('character', kept)

const slotFor = (keep: unknown): DraftSlot | undefined =>
  keep === keepScript ? 'script' : keep === keepCharacter ? 'character' : undefined

// Keeps an editor's record while it differs from what it opened as, and clears it once it no
// longer does. An editor that opens unchanged leaves the slot alone, so it never wipes a record
// the screen has not reopened yet. Continuous typing in one field coalesces and flushes on hide/unload.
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
    window.addEventListener('beforeunload', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      const debounced = slots[slot].debounced
      if (debounced) {
        cancelDebounce(slot)
        enqueue(slot, debounced.value)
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
    const { script: rawScript, character: rawCharacter } = await getDrafts()
    const script = scriptOf(rawScript)
    const character = characterOf(rawCharacter)
    return { ...(script ? { script } : {}), ...(character ? { character } : {}) }
  } catch {
    return {}
  }
}
