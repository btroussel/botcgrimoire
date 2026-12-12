import { useFocusEffect, useIsFocused, useRouter } from 'expo-router'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Text } from 'react-native'

import type { SavedGame } from '../../store'
import { useStore } from '../../store'
import { backOrHome } from '../../ui/homePath'
import { pickTextFile } from '../../store/browser'
import type { GameRow } from '../../store/gameSummary'
import { Button } from '../../ui/Button'
import { Empty } from '../../ui/Empty'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { Screen } from '../../ui/Screen'
import { SectionTitle } from '../../ui/Section'
import { palette, type } from '../../ui/theme'
import { gamePath, GameHistoryRow, rowId } from './GameHistoryRow'
import { gameMatches, searchableGames } from './historyFilters'
import { HistoryStyles } from './HistoryStyles'
import { useLaunch } from './useLaunch'

interface Group {
  readonly label: string
  readonly rows: { readonly game: SavedGame; readonly row: GameRow }[]
}

export const GameHistoryScreen = () => {
  const store = useStore()
  const router = useRouter()
  const focused = useIsFocused()
  const reduced = useReducedMotion()
  const { settings, t } = store
  const [query, setQuery] = useState('')
  const searchId = useId()
  const search = useRef<HTMLInputElement>(null)

  // The row to bring into view once it exists: the game just imported.
  const reveal = useRef<string>(undefined)
  // The game whose page was opened from here, so coming back lands on its row.
  const opened = useRef<string>(undefined)
  const [importing, setImporting] = useState(false)
  const [importFailed, setImportFailed] = useState(false)
  const { launch, openingId, failedId } = useLaunch()

  // The games still running come first, since one of them is the one to resume. The rest are
  // filed under the month they were played, so a row carries the day and its heading the year.
  // While the list sits behind the live board, freeze its input instead of re-reducing logs.
  const [shownGames, setShownGames] = useState(store.games)
  if (focused && shownGames !== store.games) setShownGames(store.games)
  const entries = useMemo(() => searchableGames(shownGames, settings.locale, t), [shownGames, t, settings.locale])
  const { groups, count } = useMemo(() => {
    const rows = entries.filter(gameMatches(query))
    const running = rows.filter(({ row }) => !row.over)
    const finished = rows.filter(({ row }) => row.over).sort((a, b) => b.game.createdAt - a.game.createdAt)
    const out: Group[] = running.length > 0 ? [{ label: t('history.inProgress'), rows: running }] : []
    let month: Group | undefined
    for (const entry of finished) {
      if (month?.label !== entry.row.month) {
        month = { label: entry.row.month, rows: [] }
        out.push(month)
      }
      month.rows.push(entry)
    }
    return { groups: out, count: rows.length }
  }, [entries, query, t])

  useEffect(() => {
    const row = reveal.current && document.getElementById(rowId(reveal.current))
    if (!row) return
    row.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
    reveal.current = undefined
  })

  // Back from a game's page puts keyboard focus on the row it was opened from.
  useFocusEffect(useCallback(() => {
    const id = opened.current
    opened.current = undefined
    if (id) document.getElementById(rowId(id))?.querySelector('a')?.focus({ preventScroll: true })
  }, []))

  const importGame = async () => {
    setImportFailed(false)
    try {
      const text = await pickTextFile()
      if (text === undefined) return
      setImporting(true)
      reveal.current = await store.importGame(text)
      setQuery('')
    } catch { setImportFailed(true) } finally { setImporting(false) }
  }

  const open = useCallback((id: SavedGame['id']) => {
    opened.current = id
    router.push(gamePath(id))
  }, [router])

  const hasGames = entries.length > 0
  const importButton = (
    <Button label={t('history.import')} accessibilityLabel={t('history.importGame')} variant="text"
      disabled={!store.ready || importing} onPress={() => void importGame()} />
  )

  return (
    <Screen surface="village" title={t('common.history')} onBack={() => backOrHome(router, settings.locale)} backLabel={t('common.back')}
      right={importButton}>
      <HistoryStyles />
      {store.ready && hasGames ? (
        <div className="history-search">
          <div className="history-search-label">
            <label htmlFor={searchId}>{t('history.searchGames')}</label>
            <span role="status">{count ? t('history.savedGames', { count }) : t('history.noGamesFound')}</span>
          </div>
          <div className="history-search-field">
            <Icon name="search" size={20} color={palette.inkMuted} />
            <input id={searchId} ref={search} type="search" value={query} autoComplete="off" spellCheck={false}
              onChange={event => setQuery(event.target.value)} />
            {query ? (
              <button type="button" className="history-clear" aria-label={t('scripts.clearSearch')} title={t('scripts.clearSearch')}
                onClick={() => { setQuery(''); search.current?.focus() }}>
                <Icon name="close" size={20} color={palette.wine} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {importFailed ? <Text accessibilityRole="alert" style={[type.text.body, { color: palette.danger }]}>{t('history.importFailed')}</Text> : null}
      {store.ready ? hasGames ? (
        <div className="history-list">
          {groups.map((group) => (
            <section key={group.label} className="history-group" aria-label={group.label}>
              <SectionTitle label={group.label} />
              <ul className="history-rows">
                {group.rows.map(({ game, row }) => (
                  <GameHistoryRow key={game.id} game={game} row={row} t={t}
                    busy={openingId === game.id} failed={failedId === game.id}
                    onOpen={open} onLaunch={launch} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : <Empty icon="history" message={t('common.noGames')} actionLabel={t('common.newGame')} onAction={() => router.push('/new')} /> : null}
    </Screen>
  )
}
