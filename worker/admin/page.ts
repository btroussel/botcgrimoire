// The admin page: one document the Worker builds, with its style and script inline and nothing
// fetched but /api/admin/stats on the same origin. No framework and no library: the cards are
// elements made one by one, and every value from the API is written as text, never as markup,
// since an error's message and a character id come from devices and anyone can send one.
//
// The nonce changes with each response, so the policy lets this page's own style and script run
// and nothing else.
export const pageHeaders = (nonce: string): Record<string, string> => ({
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src 'nonce-${nonce}'`,
    "connect-src 'self'",
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
})

const style = `
:root {
  color-scheme: light dark;
  --bg: #f4f1ec; --card: #ffffff; --text: #191919; --muted: #666159; --line: #e6e2db;
  --accent: #257de0; --accent-soft: #a9cbf3; --track: #eef2f7; --error: #c8322b; --error-soft: #fbe3e1;
  --note: #fff7d6; --note-line: #e8d78c; --note-text: #5c4d00;
  --head: #3b1418; --head-text: #f3e6d0;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #161412; --card: #221f1c; --text: #ece7df; --muted: #a59d92; --line: #36312c;
    --accent: #5a9ff0; --accent-soft: #2f5684; --track: #2b2a2a; --error: #ff7a70; --error-soft: #4a201d;
    --note: #2d2814; --note-line: #4d4420; --note-text: #e6d79a;
    --head: #2a0e11;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 16px 28px; background: var(--head); color: var(--head-text); }
header h1 { font: 600 20px Georgia, "Times New Roman", serif; margin: 0; flex: 1 1 auto; }
.controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.pill, select { font: inherit; font-size: 13px; color: var(--head-text); background: transparent; border: 1px solid rgba(243, 230, 208, 0.45); border-radius: 999px; padding: 5px 12px; cursor: pointer; }
.pill[aria-pressed="true"] { background: var(--head-text); color: var(--head); border-color: var(--head-text); }
select option { color: #191919; background: #ffffff; }
.real { flex: 1 1 100%; font-size: 13px; }
.real .show { margin-left: 12px; }
.pill:focus-visible, select:focus-visible { outline: 2px solid var(--head-text); outline-offset: 2px; }
.banner { margin: 0; padding: 7px 28px; font-size: 12.5px; background: var(--note); border-bottom: 1px solid var(--note-line); color: var(--note-text); }
.banner { font-weight: 600; font-size: 13.5px; }
.banner.failed { background: var(--error-soft); color: var(--error); border-color: transparent; }
main { padding: 20px 28px 8px; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }
.card { background: var(--card); border-radius: 12px; padding: 16px 18px; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.07); grid-column: span 4; min-width: 0; }
.card h2 { font-size: 12.5px; font-weight: 600; margin: 0 0 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
.card h2 small { text-transform: none; letter-spacing: 0; font-weight: 400; }
.card h3 { font-size: 12.5px; font-weight: 600; margin: 14px 0 4px; color: var(--muted); }
.card h3:first-child { margin-top: 0; }
.tile { grid-column: span 2; }
.tile .v { font-size: 28px; font-weight: 600; margin: 0; font-variant-numeric: tabular-nums; }
.tile .v.bad { color: var(--error); }
.tile .d { font-size: 12px; color: var(--muted); margin: 2px 0 0; }
.w6 { grid-column: span 6; } .w8 { grid-column: span 8; } .w12 { grid-column: span 12; }
.split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 24px; }
.split3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 24px; }
.split3 h3 { margin-top: 0; }
.cols { display: flex; align-items: flex-end; gap: 2px; height: 140px; border-bottom: 1px solid var(--line); }
.cols.small { height: 70px; }
.col { flex: 1 1 0; height: 100%; display: flex; align-items: flex-end; min-width: 1px; }
.col > div { width: 100%; background: var(--accent); border-radius: 3px 3px 0 0; min-height: 1px; }
.cols.second .col > div { background: var(--accent-soft); }
.axis { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); margin-top: 4px; }
.peak { font-size: 11px; color: var(--muted); margin: 0 0 4px; font-variant-numeric: tabular-nums; }
.hint { font-size: 12px; color: var(--muted); margin: 10px 0 0; }
.row { display: grid; grid-template-columns: minmax(0, 9fr) minmax(0, 10fr) 56px; align-items: center; gap: 8px; margin: 4px 0; font-size: 13px; }
.row > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.track { height: 10px; background: var(--track); border-radius: 0 4px 4px 0; }
.bar { height: 10px; background: var(--accent); border-radius: 0 4px 4px 0; }
.num, td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
.num { color: var(--muted); }
.table { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
td, th { padding: 6px 6px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
th { color: var(--muted); font-weight: 500; }
td.code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; overflow-wrap: anywhere; }
td.message { overflow-wrap: anywhere; min-width: 14em; }
.tag { display: inline-block; font-size: 11px; padding: 1px 6px; border-radius: 6px; background: var(--error-soft); color: var(--error); margin-left: 4px; }
.empty { color: var(--muted); margin: 6px 0; }
.error { color: var(--error); margin: 6px 0; overflow-wrap: anywhere; }
.figures { display: flex; flex-wrap: wrap; gap: 8px 28px; margin-bottom: 8px; }
.figures p { margin: 0; color: var(--muted); font-size: 12px; }
.figures strong { display: block; color: var(--text); font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
summary { cursor: pointer; color: var(--muted); margin-bottom: 6px; }
summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
footer { padding: 4px 28px 24px; font-size: 12px; color: var(--muted); }
@media (max-width: 1199px) { .tile { grid-column: span 4; } }
@media (max-width: 999px) { .card { grid-column: span 6; } .w8, .w12 { grid-column: span 12; } .tile { grid-column: span 4; } }
@media (max-width: 699px) {
  header, .banner { padding-left: 16px; padding-right: 16px; }
  main { padding: 16px; gap: 12px; }
  summary { cursor: pointer; color: var(--muted); margin-bottom: 6px; }
summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
footer { padding: 4px 16px 20px; }
  .card, .w6, .w8 { grid-column: span 12; }
  .tile { grid-column: span 6; }
  .split, .split3 { grid-template-columns: minmax(0, 1fr); }
  .split3 h3 { margin-top: 14px; }
}
`

// The page's script. It reads the range and language from the address, fetches the overview and
// draws each card, an error in a card's own place when its query failed.
const script = `
'use strict'
const ranges = [7, 28, 90]
const localePattern = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/
// The counters the headline tiles read. A name the app does not count yet shows as not counted.
const tileCounters = { towns: 'town.share', joined: 'town.joined', linksMade: 'scripts.linkMade', linksOpened: 'scripts.linkOpened' }
// Nicer names for the counters that exist now; any other counter shows its own name.
const counterLabels = {
  'app.open': 'App opened, first time that day', 'app.visit': 'App loaded', 'app.install': 'App installed', 'app.update': 'New build first run',
  'game.play': 'Game board opened', 'game.night': 'Night started', 'game.day': 'Day started', 'game.undo': 'Undo', 'game.redo': 'Redo',
  'setup.create': 'Game created', 'setup.bag': 'Game created with a bag', 'setup.playAgain': 'Play again', 'setup.fillBag': 'Bag filled again',
  'setup.dealRandom': 'Bag dealt at random', 'setup.draw': "Players' draw", 'setup.discovery': "Players' discovery",
  'board.kill': 'Player marked dead', 'board.revive': 'Player revived', 'board.reminder': 'Reminder placed', 'board.note': 'Note written',
  'board.bluffs': 'Bluffs chosen', 'board.character': 'Character set by hand', 'board.alignment': 'Alignment changed',
  'board.shown': 'Believed character set', 'board.addSeat': 'Seat added', 'board.removeSeat': 'Seat removed', 'board.rename': 'Seat renamed',
  'board.arrange': 'Seats arranged', 'board.ghostVote': 'Ghost vote from the seat', 'board.loose': 'Fabled or Loric added or removed',
  'board.grant': 'Ability granted', 'board.longPress': 'Long press on a token', 'board.showCard': 'Blank card shown',
  'board.card': 'Official card shown', 'board.bluffsWindow': 'Bluffs window', 'board.nightOrder': 'Night order',
  'board.scriptSheet': 'Script beside the board', 'board.history': 'Game history window',
  'day.sheet': 'Day window', 'day.nominate': 'Nomination', 'day.exileCall': 'Exile called', 'day.vote': 'Hand raised or lowered',
  'day.voteTotal': 'Vote count confirmed', 'day.cancelNomination': 'Nomination taken back', 'day.block': 'Block changed from the seat',
  'day.execute': 'Execution', 'day.exile': 'Exile', 'day.timer': 'Day timer', 'day.timerAdjust': 'Day timer adjusted',
  'end.reveal': 'Tokens revealed after the end', 'town.share': 'Town shared', 'town.joined': 'Shared town joined by another screen', 'town.stop': 'Shared town stopped',
  'town.spectator': 'Spectator window', 'history.open': 'Saved game opened', 'history.replay': 'Replay',
  'town.join': 'Town code entered', 'town.follow': 'Shared town followed', 'town.seat': 'Seat taken on a follower',
  'town.watch': 'Watch only on a follower', 'town.showCard': 'Card shown on a follower',
  'scripts.create': 'Custom script created', 'scripts.edit': 'Custom script edited', 'scripts.delete': 'Custom script deleted',
  'scripts.characterSave': 'Homebrew character saved', 'scripts.characterDelete': 'Homebrew character deleted',
  'scripts.importFile': 'Script from a file', 'scripts.importLink': 'Script from a pasted link', 'scripts.importQr': 'Script from a QR code',
  'scripts.linkOpened': 'Script link opened', 'scripts.linkMade': 'Script link made', 'scripts.export': 'Script saved as a file',
  'scripts.print': 'Script printed', 'history.import': 'Game file imported', 'history.delete': 'Saved game deleted',
  'home.news': "What's new", 'home.about': 'About', 'settings.language': 'Language changed', 'settings.colour': 'Grimoire style changed',
  'settings.feedbackMail': 'Feedback mail', 'settings.feedbackCopy': 'Contact address copied', 'settings.feedbackGithub': 'GitHub bug form',
  'settings.shop': 'Physical Grimoire link', 'settings.tip': 'Tip link',
}
const scriptLabels = { tb: 'Trouble Brewing', bmr: 'Bad Moon Rising', snv: 'Sects and Violets', custom: 'Custom scripts' }
const winnerLabels = { good: 'Good', evil: 'Evil', none: 'No winner recorded' }
const plain = { phone: 'Phone', tablet: 'Tablet', computer: 'Computer', installed: 'Installed app', tab: 'Browser tab',
  chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox', edge: 'Edge', samsung: 'Samsung Internet', other: 'Other',
  ios: 'iOS', android: 'Android', windows: 'Windows', macos: 'macOS', linux: 'Linux', chromeos: 'ChromeOS' }

const numbers = new Intl.NumberFormat('en-US')
const count = (n) => numbers.format(Math.round(n))
const share = (part, whole) => whole > 0 ? Math.round((part / whole) * 100) + '%' : '0%'
const size = (n) => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n >= 1e3 ? Math.round(n / 1e3) + ' kB' : count(n) + ' B'
const dayLabel = (day) => {
  const date = new Date(day + 'T00:00:00Z')
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
const range = (key) => key.replace('-', ' to ')
const named = (type, code, fallback) => {
  try { return new Intl.DisplayNames([type === 'language' ? code : 'en'], { type }).of(code) || fallback } catch { return fallback }
}
const languageLabel = (tag) => {
  const name = named('language', tag, tag)
  return name === tag ? tag : name.charAt(0).toLocaleUpperCase(tag) + name.slice(1) + ' (' + tag + ')'
}
const countryLabel = (code) => code === 'XX' ? 'Unknown' : code === 'T1' ? 'Tor' : named('region', code, code)
const counterLabel = (name) => Object.prototype.hasOwnProperty.call(counterLabels, name) ? counterLabels[name] : name
const label = (table) => (key) => Object.prototype.hasOwnProperty.call(table, key) ? table[key] : key

const el = (tag, className, text) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = String(text)
  return node
}
const body = (id) => { const node = document.querySelector('#' + id + ' .body'); node.replaceChildren(); return node }
const empty = (into) => into.append(el('p', 'empty', 'No data yet'))

// A card's section, or its error in the card's place.
const fill = (id, section, draw) => {
  const into = body(id)
  if (!section) return empty(into)
  if (section.error !== undefined) return into.append(el('p', 'error', 'Could not load: ' + section.error))
  draw(into, section)
}

const bars = (into, rows, shown) => {
  const most = Math.max(0, ...rows.map((row) => row.n))
  if (rows.length === 0 || most === 0) return empty(into)
  for (const row of rows) {
    const line = el('div', 'row')
    const track = el('div', 'track')
    const bar = el('div', 'bar')
    bar.style.width = (row.n / most) * 100 + '%'
    track.append(bar)
    line.append(el('span', '', row.label), track, el('span', 'num', shown ? shown(row) : count(row.n)))
    line.title = row.label + ': ' + count(row.n)
    into.append(line)
  }
}
const sharesOf = (list, name) => {
  const total = list.reduce((all, row) => all + row.n, 0)
  return list.map((row) => ({ label: name(row.key), n: row.n, total }))
}
const shareBars = (into, list, name) => bars(into, sharesOf(list, name), (row) => share(row.n, row.total))

const table = (into, heads, rows) => {
  if (rows.length === 0) return empty(into)
  const wrap = el('div', 'table')
  const grid = el('table')
  const top = el('tr')
  for (const [text, kind] of heads) top.append(el('th', kind === 'n' ? 'n' : '', text))
  grid.append(top)
  for (const row of rows) {
    const line = el('tr')
    row.forEach((cell, i) => {
      const kind = heads[i][1]
      const td = el('td', kind || '')
      if (cell instanceof Node) td.append(cell)
      else td.textContent = kind === 'n' ? count(cell) : String(cell)
      line.append(td)
    })
    grid.append(line)
  }
  wrap.append(grid)
  into.append(wrap)
}

const columns = (into, days, value, className, name) => {
  const most = Math.max(0, ...days.map(value))
  into.append(el('p', 'peak', name + ', highest ' + count(most)))
  const chart = el('div', 'cols ' + className)
  chart.setAttribute('role', 'img')
  chart.setAttribute('aria-label', name + ': ' + days.map((day) => dayLabel(day.day) + ' ' + count(value(day))).join(', '))
  for (const day of days) {
    const col = el('div', 'col')
    const bar = el('div')
    bar.style.height = most > 0 ? (value(day) / most) * 100 + '%' : '0'
    col.title = dayLabel(day.day) + ': ' + count(value(day))
    col.append(bar)
    chart.append(col)
  }
  into.append(chart)
  const axis = el('div', 'axis')
  const marks = Math.min(5, days.length)
  for (let i = 0; i < marks; i++) axis.append(el('span', '', dayLabel(days[Math.round((i * (days.length - 1)) / Math.max(1, marks - 1))].day)))
  into.append(axis)
}

const tile = (id, value, detail, bad) => {
  const card = document.getElementById(id)
  const v = card.querySelector('.v')
  const d = card.querySelector('.d')
  v.textContent = value
  v.className = 'v' + (bad ? ' bad' : '')
  d.replaceChildren(...detail)
}
const change = (now, before, days) => {
  if (before === null || before === undefined || before === 0) return ''
  const moved = Math.round(((now - before) / before) * 100)
  return (moved >= 0 ? '\\u25B2 ' : '\\u25BC ') + Math.abs(moved) + '% vs previous ' + days + ' days'
}

// What makes a game a real one, not a try-out: the least of each fact the app describes a game
// with. Decided here, on the page, over every game the app described, ended or left, so a
// threshold can change without a count being lost. A range counts by its lower bound, and the
// names typed by their place among none, some, most and all. A game described before the app sent
// a fact has it empty, which is the least.
const namedOrder = ['none', 'some', 'most', 'all']
const namedLabels = ['Any names', 'Some names', 'Most names', 'All names']
const thresholds = [
  ['seats', 'min-seats', 5, (n) => n + '+ players', 'Any table'],
  ['nights', 'min-nights', 2, (n) => 'Night ' + n + '+', 'Any night'],
  ['minutes', 'min-minutes', 15, (n) => n + '+ min', 'Any length'],
  ['named', 'min-named', 0, (n) => namedLabels[n], 'Any names'],
  ['actions', 'min-actions', 0, (n) => n + '+ actions', 'Any actions'],
  ['deaths', 'min-deaths', 0, (n) => n + '+ dead', 'Any deaths'],
]
const low = (key, field) => field === 'named' ? Math.max(0, namedOrder.indexOf(key)) : parseInt(key, 10) || 0
const state = { days: 28, locale: '', languages: [], real: Object.fromEntries(thresholds.map(([field, , usual]) => [field, usual])), games: 'real', stats: null }
{
  const params = new URLSearchParams(location.search)
  const days = Number(params.get('days'))
  if (ranges.includes(days)) state.days = days
  const locale = params.get('locale') || ''
  if (localePattern.test(locale)) state.locale = locale
  for (const [field] of thresholds) {
    const least = params.get(field)
    if (least !== null && /^\\d{1,3}$/.test(least)) state.real[field] = Number(least)
  }
  if (params.get('games') === 'all') state.games = 'all'
}
const isReal = (game) => thresholds.every(([field]) => low(game[field], field) >= state.real[field])
const gamesIn = (games) => games.reduce((all, game) => all + game.n, 0)
// Games summed by one of their fields, in the order of its closed list.
const gamesBy = (games, field, list) => {
  const totals = new Map(list.map((key) => [key, 0]))
  for (const game of games) totals.set(game[field], (totals.get(game[field]) || 0) + game.n)
  return [...totals].map(([key, n]) => ({ key, n }))
}
// The range and language go to the stats; the thresholds stay in the page's own address.
const asked = () => '?days=' + state.days + (state.locale ? '&locale=' + encodeURIComponent(state.locale) : '')
const address = () => asked() + thresholds.filter(([field, , usual]) => state.real[field] !== usual).map(([field]) => '&' + field + '=' + state.real[field]).join('') +
  (state.games === 'all' ? '&games=all' : '')

const drawControls = () => {
  for (const pill of document.querySelectorAll('[data-days]')) pill.setAttribute('aria-pressed', String(Number(pill.dataset.days) === state.days))
  const menu = document.getElementById('locale')
  const tags = [...new Set([...state.languages, ...(state.locale ? [state.locale] : [])])]
  menu.replaceChildren(el('option', '', 'All languages'))
  menu.firstChild.value = ''
  for (const tag of tags) {
    const option = el('option', '', languageLabel(tag))
    option.value = tag
    menu.append(option)
  }
  menu.value = state.locale
  for (const pill of document.querySelectorAll('[data-games]')) pill.setAttribute('aria-pressed', String(pill.dataset.games === state.games))
}

// Each threshold's menu, from the ranges the app describes a game with. A threshold the address
// gave that is no range's lower bound falls to the nearest one under it.
const drawThresholds = (lists) => {
  for (const [field, id, , name, any] of thresholds) {
    const menu = document.getElementById(id)
    const lows = lists[field].map((key) => low(key, field))
    state.real[field] = lows.filter((n) => n <= state.real[field]).pop() ?? lows[0]
    menu.replaceChildren(...lows.map((n, place) => {
      const option = el('option', '', place === 0 ? any : name(n))
      option.value = String(n)
      return option
    }))
    menu.value = String(state.real[field])
  }
}

const draw = (stats) => {
  state.stats = stats
  document.getElementById('sample').hidden = !stats.sample
  drawThresholds(stats.lists)
  const lists = stats.lists
  const ends = stats.ends && stats.ends.error === undefined ? stats.ends : undefined
  const real = ends ? ends.games.filter(isReal) : []
  const onlyReal = state.games === 'real'
  const known = new Set(stats.counters)
  const daily = stats.daily
  const current = daily && daily.error === undefined ? daily.current : undefined
  const before = daily && daily.error === undefined ? daily.before : null
  const counts = stats.counts && stats.counts.error === undefined ? stats.counts : undefined
  const counter = (totals, name) => totals && totals[name] ? totals[name] : { times: 0, games: 0 }
  const failed = (section) => [el('span', 'error', section && section.error !== undefined ? 'Could not load' : '')]

  if (current) {
    tile('tile-devices', count(current.devices), [change(current.devices, before && before.devices, stats.days)])
    tile('tile-started', count(current.started), [change(current.started, before && before.started, stats.days)])
  } else {
    for (const id of ['tile-devices', 'tile-started']) tile(id, '', failed(daily))
  }
  if (ends) {
    tile('tile-real', count(gamesIn(real)), ['of ' + count(gamesIn(ends.games)) + ' finished or left'])
  } else tile('tile-real', '', failed(stats.ends))
  if (counts) {
    const towns = tileCounters.towns
    const made = tileCounters.linksMade
    const opened = tileCounters.linksOpened
    tile('tile-towns', known.has(towns) ? count(counter(counts.current, towns).times) : 'n/a',
      [!known.has(towns) ? 'Not counted yet' : known.has(tileCounters.joined) ? count(counter(counts.current, tileCounters.joined).times) + ' joined by another screen'
        : change(counter(counts.current, towns).times, counts.before && counter(counts.before, towns).times, stats.days)])
    tile('tile-links', known.has(made) ? count(counter(counts.current, made).times) : 'n/a',
      [known.has(made) && known.has(opened) ? 'made, ' + count(counter(counts.current, opened).times) + ' opened' : 'Not counted yet'])
  } else {
    for (const id of ['tile-towns', 'tile-links']) tile(id, '', failed(stats.counts))
  }
  const errors = stats.errors
  if (current) {
    const detail = []
    if (errors && errors.error === undefined && errors.newest && errors.fresh > 0) detail.push(el('span', 'tag', errors.fresh + ' new'), ' in build ' + errors.newest)
    else if (errors && errors.error === undefined && errors.newest) detail.push('none new in build ' + errors.newest)
    else detail.push(change(current.errors, before && before.errors, stats.days))
    tile('tile-errors', count(current.errors), detail, current.errors > 0)
  } else tile('tile-errors', '', failed(daily))

  fill('card-daily', daily, (into, section) => {
    if (section.days.every((day) => day.started === 0 && day.devices === 0)) return empty(into)
    if (ends) {
      const perDay = new Map()
      for (const game of real) perDay.set(game.day, (perDay.get(game.day) || 0) + game.n)
      columns(into, section.days, (day) => perDay.get(day.day) || 0, 'first', 'Real games, by the last day they were played')
      into.append(el('h3', '', 'Every game started'))
      columns(into, section.days, (day) => day.started, 'second small', 'Games started')
    } else columns(into, section.days, (day) => day.started, 'first', 'Games started')
    into.append(el('h3', '', 'Devices that opened the app'))
    columns(into, section.days, (day) => day.devices, 'second small', 'Devices')
    into.append(el('p', 'hint', 'The newest days are still filling in: a device sends its counts the next time it opens the app.'))
  })

  fill('card-languages', stats.languages, (into, section) => {
    state.languages = section.rows.map((row) => row.key)
    const games = section.rows.some((row) => row.games > 0)
    bars(into, section.rows.map((row) => ({ label: languageLabel(row.key), n: games ? row.games : row.devices })))
    into.append(el('p', 'hint', games ? 'Games started in each language, whatever the menu shows.' : 'Devices in each language.'))
  })
  if (stats.languages && stats.languages.error === undefined) drawControls()

  // The cards about games show the real ones or all of them. Real ones are the described games,
  // ended or left, that pass the thresholds; all of them are every start for the script and the
  // table, and every described game for the rest. Only an ended game has a winner.
  const realHint = (into) => into.append(el('p', 'hint', count(gamesIn(real)) + ' real games.'))
  const allHint = (into, which) => into.append(el('p', 'hint', 'Every game ' + which + ', try-outs included.'))
  const finished = onlyReal ? real : ends ? ends.games : []
  const scriptBars = (into, list) => bars(into, list.map((bar) => ({ label: label(scriptLabels)(bar.key), n: bar.n })))
  const seatBars = (into, list) => bars(into, list.map((bar) => ({ label: range(bar.key) + ' players', n: bar.n })))
  if (onlyReal) {
    fill('card-scripts', stats.ends, (into) => { scriptBars(into, gamesBy(real, 'script', lists.scripts)); realHint(into) })
    fill('card-players', stats.ends, (into) => { seatBars(into, gamesBy(real, 'seats', lists.seats)); realHint(into) })
  } else {
    fill('card-scripts', stats.starts, (into, section) => { scriptBars(into, section.script); allHint(into, 'started') })
    fill('card-players', stats.starts, (into, section) => { seatBars(into, section.seats); allHint(into, 'started') })
  }
  fill('card-length', stats.ends, (into) => {
    into.append(el('h3', '', 'Nights reached'))
    bars(into, gamesBy(finished, 'nights', lists.nights).map((bar) => ({ label: bar.key === '1' ? '1 night' : bar.key + ' nights', n: bar.n })))
    into.append(el('h3', '', 'Play time'))
    bars(into, gamesBy(finished, 'minutes', lists.minutes).map((bar) => ({ label: range(bar.key) + ' min', n: bar.n })))
    if (onlyReal) realHint(into)
    else allHint(into, 'finished or left')
  })
  fill('card-winners', stats.ends, (into) => {
    const over = finished.filter((game) => !game.left)
    shareBars(into, gamesBy(over, 'winner', lists.winners), label(winnerLabels))
    into.append(el('p', 'hint', count(gamesIn(over)) + (onlyReal ? ' real games with an ending.' : ' games with an ending, try-outs included.')))
  })
  // The facts a try-out and a real game differ by, side by side, to set the thresholds from.
  fill('card-signs', stats.ends, (into) => {
    const split = el('div', 'split3')
    for (const [title, field, name] of [
      ['Seats with a typed name', 'named', (key) => key.charAt(0).toUpperCase() + key.slice(1)],
      ['Actions after setup', 'actions', range], ['Dead players', 'deaths', range],
    ]) {
      const part = el('div')
      part.append(el('h3', '', title))
      bars(part, gamesBy(finished.filter((game) => game[field] !== ''), field, lists[field]).map((bar) => ({ label: name(bar.key), n: bar.n })))
      split.append(part)
    }
    into.append(split)
    const joined = finished.reduce((all, game) => all + game.joined, 0)
    into.append(el('p', 'hint', count(joined) + ' of these ' + count(gamesIn(finished)) + (onlyReal ? ' real games' : ' games, try-outs included,') +
      ' shared a town that another screen joined.'))
  })

  fill('card-devices', stats.devices, (into, section) => {
    const split = el('div', 'split')
    const left = el('div')
    const right = el('div')
    split.append(left, right)
    into.append(split)
    left.append(el('h3', '', 'Kind'))
    shareBars(left, section.device, label(plain))
    const installed = section.mode.find((bar) => bar.key === 'installed')
    const tab = section.mode.find((bar) => bar.key === 'tab')
    const modes = (installed ? installed.n : 0) + (tab ? tab.n : 0)
    if (modes > 0) left.append(el('p', 'hint', share(installed ? installed.n : 0, modes) + ' open the installed app, ' + share(tab ? tab.n : 0, modes) + ' a browser tab'))
    left.append(el('h3', '', 'Browser'))
    shareBars(left, section.browser, label(plain))
    left.append(el('h3', '', 'System'))
    shareBars(left, section.system, label(plain))
    const windows = stats.windows
    right.append(el('h3', '', 'Window width'))
    if (windows && windows.error !== undefined) right.append(el('p', 'error', 'Could not load: ' + windows.error))
    else if (windows) shareBars(right, windows.width, (key) => range(key) + ' px')
    right.append(el('h3', '', 'Window height'))
    if (windows && windows.error === undefined) shareBars(right, windows.height, (key) => range(key) + ' px')
  })

  fill('card-countries', stats.places, (into, section) => {
    const top = section.country.slice(0, 12)
    const rest = section.country.slice(12)
    const list = rest.length > 0 ? [...top, { key: 'Other ' + rest.length, n: rest.reduce((all, bar) => all + bar.n, 0) }] : top
    const total = section.country.reduce((all, bar) => all + bar.n, 0)
    bars(into, list.map((bar) => ({ label: bar.key.startsWith('Other ') ? bar.key : countryLabel(bar.key), n: bar.n, total })), (row) => share(row.n, row.total))
  })
  fill('card-colours', stats.places, (into, section) => shareBars(into, section.colour, (key) => key))
  fill('card-builds', stats.builds, (into, section) => {
    table(into, [['Build', 'code'], ['First seen', ''], ['Last seen', ''], ['Devices', 'n']],
      section.rows.map((row) => [row.build, dayLabel(row.first), dayLabel(row.last), row.devices]))
    if (section.rows.length > 0) into.append(el('p', 'hint', 'Newest first, by the first day seen in the range. Devices are summed per day.'))
  })

  fill('card-features', stats.counts, (into, section) => {
    const played = counter(section.current, 'game.play').games
    if (played === 0) return empty(into)
    const rows = Object.keys(section.current).filter((name) => known.has(name) && !name.startsWith('app.') && name !== 'game.play')
      .map((name) => ({ label: counterLabel(name), n: counter(section.current, name).games }))
      .filter((row) => row.n > 0)
      .sort((a, b) => b.n - a.n)
    if (rows.length === 0) return into.append(el('p', 'empty', 'No feature is counted yet'))
    bars(into, rows.slice(0, 20), (row) => share(row.n, played))
    into.append(el('p', 'hint', 'Share of the ' + count(played) + ' games played that used each feature' +
      (rows.length > 20 ? ', the 20 most used. Every counter is in the table below.' : '.')))
  })
  fill('card-counters', stats.counts, (into, section) => {
    const names = Object.keys(section.current)
    const more = el('details')
    more.append(el('summary', '', 'Show all ' + names.length + ' counters, with the times each happened and in how many games'))
    table(more, [['Counter', ''], ['Name', 'code'], ['Times', 'n'], ['Games', 'n']],
      names.map((name) => [counterLabel(name), name, section.current[name].times, section.current[name].games]))
    into.append(more)
  })
  fill('card-characters', stats.characters, (into, section) => {
    bars(into, section.rows.map((bar) => ({ label: bar.key, n: bar.n })))
    if (section.rows.length > 0) allHint(into, 'started')
  })
  fill('card-errors', errors, (into, section) => {
    // Browser, system, device and country of the devices that hit it, the three most first: an
    // in-app browser on iOS counts as Other.
    const seenOn = (seen) => seen.slice(0, 3).map((on) => [plain[on.browser] || on.browser, plain[on.system] || on.system,
      (plain[on.device] || on.device).toLowerCase(), (plain[on.mode] || on.mode).toLowerCase(), countryLabel(on.country)].join(', ') + ': ' + count(on.n))
      .concat(seen.length > 3 ? ['and ' + (seen.length - 3) + ' more'] : []).join('; ')
    table(into, [['Message', 'message'], ['Class', ''], ['Where', 'code'], ['Seen on', 'message'], ['Build', 'code'], ['Count', 'n']], section.rows.map((row) => {
      const build = el('span', '', row.build)
      const where = row.area + (row.at ? ' ' + row.at : '')
      const kind = row.kind === 'rejection' ? row.name + ' (rejection)' : row.name
      if (row.build === section.newest) build.append(el('span', 'tag', 'newest'))
      return [row.message, kind, where, seenOn(row.seen), build, row.n]
    }))
  })
  fill('card-shelf', stats.shelf, (into, section) => {
    const figures = el('div', 'figures')
    for (const [text, value] of [['scripts kept', count(section.scripts)], ['in their files', size(section.bytes)], ['database', size(section.weight)]]) {
      const figure = el('p')
      figure.append(el('strong', '', value), text)
      figures.append(figure)
    }
    into.append(figures)
    if (section.deposits.length > 0) columns(into, section.deposits, (day) => day.count, 'small', 'Deposits per day')
  })
  document.getElementById('updated').textContent = 'From ' + dayLabel(stats.from) + ' to ' + dayLabel(stats.to) + (stats.locale ? ', ' + languageLabel(stats.locale) : ', all languages') +
    '. Read at ' + new Date(stats.generated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC.'
}

let asking = 0
const load = async () => {
  const mine = ++asking
  drawControls()
  const query = asked()
  history.replaceState(null, '', location.pathname + address())
  const failed = document.getElementById('failed')
  document.body.setAttribute('aria-busy', 'true')
  try {
    const response = await fetch('/api/admin/stats' + query, { credentials: 'same-origin', cache: 'no-store' })
    if (!response.ok) throw new Error('The stats answered ' + response.status + '.')
    const stats = await response.json()
    if (mine !== asking) return
    failed.hidden = true
    draw(stats)
  } catch (error) {
    if (mine !== asking) return
    failed.textContent = 'Could not load the stats. ' + (error instanceof SyntaxError ? 'Reload the page to sign in again.' : error.message)
    failed.hidden = false
  } finally {
    if (mine === asking) document.body.removeAttribute('aria-busy')
  }
}

for (const pill of document.querySelectorAll('[data-days]')) {
  pill.addEventListener('click', () => { state.days = Number(pill.dataset.days); load() })
}
document.getElementById('locale').addEventListener('change', (event) => { state.locale = event.target.value; load() })
// A threshold or the choice of games changes what is drawn, not what was read: no new request.
const redraw = () => {
  history.replaceState(null, '', location.pathname + address())
  drawControls()
  if (state.stats) draw(state.stats)
}
for (const [field, id] of thresholds) {
  const menu = document.getElementById(id)
  menu.addEventListener('change', () => { state.real[field] = Number(menu.value); redraw() })
}
for (const pill of document.querySelectorAll('[data-games]')) {
  pill.addEventListener('click', () => { state.games = pill.dataset.games; redraw() })
}
load()
`

const card = (id: string, title: string, wide = '') =>
  `<section class="card${wide ? ` ${wide}` : ''}" id="${id}"><h2>${title}</h2><div class="body"><p class="empty">Loading</p></div></section>`
const headline = (id: string, title: string) => `<section class="card tile" id="${id}"><h2>${title}</h2><p class="v">&nbsp;</p><p class="d"></p></section>`

export const adminPage = (nonce: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="data:,">
<title>BotC Grimoire · Stats</title>
<style nonce="${nonce}">${style}</style>
</head>
<body>
<header>
<h1>BotC Grimoire · Stats</h1>
<div class="controls">
<button type="button" class="pill" data-days="7" aria-pressed="false">7 days</button>
<button type="button" class="pill" data-days="28" aria-pressed="true">28 days</button>
<button type="button" class="pill" data-days="90" aria-pressed="false">90 days</button>
<select id="locale" aria-label="Language"><option value="">All languages</option></select>
</div>
<div class="controls real">
<span>Real game:</span>
<select id="min-seats" aria-label="Fewest players"></select>
<select id="min-nights" aria-label="Earliest last night"></select>
<select id="min-minutes" aria-label="Shortest play time"></select>
<select id="min-named" aria-label="Fewest typed names"></select>
<select id="min-actions" aria-label="Fewest actions"></select>
<select id="min-deaths" aria-label="Fewest dead players"></select>
<span class="show">Charts show:</span>
<button type="button" class="pill" data-games="real" aria-pressed="true">Real games</button>
<button type="button" class="pill" data-games="all" aria-pressed="false">All games</button>
</div>
</header>
<p class="banner" id="sample" hidden>Sample data: made-up numbers, because this local server has no analytics secrets.</p>
<p class="banner failed" id="failed" role="alert" hidden></p>
<main>
${headline('tile-devices', 'Devices <small>(summed per day)</small>')}
${headline('tile-started', 'Games started')}
${headline('tile-real', 'Real games')}
${headline('tile-towns', 'Towns shared')}
${headline('tile-links', 'Script links')}
${headline('tile-errors', 'Errors')}
${card('card-daily', 'Games per day', 'w8')}
${card('card-languages', 'Languages')}
${card('card-scripts', 'Scripts played')}
${card('card-players', 'Players per game')}
${card('card-length', 'Game length and nights reached')}
${card('card-signs', 'Signs of a real game', 'w12')}
${card('card-devices', 'Devices', 'w8')}
${card('card-winners', 'Winners')}
${card('card-countries', 'Countries')}
${card('card-builds', 'Builds in use')}
${card('card-colours', 'Grimoire style')}
${card('card-features', 'Features used <small>(share of games)</small>', 'w6')}
${card('card-characters', 'Characters in play <small>(games, top 30)</small>', 'w6')}
${card('card-errors', 'Errors <small>(newest build first)</small>', 'w12')}
${card('card-shelf', 'Script links on the shelf')}
${card('card-counters', 'Every counter', 'w8')}
</main>
<footer id="updated"></footer>
<script nonce="${nonce}">${script}</script>
</body>
</html>
`
