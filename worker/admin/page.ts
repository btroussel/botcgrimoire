import { styles } from './styles'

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
    "img-src data:",
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
})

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
const languageLabel = (tag, withCode = false) => {
  const name = named('language', tag, tag)
  return name === tag ? tag : name.charAt(0).toLocaleUpperCase(tag) + name.slice(1) + (withCode ? ' (' + tag + ')' : '')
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

// Counts compare to the largest row. A share always compares to its full population.
const bars = (into, rows, { total, limit } = {}) => {
  const most = Math.max(0, ...rows.map((row) => row.n))
  if (!most) return empty(into)
  let list = into
  for (const [i, row] of rows.entries()) {
    if (i === limit) {
      list = el('details')
      list.append(el('summary', '', (rows.length - limit) + ' more'))
      into.append(list)
    }
    const line = el('div', 'row')
    const track = el('div', 'track')
    const bar = el('div', 'bar')
    bar.style.width = Math.min(100, row.n / (total || most) * 100) + '%'
    track.append(bar)
    line.append(el('span', '', row.label), track, el('span', 'num', total ? share(row.n, total) : count(row.n)))
    line.title = row.label + ': ' + count(row.n)
    list.append(line)
  }
}
const shareBars = (into, list, name) => {
  const total = list.reduce((all, row) => all + row.n, 0)
  bars(into, list.map(row => ({ label: name(row.key), n: row.n })), { total })
}

const table = (into, heads, rows) => {
  if (rows.length === 0) return empty(into)
  const wrap = el('div', 'table')
  const grid = el('table')
  const head = el('thead')
  const body = el('tbody')
  const top = el('tr')
  for (const [text, kind] of heads) top.append(el('th', kind === 'n' ? 'n' : '', text))
  head.append(top)
  grid.append(head, body)
  for (const row of rows) {
    const line = el('tr')
    row.forEach((cell, i) => {
      const kind = heads[i][1]
      const td = el('td', kind || '')
      td.dataset.title = heads[i][0]
      if (cell instanceof Node) td.append(cell)
      else td.textContent = kind === 'n' ? count(cell) : String(cell)
      line.append(td)
    })
    body.append(line)
  }
  wrap.append(grid)
  into.append(wrap)
}

const dates = (days) => {
  const axis = el('div', 'axis')
  const marks = Math.min(5, days.length)
  for (let i = 0; i < marks; i++) {
    const index = Math.round(i * (days.length - 1) / Math.max(1, marks - 1))
    const tick = el('span', '', dayLabel(days[index].day))
    tick.style.left = (100 * index / Math.max(1, days.length - 1)) + '%'
    axis.append(tick)
  }
  return axis
}

const deposits = (into, days) => {
  const most = Math.max(...days.map(day => day.count))
  into.append(el('p', 'peak', 'Deposits per day, highest ' + count(most)))
  const chart = el('div', 'cols')
  chart.setAttribute('role', 'img')
  chart.setAttribute('aria-label', days.map(day => dayLabel(day.day) + ' ' + count(day.count)).join(', '))
  for (const day of days) {
    const col = el('div', 'col')
    col.style.height = most > 0 ? (day.count / most) * 100 + '%' : '0'
    col.title = dayLabel(day.day) + ': ' + count(day.count)
    chart.append(col)
  }
  into.append(chart, dates(days))
}

// The three series share a calendar and a scale. A native slider lets a keyboard or a
// screen reader inspect one day at a time, even at 90 days on a phone.
const activity = (into, days, real) => {
  const series = [
    { key: 'devices', title: 'Devices', values: days.map(day => day.devices) },
    { key: 'started', title: 'Games started', values: days.map(day => day.started) },
  ]
  if (real) {
    const totals = new Map()
    for (const game of real) totals.set(game.day, (totals.get(game.day) || 0) + game.n)
    series.push({ key: 'real', title: 'Real games', values: days.map(day => totals.get(day.day) || 0) })
  }
  const peak = Math.max(0, ...series.flatMap(line => line.values))
  if (!peak) return empty(into)
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(peak / 4)))
  const step = Math.ceil(peak / 4 / unit) * unit
  const last = days.length - 1
  const x = i => 100 * i / last
  const y = n => 100 - 25 * n / step
  const legend = el('div', 'legend')
  const plot = el('div', 'plot')
  for (let i = 0; i <= 4; i++) {
    const guide = el('div', 'guide')
    guide.style.bottom = (25 * i) + '%'
    guide.append(el('span', '', count(step * i)))
    plot.append(guide)
  }
  const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag)
  const chart = svg('svg')
  chart.setAttribute('viewBox', '0 0 100 100')
  chart.setAttribute('preserveAspectRatio', 'none')
  chart.setAttribute('aria-hidden', 'true')
  for (const line of series) {
    const key = el('span', line.key, line.title)
    key.title = 'Highest in a day: ' + count(Math.max(...line.values))
    legend.append(key)
    const path = svg('polyline')
    path.setAttribute('class', line.key)
    path.setAttribute('points', line.values.map((n, i) => x(i) + ',' + y(n)).join(' '))
    chart.append(path)
  }
  const input = el('input')
  input.type = 'range'
  input.min = '0'
  input.max = String(last)
  input.setAttribute('aria-label', 'Daily activity')
  const marker = el('div', 'marker')
  marker.setAttribute('aria-hidden', 'true')
  const read = i => {
    if (!marker.hidden && marker.dataset.day === String(i)) return
    marker.dataset.day = String(i)
    input.value = String(i)
    const date = dayLabel(days[i].day)
    input.setAttribute('aria-valuetext', [date, ...series.map(line => line.title + ' ' + count(line.values[i]))].join(', '))
    marker.hidden = false
    marker.style.left = x(i) + '%'
    const box = el('div', i > last / 2 ? 'reading left' : 'reading')
    box.append(el('strong', '', date))
    marker.replaceChildren(box)
    for (const line of series) {
      const dot = el('span', line.key)
      const n = line.values[i]
      dot.style.top = y(n) + '%'
      const row = el('p', '', line.title)
      row.append(el('strong', '', count(n)))
      box.append(row)
      marker.append(dot)
    }
  }
  const hide = () => { marker.hidden = true }
  read(last)
  hide()
  input.addEventListener('input', () => read(Number(input.value)))
  input.addEventListener('focus', () => read(Number(input.value)))
  input.addEventListener('blur', hide)
  input.addEventListener('keydown', event => { if (event.key === 'Escape') hide() })
  input.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') read(Math.round(last * Math.min(1, Math.max(0, event.offsetX / input.clientWidth))))
  })
  input.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hide() })
  plot.append(chart, input, marker)
  into.append(legend, plot, dates(days))
  into.append(el('p', 'hint', 'A device counts once each day it opens the app. ' +
    (real ? 'Real games count on their last day of play. ' : '') + 'Recent totals can still change.'))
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
  if (!before) return numbers.format(Math.round(now / days * 100) / 100) + ' per day on average'
  if (now === before) return 'Same as prior ' + days + ' days'
  const moved = Math.round(Math.abs(now - before) / before * 100)
  return (now > before ? '\\u25B2 ' : '\\u25BC ') + (moved || '<1') + '% vs prior ' + days + ' days'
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
    const option = el('option', '', languageLabel(tag, true))
    option.value = tag
    menu.append(option)
  }
  menu.value = state.locale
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

const failed = (section) => [el('span', 'error', section && section.error !== undefined ? 'Could not load' : '')]

const allHint = (into, which) => into.append(el('p', 'hint', 'Every game ' + which + ', try-outs included.'))

const drawGames = (stats) => {
  const lists = stats.lists
  const ends = stats.ends && stats.ends.error === undefined ? stats.ends : undefined
  const real = ends ? ends.games.filter(isReal) : []
  const onlyReal = state.games === 'real'
  for (const pill of document.querySelectorAll('[data-games]')) pill.setAttribute('aria-pressed', String(pill.dataset.games === state.games))
  const changed = thresholds.filter(([field, , usual]) => state.real[field] !== usual).length
  document.getElementById('filter-label').textContent = 'Real game filters' + (changed ? ' (' + changed + ')' : '')
  if (ends) {
    tile('tile-real', count(gamesIn(real)), ['of ' + count(gamesIn(ends.games)) + ' finished or left'])
  } else tile('tile-real', '', failed(stats.ends))
  fill('card-daily', stats.daily, (into, section) => activity(into, section.days, ends ? real : null))

  // The cards about games show the real ones or all of them. Real ones are the described games,
  // ended or left, that pass the thresholds; all of them are every start for the script and the
  // table, and every described game for the rest. Only an ended game has a winner.
  const realHint = (into) => into.append(el('p', 'hint', count(gamesIn(real)) + ' real games.'))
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
    const split = el('div', 'signs')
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
}

const draw = (stats) => {
  state.stats = stats
  document.getElementById('sample').hidden = !stats.sample
  drawThresholds(stats.lists)
  drawGames(stats)
  const known = new Set(stats.counters)
  const daily = stats.daily
  const current = daily && daily.error === undefined ? daily.current : undefined
  const before = daily && daily.error === undefined ? daily.before : null
  const counts = stats.counts && stats.counts.error === undefined ? stats.counts : undefined
  const counter = (totals, name) => totals && totals[name] ? totals[name] : { times: 0, games: 0 }
  if (current) {
    tile('tile-devices', count(current.devices), [change(current.devices, before && before.devices, stats.days)])
    tile('tile-started', count(current.started), [change(current.started, before && before.started, stats.days)])
  } else {
    for (const id of ['tile-devices', 'tile-started']) tile(id, '', failed(daily))
  }
  if (counts) {
    const towns = tileCounters.towns
    const made = tileCounters.linksMade
    const opened = tileCounters.linksOpened
    tile('tile-towns', known.has(towns) ? count(counter(counts.current, towns).times) : 'n/a',
      [!known.has(towns) ? 'Not counted yet' : known.has(tileCounters.joined) ? count(counter(counts.current, tileCounters.joined).times) + ' joined'
        : change(counter(counts.current, towns).times, counts.before && counter(counts.before, towns).times, stats.days)])
    tile('tile-links', known.has(made) ? count(counter(counts.current, made).times) : 'n/a',
      [known.has(made) && known.has(opened) ? count(counter(counts.current, opened).times) + ' opened' : 'Not counted yet'])
  } else {
    for (const id of ['tile-towns', 'tile-links']) tile(id, '', failed(stats.counts))
  }
  const errors = stats.errors
  // The tile counts the app's own errors. What browsers and extensions threw in the page is left to
  // a line under it, and to the folded part of the Errors card.
  if (errors && errors.error === undefined) {
    const detail = []
    if (errors.newest && errors.fresh > 0) detail.push(el('span', 'tag', errors.fresh + ' new'), ' in build ' + errors.newest)
    else if (errors.newest) detail.push('none new in build ' + errors.newest)
    if (errors.outside > 0) detail.push((detail.length > 0 ? ' · ' : '') + count(errors.outside) + ' from browsers')
    tile('tile-errors', count(errors.app), detail, errors.app > 0)
  } else if (current) {
    tile('tile-errors', count(current.errors), [change(current.errors, before && before.errors, stats.days)], current.errors > 0)
  } else tile('tile-errors', '', failed(daily))

  fill('card-languages', stats.languages, (into, section) => {
    state.languages = section.rows.map((row) => row.key)
    const games = section.rows.some((row) => row.games > 0)
    bars(into, section.rows.map(row => ({ label: languageLabel(row.key), n: games ? row.games : row.devices })), { limit: 8 })
    into.append(el('p', 'hint', games ? 'Games started across all languages.' : 'Devices across all languages.'))
  })
  if (stats.languages && stats.languages.error === undefined) drawControls()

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
    shareBars(into, list, key => key.startsWith('Other ') ? key : countryLabel(key))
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
    bars(into, rows.slice(0, 20), { total: played })
    into.append(el('p', 'hint', 'Share of the ' + count(played) + ' games played that used each feature' +
      (rows.length > 20 ? ', the 20 most used. Every counter is in the table below.' : '.')))
  })
  fill('card-counters', stats.counts, (into, section) => {
    const names = Object.keys(section.current)
    const more = el('details')
    const summary = el('summary', '', names.length + ' counters')
    const search = el('label', 'search', 'Find a counter')
    const input = el('input')
    input.type = 'search'
    input.placeholder = 'Label or name'
    search.append(input)
    const results = el('div')
    const filter = () => {
      const term = input.value.trim().toLowerCase()
      const matches = names.filter(name => (name + ' ' + counterLabel(name)).toLowerCase().includes(term))
      results.replaceChildren()
      if (!matches.length) return results.append(el('p', 'empty', 'No matching counters'))
      table(results, [['Counter', ''], ['Name', 'code'], ['Times', 'n'], ['Games', 'n']],
        matches.map(name => [counterLabel(name), name, section.current[name].times, section.current[name].games]))
    }
    input.addEventListener('input', filter)
    filter()
    more.append(summary, search, results)
    into.append(more)
  })
  fill('card-characters', stats.characters, (into, section) => {
    bars(into, section.rows.map((bar) => ({ label: bar.key, n: bar.n })), { limit: 20 })
    if (section.rows.length > 0) allHint(into, 'started')
  })
  fill('card-errors', errors, (into, section) => {
    // Browser, system, device and country of the devices that hit it, the three most first: an
    // in-app browser on iOS counts as Other.
    const seenOn = (seen) => seen.slice(0, 3).map((on) => [plain[on.browser] || on.browser, plain[on.system] || on.system,
      (plain[on.device] || on.device).toLowerCase(), (plain[on.mode] || on.mode).toLowerCase(), countryLabel(on.country)].join(', ') + ': ' + count(on.n))
      .concat(seen.length > 3 ? ['and ' + (seen.length - 3) + ' more'] : []).join('; ')
    const errorTable = (to, rows) => table(to, [['Message', 'message'], ['Class', ''], ['Where', 'code'], ['Seen on', 'message'], ['Build', 'code'], ['Count', 'n']], rows.map((row) => {
      const build = el('span', '', row.build)
      const where = row.area + (row.at ? ' ' + row.at : '')
      const kind = row.kind === 'rejection' ? row.name + ' (rejection)' : row.name
      if (row.build === section.newest) build.append(el('span', 'tag', 'newest'))
      return [row.message, kind, where, seenOn(row.seen), build, row.n]
    }))
    const own = section.rows.filter((row) => row.app)
    const theirs = section.rows.filter((row) => !row.app)
    if (own.length > 0) errorTable(into, own)
    else into.append(el('p', 'empty', 'The app threw no error'))
    // An in-app browser or an extension runs its own code in the page, and its errors reach the
    // app's listener too. They are kept, folded away.
    if (theirs.length > 0) {
      const more = el('details')
      more.append(el('summary', '', count(section.outside) + ' from a browser or an extension, not the app'))
      more.append(el('p', 'hint', 'Thrown by code the app does not ship: an in-app browser such as Zalo, or a wallet or translation extension.'))
      errorTable(more, theirs)
      into.append(more)
    }
  })
  fill('card-shelf', stats.shelf, (into, section) => {
    const figures = el('div', 'figures')
    for (const [text, value] of [['scripts kept', count(section.scripts)], ['in their files', size(section.bytes)], ['database', size(section.weight)]]) {
      const figure = el('p')
      figure.append(el('strong', '', value), text)
      figures.append(figure)
    }
    into.append(figures)
    if (section.deposits.length > 0) deposits(into, section.deposits)
  })
  document.getElementById('period').textContent = dayLabel(stats.from) + ' to ' + dayLabel(stats.to) + (stats.locale ? ' · ' + stats.locale : '')
  document.getElementById('updated').textContent = 'Updated ' + new Date(stats.generated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'
}

const links = [...document.querySelectorAll('nav a')]
let active
const markSection = () => {
  if (!links.length) return
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
  const current = atEnd ? links.at(-1) : links.findLast(link => document.getElementById(link.hash.slice(1)).getBoundingClientRect().top <= 110) || links[0]
  if (current === active) return
  active?.removeAttribute('aria-current')
  active = current
  active.setAttribute('aria-current', 'location')
}
document.addEventListener('scroll', markSection, { passive: true })

const saveAddress = () => history.replaceState(null, '', location.pathname + address() + location.hash)
// Back through section links should keep the address in step with the filters still on screen.
if (links.length) window.addEventListener('popstate', saveAddress)
let asking = 0
const load = async () => {
  const mine = ++asking
  drawControls()
  saveAddress()
  const failed = document.getElementById('failed')
  const updated = document.getElementById('updated')
  const refresh = document.getElementById('refresh')
  updated.textContent = 'Loading'
  document.body.setAttribute('aria-busy', 'true')
  refresh.disabled = true
  try {
    const response = await fetch('/api/admin/stats' + asked(), { credentials: 'same-origin', cache: 'no-store' })
    if (!response.ok) throw new Error('The stats answered ' + response.status + '.')
    const stats = await response.json()
    if (mine !== asking) return
    failed.hidden = true
    const first = !state.stats
    draw(stats)
    if (first && links.some(link => link.hash === location.hash)) document.getElementById(location.hash.slice(1)).scrollIntoView()
    markSection()
  } catch (error) {
    if (mine !== asking) return
    failed.textContent = 'Could not load the stats. ' + (error instanceof SyntaxError ? 'Reload the page to sign in again.' : error.message)
    failed.dataset.empty = String(!state.stats)
    failed.hidden = false
    updated.textContent = state.stats ? 'Refresh failed' : 'Unavailable'
    // The totals still on screen belong to the last successful request.
    if (state.stats) {
      state.days = state.stats.days
      state.locale = state.stats.locale
      drawControls()
      saveAddress()
    }
  } finally {
    if (mine === asking) {
      document.body.removeAttribute('aria-busy')
      refresh.disabled = false
    }
  }
}

for (const pill of document.querySelectorAll('[data-days]')) {
  pill.addEventListener('click', () => { state.days = Number(pill.dataset.days); load() })
}
document.getElementById('locale').addEventListener('change', (event) => { state.locale = event.target.value; load() })
document.getElementById('refresh').addEventListener('click', load)
const filters = document.getElementById('filters')
const fields = document.getElementById('thresholds')
filters.addEventListener('click', () => {
  fields.hidden = !fields.hidden
  filters.setAttribute('aria-expanded', String(!fields.hidden))
})

// A threshold or the choice of games changes only the game charts.
const redraw = () => {
  saveAddress()
  if (state.stats) drawGames(state.stats)
}
for (const [field, id] of thresholds) {
  const menu = document.getElementById(id)
  menu.addEventListener('change', () => { state.real[field] = Number(menu.value); redraw() })
}
document.getElementById('reset').addEventListener('click', () => {
  for (const [field, id, usual] of thresholds) {
    state.real[field] = usual
    document.getElementById(id).value = String(usual)
  }
  redraw()
})
for (const pill of document.querySelectorAll('[data-games]')) {
  pill.addEventListener('click', () => { state.games = pill.dataset.games; redraw() })
}
load()
`

const paths = {
  overview: 'M4 20V10m8 10V4m8 16v-7',
  games: 'M9 7a7 7 0 1 1-7 7 7 7 0 0 1 7-7Zm0 0a7 7 0 1 1 7 9',
  devices: 'M13 17H3V4h18v4M8 17v3m-3 0h6M16 11h6v10h-6z',
  features: 'M3 5h4v4H3zm0 10h4v4H3zM11 7h10M11 17h10',
  errors: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v4m0 4h.01',
  language: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0q-8 10 0 20 8-10 0-20ZM2 12h20',
  refresh: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  started: 'M6 4v16l14-8Z',
  real: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18ZM8 12l3 3 5-6',
  towns: 'M2 12l5-5 5 5m-8-2v10h6v-8m3 8h7V9h2l-5-7-5 7h2v3m3-2v1m0 5v4',
  links: 'M10 6l2-2a5.66 5.66 0 0 1 8 8l-3 3a5.6 5.6 0 0 1-8 0m5 3-2 2a5.66 5.66 0 0 1-8-8l3-3a5.6 5.6 0 0 1 8 0',
  filter: 'M3 5h4m4 0h10M3 12h11m4 0h3M3 19h4m4 0h10M7 3h4v4H7zm7 7h4v4h-4zm-7 7h4v4H7z',
}
const icon = (name: keyof typeof paths) =>
  `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`

const card = (id: string, title: string, wide = '') =>
  `<section class="card${wide ? ` ${wide}` : ''}" id="card-${id}"><h2>${title}</h2><div class="body"><p class="empty">Loading</p></div></section>`
const headline = (id: keyof typeof paths, title: string) =>
  `<section class="tile" id="tile-${id}"><h2>${icon(id)}${title}</h2><p class="v">&nbsp;</p><p class="d"></p></section>`
const links = ['overview', 'games', 'devices', 'features', 'errors'] as const
const threshold = (field: string, title: string) => `<label>${title}<select id="min-${field}"></select></label>`

export const adminPage = (nonce: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="data:,">
<title>BotC Grimoire · Usage statistics</title>
<style nonce="${nonce}">${styles()}</style>
</head>
<body>
<header id="overview">
  <div class="frame">
    <div class="brand">
      <h1>Grimoire stats</h1>
      <span id="sample" hidden title="Local preview with made-up numbers">Sample data</span>
    </div>
    <div class="controls">
      <div class="choices" role="group" aria-label="Period">
        <button data-days="7" aria-pressed="false">7 days</button>
        <button data-days="28" aria-pressed="true">28 days</button>
        <button data-days="90" aria-pressed="false">90 days</button>
      </div>
      <label class="language">${icon('language')}<select id="locale" aria-label="Language"><option value="">All languages</option></select></label>
      <button id="refresh" title="Refresh statistics" aria-label="Refresh statistics">${icon('refresh')}</button>
    </div>
  </div>
</header>
<nav aria-label="Statistics">
  <div class="frame">
    <div class="links">
      ${links.map(id => `<a href="#${id}">${icon(id)}${id[0]!.toUpperCase()}${id.slice(1)}</a>`).join('\n      ')}
    </div>
    <p class="status" role="status"><span id="period"></span><span id="updated">Loading</span></p>
  </div>
</nav>
<main class="frame">
  <p id="failed" role="alert" hidden></p>
  <div class="totals">
    ${headline('devices', 'Device days')}
    ${headline('started', 'Games started')}
    ${headline('real', 'Real games')}
    ${headline('towns', 'Towns shared')}
    ${headline('links', 'Script links made')}
    ${headline('errors', 'Errors')}
  </div>
  <div class="grid">
    ${card('daily', 'Daily activity', 'wide')}
    ${card('languages', 'Languages')}
  </div>
  <div class="group" id="games">
    <div class="band">
      <h2>Games</h2>
      <button id="filters" aria-expanded="false" aria-controls="thresholds">${icon('filter')}<span id="filter-label">Real game filters</span></button>
      <div class="choices" role="group" aria-label="Games in the charts">
        <button data-games="real" aria-pressed="true">Real games</button>
        <button data-games="all" aria-pressed="false">All games</button>
      </div>
    </div>
    <div class="fields" id="thresholds" hidden>
      ${threshold('seats', 'Players')}
      ${threshold('nights', 'Last night')}
      ${threshold('minutes', 'Play time')}
      ${threshold('named', 'Named seats')}
      ${threshold('actions', 'Actions')}
      ${threshold('deaths', 'Deaths')}
      <p>Real games meet all six minimums. These filters also apply to the real game total and daily chart.</p>
      <button class="reset" id="reset">Reset filters</button>
    </div>
    <div class="grid">
      ${card('scripts', 'Scripts played')}
      ${card('players', 'Players per game')}
      ${card('winners', 'Winners')}
    </div>
    <div class="grid halves">
      ${card('length', 'Play time and nights')}
      ${card('signs', 'Signs of a real game')}
    </div>
  </div>
  <div class="group" id="devices">
    <div class="band"><h2>Devices</h2></div>
    <div class="grid">
      ${card('devices', 'Devices and windows', 'wide')}
      <div class="stack">
        ${card('countries', 'Countries')}
        ${card('colours', 'Grimoire style')}
      </div>
    </div>
  </div>
  <div class="group" id="features">
    <div class="band"><h2>Features</h2></div>
    <div class="grid halves">
      ${card('features', 'Features used <small>Share of games</small>')}
      ${card('characters', 'Characters in play <small>Top 30 by games</small>')}
      ${card('counters', 'Every counter', 'full')}
    </div>
  </div>
  <div class="group" id="errors">
    <div class="band"><h2>Errors and builds</h2></div>
    <div class="grid halves">
      ${card('errors', 'Errors <small>Newest build first</small>', 'full')}
      ${card('builds', 'Builds in use')}
      ${card('shelf', 'Script links on the shelf')}
    </div>
  </div>
</main>
<script nonce="${nonce}">${script}</script>
</body>
</html>
`
