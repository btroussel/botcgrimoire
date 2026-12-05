// A shared town followed from another screen (docs/app.md, The shared town): a television, a
// laptop, or a player's phone over a video call. It draws only what the relay hands on, the
// town as the table may see it and, for a screen that holds a seat, that player's own token.
// What a player writes here, a note or the character they think a seat is, stays on this device
// and is never sent: the Storyteller's board and every other screen are left as they were.
import { useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Script, Translate } from '../../content'
import { asCharacterId, editionAuthor, gameText, isCustom, scriptAuthor, scriptLogo, scriptRules } from '../../content'
import { editionArt } from '../../content/generated/art'
import type { SeatId } from '../../engine'
import { useStore } from '../../store'
import { countTable, djinnText, isTeensyville, jinxesAmong, listed, nightOrders, sheetGroups, sheetLabels, teamCounts, teamLabels, unknownNotice } from '../../store/scriptSheet'
import type { SeatNote, SeatNotes, TownConnection, TownStatus } from '../../store/town'
import { connectTown, deviceKey, readHeldSeat, readSeatNotes, writeHeldSeat, writeSeatNotes } from '../../store/town'
import type { ViewerMessage } from '../../store/townProtocol'
import { isTownCode, normalizeTownCode, townCodeLength } from '../../store/townProtocol'
import { usePhone } from '../../ui/breakpoint'
import { Button } from '../../ui/Button'
import { Drawer } from '../../ui/Drawer'
import { EdgeButton } from '../../ui/EdgeButton'
import { formatElapsed } from '../../ui/elapsed'
import { Field } from '../../ui/Field'
import { backOrHome, homePath } from '../../ui/homePath'
import { Icon } from '../../ui/icons'
import { Screen } from '../../ui/Screen'
import { ScriptSheet } from '../../ui/ScriptSheet'
import { Sheet } from '../../ui/Sheet'
import { TokenKeys } from '../../ui/TokenKeys'
import { boardBlock, gutter, hairline, layout, palette, radius, shadows, space, tabular, touch, type } from '../../ui/theme'
import { PageVelvet } from '../../ui/Velvet'
import type { SeatView } from './board'
import { characterGroups } from './seat'
import type { Reading, TownView } from './town'
import { receivedScript, receivedView, withNotes, withOwnToken } from './town'
import { TownBoard, TownMessage, townMessageText } from './TownBoard'

// The bar of controls at the foot of a followed town.
const barHeight = touch + 2 * space.xxs
const noteLength = 80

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
  const [noting, setNoting] = useState<SeatId>()
  const [choosing, setChoosing] = useState(false)
  const [reading, setReading] = useState(false)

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
  const name = useCallback((id: string) => text.role(asCharacterId(id)).name, [text])
  // Names in this screen's language: the Storyteller's device may be set to another.
  const localized = useCallback((each: SeatView): SeatView => (each.character ? { ...each, characterName: name(each.character) } : each), [name])
  const own = town.own
  const seats = useMemo(() => {
    if (!received) return undefined
    return withNotes(withOwnToken(received.view.seats.map(localized), own ? localized(own) : undefined), notes, seat, name)
  }, [received, own, notes, seat, localized, name])
  const view = useMemo(() => (received && seats ? { ...received.view, seats } : undefined), [received, seats])
  const lit = useMemo(() => (seat ? [seat] : []), [seat])

  const save = useCallback((id: SeatId, note: SeatNote) => {
    setNotes(before => {
      const { [id]: _old, ...rest } = before
      const text = note.text ?? ''
      const next = note.character || text ? { ...rest, [id]: { ...(note.character ? { character: note.character } : {}), ...(text ? { text } : {}) } } : rest
      writeSeatNotes(code, next)
      return next
    })
  }, [code])

  const another = () => router.setParams({ code: undefined })
  if (town.ended) return <TownMessage>
    <Text style={townMessageText}>{t(town.ended === 'unknown' ? 'town.unknown' : 'town.closed')}</Text>
    <Button label={t('town.otherCode')} onPress={another} />
    <Button label={t('common.home')} icon="home" onPress={() => router.replace(homePath(locale))} variant="text" />
  </TownMessage>
  if (!received || !view) return <TownMessage>
    <Text style={townMessageText}>{t(town.status === 'offline' ? 'town.offline' : 'town.connecting')}</Text>
  </TownMessage>

  if (reading && script) return <PlayerScript script={script} t={t} onBack={() => setReading(false)} />

  const original = received.view.seats.find(each => each.id === noting)
  const held = received.view.seats.find(each => each.id === seat)
  const clock = readingClock(received.view.played, received.at)
  const timer = received.view.timer ? <TownTimer reading={received.view.timer} at={received.at} t={t} /> : undefined
  return <View style={styles.root}>
    <TownBoard view={view} t={t} lit={lit} onTapSeat={setNoting} foot={barHeight + space.sm} clock={clock} {...(timer ? { timer } : {})} />
    {town.status !== 'open' ? <View pointerEvents="none" style={[styles.banner, { top: insets.top + space.sm }]}>
      <Text role="status" aria-live="polite" style={[type.text.small, { color: palette.text }]}>{t(town.status === 'offline' ? 'town.offline' : 'town.connecting')}</Text>
    </View> : null}
    <View style={[styles.bar, { bottom: insets.bottom + space.sm }]}>
      <EdgeButton icon="home" label={t('common.home')} onPress={() => router.replace(homePath(locale))} />
      <EdgeButton label={held ? t('town.you', { name: held.name }) : t('town.chooseSeat')} onPress={() => setChoosing(true)} expanded={choosing} />
      <EdgeButton icon="script" label={t('town.script')} onPress={() => setReading(true)} disabled={!script} />
    </View>
    <SeatChooser visible={choosing} seats={received.view.seats} seat={seat} taken={town.taken} t={t}
      onClaim={town.claim} onWatch={() => { town.watch(); setChoosing(false) }} onClose={() => setChoosing(false)} />
    <NotesDrawer seat={original} note={noting ? notes[noting] : undefined} mine={noting !== undefined && noting === seat} script={script} t={t}
      onSave={note => { if (noting) save(noting, note) }} onClose={() => setNoting(undefined)} />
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

// A player's own notes on one seat: a few words, and for a token they cannot see, the character
// they think it is, drawn in grey on their own screen alone.
const NotesDrawer = ({ seat, note, mine, script, t, onSave, onClose }: {
  readonly seat: SeatView | undefined
  readonly note: SeatNote | undefined
  readonly mine: boolean
  readonly script: Script | undefined
  readonly t: Translate
  readonly onSave: (note: SeatNote) => void
  readonly onClose: () => void
}) => {
  const { settings } = useStore()
  const [kept, setKept] = useState(seat)
  if (seat && seat !== kept) setKept(seat)
  const shown = seat ?? kept
  const words = useMemo(() => teamLabels(t), [t])
  const keys = useMemo(() => {
    if (!script) return []
    const text = gameText(settings.locale)
    return characterGroups(script).map(group => ({ key: group.team, label: words[group.team], color: palette.teamOnPaper[group.team],
      keys: group.ids.map(id => ({ id, name: text.role(id).name })) }))
  }, [script, settings.locale, words])
  if (!shown) return null
  const guessing = !mine && shown.faceDown === true && keys.length > 0
  const pick = (id: string) => {
    const { character: _was, ...rest } = note ?? {}
    onSave(note?.character === id ? rest : { ...rest, character: id })
    onClose()
  }
  const blank = !note?.character && !note?.text
  return <Drawer visible={seat !== undefined} title={t('town.notesFor', { name: shown.name })} onClose={onClose} closeLabel={t('common.close')}
    {...(!blank ? { dock: <View style={styles.clear}><Button variant="text" surface="paper" label={t('town.clearNotes')} onPress={() => { onSave({}); onClose() }} /></View> } : {})}>
    <View style={styles.notes}>
      <Field label={t('town.noteLabel')} value={note?.text ?? ''} onChange={text => onSave({ ...note, text })} maxLength={noteLength} />
      {guessing ? <>
        <Text style={[type.text.small, { color: palette.inkMuted }]}>{t('town.guessLead')}</Text>
        <TokenKeys groups={keys} chosen={note?.character ? [note.character] : []} onPress={key => pick(key.id)} />
      </> : null}
    </View>
  </Drawer>
}

// The script on parchment, as the Scripts screen reads it, for a player to check a character.
const PlayerScript = ({ script, t, onBack }: { readonly script: Script; readonly t: Translate; readonly onBack: () => void }) => {
  const { settings } = useStore()
  const locale = settings.locale
  const insets = useSafeAreaInsets()
  const pad = usePhone() ? gutter.phone : gutter.tablet
  const list = useMemo(() => listed(script, locale), [script, locale])
  const labels = useMemo(() => ({
    teams: teamLabels(t),
    counts: countTable({ townsfolk: t('scripts.townsfolk'), outsiders: t('scripts.outsiders'), minions: t('scripts.minions'), demon: t('scripts.demon') }),
    sheet: sheetLabels(t),
  }), [t])
  const teams = useMemo(() => sheetGroups(list, labels.teams), [list, labels])
  const jinxes = useMemo(() => jinxesAmong(list, locale), [list, locale])
  const orders = useMemo(() => nightOrders(script, list, locale, kind => t(`scripts.${kind}`)), [script, list, locale, t])
  const unknown = useMemo(() => unknownNotice(script, t), [script, t])
  const author = isCustom(script) ? scriptAuthor(script) : editionAuthor
  const ownLogo = scriptLogo(script)
  const logo = ownLogo ? { uri: ownLogo } : editionArt[isCustom(script) ? 'custom' : script]
  return (
    <View style={[styles.root, { padding: pad, paddingTop: insets.top + pad }]}>
      <PageVelvet />
      <View style={[styles.paper, { backgroundColor: palette.parchment }]}>
        <ScriptSheet mode="read" teensyville={isTeensyville(teamCounts(list))}
          title={isCustom(script) ? script.name : gameText(locale).edition(script).name}
          {...(author ? { author: t('scripts.byAuthor', { author }) } : {})}
          {...(logo !== undefined ? { logo } : {})}
          teams={teams} jinxes={jinxes} djinn={djinnText(locale)} rules={scriptRules(script)}
          {...(unknown ? { notice: unknown } : {})}
          counts={labels.counts} nightOrders={orders} labels={labels.sheet}
          onBack={onBack} backLabel={t('town.backToTown')} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  join: { gap: space.md, maxWidth: 420 },
  banner: { position: 'absolute', alignSelf: 'center', zIndex: 3, paddingHorizontal: space.md, paddingVertical: space.xs,
    borderRadius: radius.control, backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted },
  bar: { position: 'absolute', alignSelf: 'center', zIndex: 3, height: barHeight, flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingHorizontal: space.xs, borderRadius: radius.control, backgroundColor: palette.ink, borderWidth: hairline,
    borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  timer: { borderTopWidth: 1, borderTopColor: boardBlock.borderColor, paddingTop: space.xs, marginTop: space.xs },
  timerReading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  countdown: { color: palette.text, fontSize: 12 },
  finished: { color: palette.parchment, fontSize: 12 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  notes: { gap: space.md },
  clear: { alignItems: 'flex-start' },
  paper: { flex: 1, width: '100%', maxWidth: layout.contentMax, alignSelf: 'center', borderRadius: radius.tile, overflow: 'hidden' },
})
