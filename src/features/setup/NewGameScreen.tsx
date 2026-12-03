import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { CharacterId, Script, ScriptId } from '../../content'
import { editionAuthor, editions, gameText, scriptAuthor } from '../../content'
import { editionArt } from '../../content/generated/art'
import type { SavedGame } from '../../store'
import { boardOf, useStore } from '../../store'
import { artIds, listed, scriptCharacterCount } from '../../store/scriptSheet'
import { Button } from '../../ui/Button'
import { Enter } from '../../ui/Enter'
import { backOrHome } from '../../ui/homePath'
import { preloadArt } from '../../ui/preloadArt'
import { Screen } from '../../ui/Screen'
import { ScriptListRow, listedLogo, scriptDetails } from '../../ui/ScriptListRow'
import { palette, space, type } from '../../ui/theme'
import { SetupScriptSheet } from './SetupScriptSheet'
import { chosenTokens, fillBag } from './draw'
import { looseEvents, openingEvents, scriptLoose, tableNames, trimBag } from './setup'

// The script sheet's New game names its script in the address, an edition by its id and a saved
// script by its own, and this page then opens on that script's bag. It waits for the store: a
// saved script is only there once the store has loaded, and the first render has to match the
// exported page, which is the list. Play again names the finished game, whose players then
// take the new seats in the order they sat.
export const NewGameScreen = () => {
  const { ready, scripts, games } = useStore()
  const { script: named, from } = useLocalSearchParams<{ script?: string; from?: string }>()
  const preset: Script | undefined = !ready || !named ? undefined
    : editions.some(e => e.id === named) ? named as ScriptId : scripts.find(saved => saved.id === named)?.script
  const source = ready && from ? games.find(game => game.id === from) : undefined
  const players = useMemo(() => source ? boardOf({ game: source, redo: [] }).seats.map(seat => seat.name) : undefined, [source])
  return <NewGame key={preset ? named : ''} {...(preset ? { preset } : {})} {...(players && players.length <= 20 ? { players } : {})} />
}

const NewGame = ({ preset, players }: { readonly preset?: Script; readonly players?: readonly string[] }) => {
  const store = useStore()
  const { t } = store
  const router = useRouter()
  const [script, setScript] = useState(preset)
  const locale = store.settings.locale
  const savedScripts = store.scripts
  const games = store.games
  const art = useMemo(() => (script ? [script] : [
    ...editions.map(e => e.id as ScriptId), ...savedScripts.map(s => s.script),
  ]).flatMap(s => artIds(s, locale)), [script, savedScripts, locale])
  useEffect(() => preloadArt(art), [art])
  // A group usually meets at the same size, so the last table is the best guess for this one.
  const lastTable = useMemo(() => {
    const latest = games.reduce<SavedGame | undefined>((a, g) => !a || g.createdAt > a.createdAt ? g : a, undefined)
    const seats = latest ? boardOf({ game: latest, redo: [] }).seats.length : 0
    return seats >= 1 && seats <= 20 ? seats : 7
  }, [games])
  const [chosenCount, setCount] = useState<number>()
  const count = chosenCount ?? (players?.length || lastTable)
  // A script's Fabled and Loric are its rules, so they start selected for the board.
  const [bag, setBag] = useState<readonly CharacterId[]>(() => preset ? scriptLoose(listed(preset, locale)) : [])
  const [shows, setShows] = useState<ReadonlyMap<CharacterId, CharacterId>>(new Map())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const opening = useRef(false)
  const text = gameText(store.settings.locale)
  // Back from a script chosen here returns to the list; from one the script sheet named, to that sheet.
  const back = () => { if (script && !preset) { setScript(undefined); setBag([]); setShows(new Map()); setError(false) } else backOrHome(router, locale) }
  const show = (character: CharacterId, shown: CharacterId | undefined) => setShows(current => {
    const next = new Map(current)
    if (shown) next.set(character, shown)
    else next.delete(character)
    return next
  })
  const choose = (next: Script) => { setScript(next); setBag(scriptLoose(listed(next, locale))) }
  const open = async () => {
    if (!script || opening.current) return
    opening.current = true
    setBusy(true); setError(false)
    try {
      const seats = openingEvents(tableNames(players ?? [], count, n => t('setup.defaultSeat', { n })))
      // The tokens wait in the bag, so the board opens empty on the setup window that deals them.
      const draw = fillBag(bag, listed(script, locale), Math.random, [], chosenTokens(shows))
      const id = await store.create(script, { payloads: [...seats, ...looseEvents(bag)], ...(draw ? { draw } : {}) })
      router.replace({ pathname: '/game/[id]', params: { id, ...(draw ? { setup: '1' } : {}) } })
    } catch { setError(true) } finally { opening.current = false; setBusy(false) }
  }
  if (script) return <Screen title={t('setup.newGame')} onBack={back} backLabel={t('common.back')} surface="paper" scroll={false}>
    <Enter>
      <SetupScriptSheet script={script} count={count} bag={bag} shows={shows} busy={busy} error={error}
        onCount={next => { setCount(next); setBag(trimBag(bag, next)) }} onBag={setBag} onShow={show} onCreate={() => void open()} />
    </Enter>
  </Screen>
  return <Screen title={t('setup.scriptStep')} onBack={back} backLabel={t('common.back')}>
    <Enter style={styles.sections}>
      <Text accessibilityRole="header" aria-level={2} style={[type.text.strong, { color: palette.muted }]}>{t('scripts.editions')}</Text>
      <View style={styles.list}>
        {editions.map(e => <ScriptListRow key={e.id} name={text.edition(e.id).name} logo={editionArt[e.id]}
          {...scriptDetails(editionAuthor, t('scripts.charactersCount', { count: scriptCharacterCount(e.id as ScriptId) }))}
          accessibilityLabel={text.edition(e.id).name} onPress={() => choose(e.id as ScriptId)} />)}
      </View>
      <Text accessibilityRole="header" aria-level={2} style={[type.text.strong, styles.label, { color: palette.muted }]}>{t('scripts.yourScripts')}</Text>
      {store.scripts.length > 0 ? <View style={styles.list}>
        {store.scripts.map(saved => <ScriptListRow key={saved.id} name={saved.script.name} logo={listedLogo(saved.script)}
          {...scriptDetails(scriptAuthor(saved.script), t('scripts.charactersCount', { count: scriptCharacterCount(saved.script) }))}
          accessibilityLabel={saved.script.name} onPress={() => choose(saved.script)} />)}
      </View> : null}
      {/* A script that is not here yet arrives through the library's import, whose sheet starts the game. */}
      <Button label={t('scripts.import')} icon="script" onPress={() => router.push({ pathname: '/scripts', params: { import: '1' } })} />
    </Enter>
  </Screen>
}

const styles = StyleSheet.create({
  // The library's spacing, so the same list reads the same in both places.
  sections: { flex: 0, gap: space.lg },
  list: { gap: space.md },
  label: { marginTop: space.md },
})
