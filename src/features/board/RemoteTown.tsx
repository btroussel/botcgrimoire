// A shared town followed from another screen (docs/app.md, The shared town): a television, a
// laptop, or a player's phone over a video call. It draws only what the relay hands on, the
// town as the table may see it and, for a screen that holds a seat, that player's own token.
// What a player keeps here, through the Storyteller's own seat menu, a reminder by a seat or the
// character and side they think a token is, stays on this device and is never sent: the
// Storyteller's board and every other screen are left as they were.
import { useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Script, Translate } from '../../content'
import { asCharacterId, gameText } from '../../content'
import type { SeatId } from '../../engine'
import { useStore } from '../../store'
import { teamLabels } from '../../store/scriptSheet'
import type { SeatNote, SeatNotes, TownConnection, TownStatus } from '../../store/town'
import { connectTown, deviceKey, readHeldSeat, readSeatNotes, writeHeldSeat, writeSeatNotes } from '../../store/town'
import type { ViewerMessage } from '../../store/townProtocol'
import { isTownCode, normalizeTownCode, townCodeLength } from '../../store/townProtocol'
import { Button } from '../../ui/Button'
import { Drawer, useOnOpen } from '../../ui/Drawer'
import { EdgeButton } from '../../ui/EdgeButton'
import { formatElapsed } from '../../ui/elapsed'
import { Field } from '../../ui/Field'
import { backOrHome, homePath } from '../../ui/homePath'
import { Icon } from '../../ui/icons'
import { ReminderChip } from '../../ui/ReminderChip'
import { Screen } from '../../ui/Screen'
import { Sheet } from '../../ui/Sheet'
import { TokenKeys } from '../../ui/TokenKeys'
import { boardBlock, hairline, palette, radius, shadows, space, tabular, type } from '../../ui/theme'
import type { SeatView } from './board'
import { characterGroups, scriptReminders, seatSpan } from './seat'
import type { Reading, TownView } from './town'
import { noteIndex, receivedScript, receivedView, withNotes, withOwnToken } from './town'
import { TownBoard, TownMessage, townMessageText } from './TownBoard'

export const RemoteTown = ({ code }: { readonly code?: string | undefined }) => {
  const typed = normalizeTownCode(code ?? '')
  return isTownCode(typed) ? <FollowTown key={typed} code={typed} /> : <JoinTown initial={typed.slice(0, townCodeLength)} />
}

// The page a screen opens without a code, or with one that is not a town's.
const JoinTown = ({ initial }: { readonly initial: string }) => {
  const { t, settings } = useStore()
  const router = useRouter()
  const [value, setValue] = useState(initial)
  const code = normalizeTownCode(value)
  const join = () => { if (isTownCode(code)) router.setParams({ code }) }
  return (
    <Screen surface="paper" title={t('town.joinTitle')} onBack={() => backOrHome(router, settings.locale)} backLabel={t('common.back')}>
      <View style={styles.join}>
        <Text style={[type.text.body, { color: palette.ink }]}>{t('town.joinLead')}</Text>
        <Field label={t('town.codeField')} value={value} onChange={typed => setValue(normalizeTownCode(typed).slice(0, townCodeLength))}
          maxLength={townCodeLength} onSubmit={join} capitals autoFocus />
        <Button label={t('town.join')} icon="screen" onPress={join} disabled={!isTownCode(code)} variant="primary" surface="paper" />
      </View>
    </Screen>
  )
}

interface Received {
  readonly view: TownView
  readonly at: number // when the Storyteller's device made it, on this device's clock
}

// The connection to one town and what it last said.
const useFollowTown = (code: string) => {
  const [status, setStatus] = useState<TownStatus>('connecting')
  const [ended, setEnded] = useState<'unknown' | 'closed'>()
  const [received, setReceived] = useState<Received>()
  const [script, setScript] = useState<Script>()
  const [own, setOwn] = useState<SeatView>()
  const [seat, setSeat] = useState<SeatId>()
  const [taken, setTaken] = useState<SeatId>()
  // Whether this screen has said what it is for yet: a seat, or only watching.
  const [decided, setDecided] = useState(() => readHeldSeat(code) !== undefined)
  // The seat this device asks for on every connection, kept so a reload or a dropped connection
  // sits the player back down. Null once the screen chose only to watch.
  const wanted = useRef(readHeldSeat(code))
  const connection = useRef<TownConnection | undefined>(undefined)

  useEffect(() => {
    const key = deviceKey()
    const hello = (): ViewerMessage[] => {
      const seat = wanted.current
      return [{ t: 'watch' }, ...(seat ? [{ t: 'claim', seat, key } as const] : [])]
    }
    const link = connectTown(code, hello, message => {
      switch (message.t) {
        case 'script': {
          const read = receivedScript(message.script)
          if (read !== undefined) setScript(read)
          return
        }
        case 'town': {
          const view = receivedView(message.view)
          if (view) setReceived({ view, at: Date.now() - message.age })
          return
        }
        case 'own':
          setOwn(message.token !== null && typeof message.token === 'object' ? message.token as SeatView : undefined)
          return
        case 'seat': {
          // The relay says which seat this screen holds: the one it asked for, or none once the
          // Storyteller freed it for someone else.
          const held = message.seat as SeatId | null
          if (held === null && wanted.current) wanted.current = undefined
          if (held !== null) { wanted.current = held; setDecided(true) }
          writeHeldSeat(code, wanted.current)
          setSeat(held ?? undefined)
          if (held === null) setOwn(undefined)
          setTaken(undefined)
          return
        }
        case 'taken':
          setTaken(message.seat as SeatId)
          wanted.current = undefined
          return
        case 'unknown':
        case 'closed':
          setEnded(message.t)
          return
        default:
      }
    }, setStatus)
    connection.current = link
    return () => { link.close(); connection.current = undefined }
  }, [code])

  const claim = useCallback((to: SeatId) => {
    wanted.current = to
    setTaken(undefined)
    connection.current?.send({ t: 'claim', seat: to, key: deviceKey() })
  }, [])
  const watch = useCallback(() => {
    wanted.current = null
    setDecided(true)
    writeHeldSeat(code, null)
    setTaken(undefined)
    connection.current?.send({ t: 'leave' })
  }, [code])
  return { status, ended, received, script, own: own && own.id === seat ? own : undefined, seat, taken, decided, claim, watch }
}

const FollowTown = ({ code }: { readonly code: string }) => {
  const store = useStore()
  const { t } = store
  const locale = store.settings.locale
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const town = useFollowTown(code)
  const { received, script, seat } = town
  const [notes, setNotes] = useState<SeatNotes>(() => readSeatNotes(code))
  // The drawer a seat's menu opened, which keeps the seat ringed while it is up.
  const [noting, setNoting] = useState<{ readonly seat: SeatId; readonly kind: 'character' | 'reminder' }>()
  const [choosing, setChoosing] = useState(false)

  // The script's own characters draw from it, as a script opened from a link does.
  const { showScript } = store
  useEffect(() => {
    showScript(script)
    return () => showScript(undefined)
  }, [script, showScript])

  // A screen that has not said yet whether it holds a seat is asked once the town is in, and a
  // seat granted closes the chooser.
  const [asked, setAsked] = useState(false)
  if (received && !town.decided && !asked) {
    setAsked(true)
    setChoosing(true)
  }
  const [granted, setGranted] = useState(seat)
  if (seat !== granted) {
    setGranted(seat)
    if (seat) setChoosing(false)
  }

  const text = useMemo(() => gameText(locale), [locale])
  const words = useMemo(() => ({ name: (id: string) => text.role(asCharacterId(id)).name, reminder: text.reminder }), [text])
  // Names in this screen's language: the Storyteller's device may be set to another.
  const localized = useCallback((each: SeatView): SeatView => (each.character ? { ...each, characterName: words.name(each.character) } : each), [words])
  const own = town.own
  // The town as it was told to this screen, which the reference names beside its rows, and the
  // same town with this player's notes drawn over it.
  const told = useMemo(() => (received ? withOwnToken(received.view.seats.map(localized), own ? localized(own) : undefined) : undefined),
    [received, own, localized])
  const seats = useMemo(() => (told ? withNotes(told, notes, seat, words) : undefined), [told, notes, seat, words])
  const view = useMemo(() => (received && seats ? { ...received.view, seats } : undefined), [received, seats])
  const reference = useMemo(() => (script && told ? { script, seats: told } : undefined), [script, told])
  const lit = useMemo(() => (seat ? [seat] : []), [seat])

  const change = useCallback((id: SeatId, edit: (note: SeatNote) => SeatNote) => {
    setNotes(before => {
      const { [id]: old, ...rest } = before
      const note = edit(old ?? {})
      // A side means nothing without the character it is given to.
      const kept: SeatNote = { ...(note.character ? { character: note.character, ...(note.alignment ? { alignment: note.alignment } : {}) } : {}),
        ...(note.reminders?.length ? { reminders: note.reminders } : {}) }
      const next = Object.keys(kept).length > 0 ? { ...rest, [id]: kept } : rest
      writeSeatNotes(code, next)
      return next
    })
  }, [code])
  // The seats whose token this player cannot see, where a guess may go.
  const guessable = useMemo(() => (told ?? []).filter(each => each.faceDown && each.id !== seat).map(each => each.id), [told, seat])
  const actions = useMemo(() => ({
    guessable,
    onReminder: (id: SeatId) => setNoting({ seat: id, kind: 'reminder' }),
    onCharacter: (id: SeatId) => setNoting({ seat: id, kind: 'character' }),
    onAlignment: (id: SeatId) => {
      const shown = seats?.find(each => each.id === id)
      if (shown) change(id, note => ({ ...note, alignment: shown.alignment === 'good' ? 'evil' : 'good' }))
    },
    onRemoveReminder: (id: SeatId, chip: string) => {
      const at = noteIndex(chip)
      if (at !== undefined) change(id, note => ({ ...note, reminders: (note.reminders ?? []).filter((_, i) => i !== at) }))
    },
  }), [guessable, seats, change])

  const another = () => router.setParams({ code: undefined })
  if (town.ended) return <TownMessage>
    <Text style={townMessageText}>{t(town.ended === 'unknown' ? 'town.unknown' : 'town.closed')}</Text>
    <Button label={t('town.otherCode')} onPress={another} />
    <Button label={t('common.home')} icon="home" onPress={() => router.replace(homePath(locale))} variant="text" />
  </TownMessage>
  if (!received || !view) return <TownMessage>
    <Text style={townMessageText}>{t(town.status === 'offline' ? 'town.offline' : 'town.connecting')}</Text>
  </TownMessage>

  const target = received.view.seats.find(each => each.id === noting?.seat)
  const held = received.view.seats.find(each => each.id === seat)
  const clock = readingClock(received.view.played, received.at)
  const timer = received.view.timer ? <TownTimer reading={received.view.timer} at={received.at} t={t} /> : undefined
  // The Storyteller's corner: the seat this screen holds, and the way home.
  const toolbar = <View style={styles.toolbar}>
    <EdgeButton icon="player" label={held ? t('town.you', { name: held.name }) : t('town.chooseSeat')} onPress={() => setChoosing(true)} expanded={choosing} />
    <EdgeButton icon="home" label={t('common.home')} onPress={() => router.replace(homePath(locale))} />
  </View>
  return <View style={styles.root}>
    <TownBoard view={view} t={t} lit={lit} notes={actions} ringed={noting?.seat} clock={clock} toolbar={toolbar} reference={reference} {...(timer ? { timer } : {})} />
    {town.status !== 'open' ? <View pointerEvents="none" style={[styles.banner, { top: insets.top + space.sm }]}>
      <Text role="status" aria-live="polite" style={[type.text.small, { color: palette.text }]}>{t(town.status === 'offline' ? 'town.offline' : 'town.connecting')}</Text>
    </View> : null}
    <SeatChooser visible={choosing} seats={received.view.seats} seat={seat} taken={town.taken} t={t}
      onClaim={town.claim} onWatch={() => { town.watch(); setChoosing(false) }} onClose={() => setChoosing(false)} />
    <GuessDrawer seat={noting?.kind === 'character' ? target : undefined} guess={noting ? notes[noting.seat]?.character : undefined} script={script} t={t}
      // A new guess takes its own team's side, until the player gives it another.
      onChoose={to => { if (noting) change(noting.seat, ({ character: _was, alignment: _side, ...rest }) => (to ? { ...rest, character: to } : rest)) }}
      onClose={() => setNoting(undefined)} />
    <ReminderDrawer seat={noting?.kind === 'reminder' ? target : undefined} script={script} t={t}
      onPlace={key => { if (noting) change(noting.seat, note => ({ ...note, reminders: [...(note.reminders ?? []), key] })) }}
      onClose={() => setNoting(undefined)} />
  </View>
}

// A clock in a view is a reading at the moment it was made: one still running starts from then.
const readingClock = (played: Reading, at: number) => (played.running ? { startedAt: at - played.ms } : { elapsedMs: played.ms })

// The day's discussion timer as the Storyteller's plaque shows it, counting down here from the
// reading the view carried.
const TownTimer = ({ reading, at, t }: { readonly reading: Reading; readonly at: number; readonly t: Translate }) => {
  const deadline = reading.running ? at + reading.ms : undefined
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (deadline === undefined) return
    let wake: ReturnType<typeof setTimeout> | undefined
    const tick = () => {
      const time = Date.now()
      setNow(time)
      const left = deadline - time
      if (left > 0) wake = setTimeout(tick, left % 1000 || 1000)
    }
    tick()
    return () => clearTimeout(wake)
  }, [deadline])
  const remaining = deadline !== undefined ? Math.max(0, deadline - now) : reading.ms
  const time = formatElapsed(Math.ceil(remaining / 1000) * 1000)
  return <View style={styles.timer}>
    <View style={styles.timerReading}>
      <Icon name={deadline === undefined && remaining > 0 ? 'pause' : 'history'} size={14} color={palette.text} />
      <Text accessibilityRole="timer" accessibilityLabel={t('day.timerSummary', { time })} style={[type.text.small, tabular, styles.countdown]}>{time}</Text>
    </View>
    {remaining === 0 ? <Text style={[type.text.small, styles.finished]}>{t('day.timerFinished')}</Text> : null}
  </View>
}

// Where this screen's player sits, which shows them their own token, or only watching.
const SeatChooser = ({ visible, seats, seat, taken, t, onClaim, onWatch, onClose }: {
  readonly visible: boolean
  readonly seats: readonly SeatView[]
  readonly seat: SeatId | undefined
  readonly taken: SeatId | undefined
  readonly t: Translate
  readonly onClaim: (seat: SeatId) => void
  readonly onWatch: () => void
  readonly onClose: () => void
}) => {
  const takenName = seats.find(each => each.id === taken)?.name
  return <Sheet visible={visible} title={t('town.chooseSeat')} onClose={onClose} closeLabel={t('common.close')}>
    <Text style={[type.text.body, { color: palette.ink }]}>{t('town.chooseSeatLead')}</Text>
    {takenName ? <Text role="alert" style={[type.text.small, { color: palette.danger }]}>{t('town.seatTaken', { name: takenName })}</Text> : null}
    <View style={styles.seats}>
      {seats.map(each => <Button key={each.id} label={each.name} onPress={() => onClaim(each.id)} surface="paper"
        variant={each.id === seat ? 'primary' : 'secondary'} />)}
    </View>
    <Button label={t('town.justWatch')} icon="screen" onPress={onWatch} variant="text" surface="paper" />
  </Sheet>
}

// A player's guess at a face-down token, as the Storyteller changes a character: the script's
// characters by team, the guess chosen, and Clear at the foot. Only this screen draws it.
const GuessDrawer = ({ seat, guess, script, t, onChoose, onClose }: {
  readonly seat: SeatView | undefined
  readonly guess: string | undefined
  readonly script: Script | undefined
  readonly t: Translate
  readonly onChoose: (character: string | undefined) => void
  readonly onClose: () => void
}) => {
  const { settings } = useStore()
  const locale = settings.locale
  const [kept, setKept] = useState(seat)
  if (seat && seat !== kept) setKept(seat)
  const shown = seat ?? kept
  const [span, setSpan] = useState<ReturnType<typeof seatSpan>>()
  useOnOpen(seat !== undefined, () => setSpan(seat ? seatSpan(seat.id) : undefined))
  const words = useMemo(() => teamLabels(t), [t])
  const keys = useMemo(() => {
    if (!script) return []
    const text = gameText(locale)
    return characterGroups(script).map(group => ({ key: group.team, label: words[group.team], color: palette.teamOnPaper[group.team],
      keys: group.ids.map(id => ({ id, name: text.role(id).name })) }))
  }, [script, locale, words])
  if (!shown) return null
  const choose = (to: string | undefined) => { onChoose(to); onClose() }
  return <Drawer visible={seat !== undefined} title={t('board.characterFor', { name: shown.name })} onClose={onClose} closeLabel={t('common.close')}
    {...(span ? { avoid: span } : {})}
    {...(guess ? { dock: <View style={styles.clear}><Button variant="text" surface="paper" label={t('board.clearCharacter')} onPress={() => choose(undefined)} /></View> } : {})}>
    <View style={styles.notes}>
      <Text style={[type.text.small, { color: palette.inkMuted }]}>{t('town.guessLead')}</Text>
      <TokenKeys groups={keys} chosen={guess ? [guess] : noKeys} onPress={key => choose(key.id === guess ? undefined : key.id)} />
    </View>
  </Drawer>
}

// A reminder a player puts by a seat, as the Storyteller places one: the script's reminders by
// team, since nobody but the Storyteller knows what is in play. A tap places it and closes; a tap
// on it by the seat takes it back. Only this screen draws it.
const ReminderDrawer = ({ seat, script, t, onPlace, onClose }: {
  readonly seat: SeatView | undefined
  readonly script: Script | undefined
  readonly t: Translate
  readonly onPlace: (reminder: string) => void
  readonly onClose: () => void
}) => {
  const { settings } = useStore()
  const locale = settings.locale
  const [kept, setKept] = useState(seat)
  if (seat && seat !== kept) setKept(seat)
  const shown = seat ?? kept
  const [span, setSpan] = useState<ReturnType<typeof seatSpan>>()
  useOnOpen(seat !== undefined, () => setSpan(seat ? seatSpan(seat.id) : undefined))
  const words = useMemo(() => teamLabels(t), [t])
  const keys = useMemo(() => (script ? scriptReminders(script, locale).map(group => ({ key: group.team, label: words[group.team],
    color: palette.teamOnPaper[group.team], keys: group.entries.map(entry => ({ id: entry.key, name: `${entry.label}, ${entry.characterName}`,
      label: entry.label, character: entry.character })) })) : []), [script, locale, words])
  if (!shown) return null
  return <Drawer visible={seat !== undefined} title={t('board.reminderFor', { name: shown.name })} onClose={onClose} closeLabel={t('common.close')}
    {...(span ? { avoid: span } : {})}>
    <View style={styles.notes}>
      <Text style={[type.text.small, { color: palette.inkMuted }]}>{t('town.remindersLead')}</Text>
      <TokenKeys groups={keys} chosen={noKeys} onPress={key => { onPlace(key.id); onClose() }} render={(key, size, press) =>
        <ReminderChip size={size} discHitArea label={key.label} character={key.character} accessibilityLabel={key.name} onPress={press} />} />
    </View>
  </Drawer>
}

const noKeys: readonly string[] = []

const styles = StyleSheet.create({
  root: { flex: 1 },
  join: { gap: space.md, maxWidth: 420 },
  banner: { position: 'absolute', alignSelf: 'center', zIndex: 3, paddingHorizontal: space.md, paddingVertical: space.xs,
    borderRadius: radius.control, backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted },
  // The Storyteller's toolbar frame.
  toolbar: { flexDirection: 'row', alignItems: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  timer: { borderTopWidth: 1, borderTopColor: boardBlock.borderColor, paddingTop: space.xs, marginTop: space.xs },
  timerReading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  countdown: { color: palette.text, fontSize: 12 },
  finished: { color: palette.parchment, fontSize: 12 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  notes: { gap: space.md },
  clear: { alignItems: 'flex-start' },
})
