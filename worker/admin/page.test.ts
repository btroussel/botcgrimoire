import { adminPage, pageHeaders } from './page'
import { sampleResults, sampleShelf } from './sample'
import type { Stats } from './stats'
import { shapeStats } from './stats'

const nonce = 'bm9uY2Vub25jZW5vbmNlMQ=='
const html = adminPage(nonce)
const script = /<script nonce="[^"]+">([\s\S]*)<\/script>/.exec(html)![1]!

describe('the admin page', () => {
  it('lets only its own style and script run, and fetches nothing elsewhere', () => {
    const policy = pageHeaders(nonce)['Content-Security-Policy']!
    expect(policy.split('; ')).toEqual([
      "default-src 'none'", `script-src 'nonce-${nonce}'`, `style-src 'nonce-${nonce}'`, "connect-src 'self'", "img-src data:", "font-src data:",
      "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    ])
    expect(html.match(/<script\b/g)).toHaveLength(1)
    expect(html.match(/<style\b/g)).toHaveLength(1)
    expect(html).toContain(`<script nonce="${nonce}">`)
    expect(html).toContain(`<style nonce="${nonce}">`)
    // The SVG namespace isn't a request. Links stay on the page and the art and fonts are inline.
    expect(html.replace("createElementNS('http://www.w3.org/2000/svg', tag)", '')).not.toMatch(/https?:\/\//)
    expect(html).not.toMatch(/\s(src|style|on[a-z]+)="|href="(?!data:,"|#[a-z]+")/)
    expect(html).not.toMatch(/@import|url\((?!"data:(image\/svg\+xml|font\/woff2);base64,)/)
  })

  it('writes data as text, never as markup', () => {
    expect(script).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|setAttribute\('style/)
    // It parses: compiled here, never run.
    expect(() => new Function(script)).not.toThrow()
  })

  it('keeps to the house style: no dash a person would read as one', () => {
    expect(html).not.toMatch(/[\u2013\u2014]/)
  })
})

// Just enough of a document for the page's script, which keeps a record of every element made.
class FakeNode {}
class Text extends FakeNode {
  constructor(readonly data: string) { super() }
  get textContent() { return this.data }
}
class FakeElement extends FakeNode {
  children: (FakeElement | Text)[] = []
  className = ''
  id = ''
  title = ''
  value = ''
  hidden = false
  style: Record<string, string> = {}
  dataset: Record<string, string> = {}
  attributes = new Map<string, string>()
  listeners = new Map<string, () => void>()
  constructor(readonly tagName: string) { super() }
  get textContent(): string { return this.children.map(child => child.textContent).join('') }
  set textContent(text: string) { this.children = [new Text(text)] }
  get firstChild() { return this.children[0] }
  append(...nodes: (FakeElement | Text | string)[]) { for (const node of nodes) this.children.push(typeof node === 'string' ? new Text(node) : node) }
  replaceChildren(...nodes: (FakeElement | Text | string)[]) { this.children = []; this.append(...nodes) }
  setAttribute(name: string, value: string) { this.attributes.set(name, value) }
  removeAttribute(name: string) { this.attributes.delete(name) }
  addEventListener(name: string, listener: () => void) { this.listeners.set(name, listener) }
  all(): FakeElement[] { return this.children.flatMap(child => child instanceof FakeElement ? [child, ...child.all()] : []) }
  matches(selector: string) {
    if (selector.startsWith('#')) return this.id === selector.slice(1)
    if (selector.startsWith('.')) return this.className.split(' ').includes(selector.slice(1))
    if (selector === '[data-days]') return 'days' in this.dataset
    if (selector === '[data-games]') return 'games' in this.dataset
    return this.tagName === selector.toUpperCase()
  }
  querySelectorAll(selector: string): FakeElement[] {
    const [first, ...rest] = selector.split(' ')
    let found = this.all().filter(each => each.matches(first!))
    for (const part of rest) found = found.flatMap(each => each.all().filter(inner => inner.matches(part)))
    return found
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null }
}

// The page's skeleton, read from its own markup.
const makeDocument = () => {
  const made: string[] = []
  const body = new FakeElement('BODY')
  const element = (tag: string, props: Partial<FakeElement> = {}) => Object.assign(new FakeElement(tag.toUpperCase()), props)
  for (const [, days] of html.matchAll(/data-days="(\d+)"/g)) body.append(element('button', { className: 'pill', dataset: { days: days! } }))
  for (const [, games] of html.matchAll(/data-games="(\w+)"/g)) body.append(element('button', { className: 'pill', dataset: { games: games! } }))
  for (const [, id] of html.matchAll(/<select id="([^"]+)"/g)) body.append(element('select', { id: id! }))
  for (const [, tag, id] of html.matchAll(/<(button|p|div|span) [^>]*?\bid="([^"]+)"/g)) body.append(element(tag!, { id: id! }))
  for (const [, classes, id] of html.matchAll(/<section class="([^"]+)" id="([^"]+)">/g)) {
    const section = element('section', { className: classes!, id: id! })
    if (classes!.includes('tile')) section.append(element('p', { className: 'v' }), element('p', { className: 'd' }))
    else section.append(element('div', { className: 'body' }))
    body.append(section)
  }
  const createElement = (tag: string) => { made.push(tag); return new FakeElement(tag.toUpperCase()) }
  const document = {
    body,
    addEventListener: body.addEventListener.bind(body),
    getElementById: (id: string) => body.querySelector(`#${id}`),
    querySelector: (selector: string) => body.querySelector(selector),
    querySelectorAll: (selector: string) => body.querySelectorAll(selector),
    createElement,
    createElementNS: (_: string, tag: string) => createElement(tag),
  }
  return { document, body, made }
}

const run = async (stats: unknown, search = '?days=7') => {
  const { document, body, made } = makeDocument()
  const asked: string[] = []
  const addresses: string[] = []
  // The page's globals, handed in by name; the rest are this runtime's own.
  const globals = {
    document, Node: FakeNode,
    location: { search, pathname: '/admin', hash: '' },
    history: { replaceState: (_: unknown, __: string, address: string) => { addresses.push(address) } },
    fetch: async (url: string) => { asked.push(url); return Response.json(stats) },
  }
  new Function(...Object.keys(globals), script)(...Object.values(globals))
  for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0))
  return { body, made, asked, addresses, text: (id: string) => body.querySelector(`#${id}`)!.textContent }
}

const today = '2026-12-07'
const sample = (over: Partial<Stats> = {}): Stats => ({
  ...shapeStats({ days: 7, locale: '' }, today, sampleResults({ days: 7, locale: '' }, today), sampleShelf(today), '2026-12-07T12:00:00.000Z', true),
  ...over,
})

describe('the page drawing the overview', () => {
  it('asks for the range in the address and draws every card', async () => {
    const { asked, addresses, text, body } = await run(sample())
    expect(asked).toEqual(['/api/admin/stats?days=7'])
    expect(addresses).toEqual(['/admin?days=7'])
    expect(body.querySelector('#sample')!.hidden).toBe(false)
    expect(text('tile-started')).toMatch(/^\d{1,3}(,\d{3})*\u25B2|^\d{1,3}(,\d{3})*\u25BC/)
    expect(text('card-scripts')).toContain('Trouble Brewing')
    expect(text('card-errors')).toContain("Cannot read properties of undefined (reading 'seat')")
    expect(text('card-errors')).toContain('Other, iOS, phone, browser tab, United States: 3')
    expect(text('card-shelf')).toContain('1,284')
    for (const section of body.querySelectorAll('section')) expect(section.textContent).not.toMatch(/Loading|Could not load/)
  })

  it('counts the app\'s errors on the tile and folds away what browsers threw', async () => {
    const stats = sample()
    if ('error' in stats.errors) throw new Error(stats.errors.error)
    const { text, body } = await run(stats)
    expect(text('tile-errors')).toMatch(new RegExp('^' + stats.errors.app + '.*' + stats.errors.outside + ' from browsers'))
    const folded = body.querySelector('#card-errors details')!
    expect(folded.querySelector('summary')!.textContent).toBe(stats.errors.outside + ' from a browser or an extension, not the app')
    expect(folded.textContent).toContain('zaloJSV2 is not defined')
    expect(folded.textContent).toContain('Failed to connect to MetaMask')
    expect(folded.textContent).not.toContain("reading 'seat'")
    const shown = body.querySelectorAll('#card-errors .table')[0]!
    expect(shown.textContent).toContain("reading 'seat'")
    expect(shown.textContent).not.toContain('zaloJSV2')
  })

  it('scales percentages to the total and counts to the largest row', async () => {
    const { body } = await run(sample({
      places: { country: [{ key: 'FR', n: 6 }, { key: 'ES', n: 4 }], colour: [] },
      languages: { rows: [{ key: 'es', devices: 6, games: 4 }, { key: 'es-419', devices: 4, games: 2 }] },
    }))
    const widths = (card: string) => body.querySelectorAll('#card-' + card + ' .bar').map(bar => bar.style.width)
    expect(widths('countries')).toEqual(['60%', '40%'])
    expect(widths('languages')).toEqual(['100%', '50%'])
    expect(new Set(body.querySelectorAll('#card-languages .row').map(row => row.firstChild!.textContent)).size).toBe(2)
  })

  it('writes what a device sent as text', async () => {
    const hostile = '<img src=x onerror="alert(1)">'
    const stats = sample()
    if ('error' in stats.errors || 'error' in stats.characters) throw new Error('the sample failed')
    const { made, text } = await run(sample({
      errors: { ...stats.errors, rows: [{ name: 'TypeError', message: hostile, at: '', area: 'game', kind: 'error', build: 'bef17b8', n: 1, app: true,
        seen: [{ device: 'phone', mode: 'tab', browser: hostile, system: 'ios', country: 'XX', n: 1 }] }] },
      characters: { rows: [{ key: '<b>imp</b>', n: 3 }] },
    }))
    expect(text('card-errors')).toContain(hostile + ', iOS, phone, browser tab, Unknown: 1')
    expect(text('card-characters')).toContain('<b>imp</b>')
    expect(new Set(made)).toEqual(new Set(['div', 'span', 'p', 'h3', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'option', 'strong',
      'details', 'summary', 'input', 'label', 'svg', 'polyline']))
  })

  it('shows a failed query in its own card and an empty one as having no data', async () => {
    const stats = sample({ starts: { error: 'The SQL API answered 422: <script>' }, characters: { rows: [] } })
    const { text } = await run(stats, '?days=28&locale=fr&games=all')
    expect(text('card-scripts')).toBe('Could not load: The SQL API answered 422: <script>')
    expect(text('card-players')).toContain('Could not load')
    expect(text('card-characters')).toBe('No data yet')
    const real = await run(sample({ ends: { error: 'timeout' } }), '?days=28')
    expect(real.text('tile-real')).toBe('Could not load')
    expect(real.body.querySelectorAll('#card-daily polyline')).toHaveLength(2)
    for (const id of ['card-scripts', 'card-players', 'card-length', 'card-winners']) expect(real.text(id)).toBe('Could not load: timeout')
  })
})

describe('the real games of the page', () => {
  const game = (seats: string, nights: string, minutes: string, n: number, winner = 'good', script = 'tb') =>
    ({ day: today, left: false, script, seats, nights, minutes, winner, named: 'all', actions: '100-199', deaths: '4-6', n, joined: 0 })
  const games = [
    game('8-10', '4', '60-90', 5), { ...game('5-7', '2', '15-30', 2, 'none', 'bmr'), left: true, named: 'some', actions: '25-49', deaths: '2-3', joined: 1 },
    // Try-outs: too short, a table too small, never past the first night.
    { ...game('8-10', '3', '0-15', 4), named: 'none', actions: '10-24', deaths: '1' }, game('1-4', '5', '60-90', 1),
    // Described before the app sent the newer facts.
    { ...game('11-13', '1', '30-60', 3, 'none'), named: '', actions: '', deaths: '' },
  ]
  const stats = () => sample({ ends: { games } })

  it('counts the finished games that pass the thresholds, beside all of them', async () => {
    const { text, body, asked } = await run(stats())
    expect(text('tile-real')).toBe('7of 15 finished or left')
    expect(text('card-scripts')).toMatch(/Trouble Brewing5Bad Moon Rising2.*7 real games\./)
    expect(text('card-players')).toContain('5 to 7 players2')
    // The game left without an ending is a real game with no winner to show.
    expect(text('card-winners')).toContain('Good100%')
    expect(text('card-winners')).toContain('5 real games with an ending.')
    expect(text('card-signs')).toMatch(/Seats with a typed nameNone0Some2Most0All5/)
    expect(text('card-signs')).toContain('1 of these 7 real games shared a town that another screen joined.')
    expect(body.querySelector('#card-daily input')!.attributes.get('aria-valuetext')).toMatch(/^7 Dec, Devices \d+, Games started \d+, Real games 7$/)
    expect(body.querySelector('#min-named')!.textContent).toBe('Any namesSome namesMost namesAll names')
    expect(body.querySelector('#min-deaths')!.textContent).toBe('Any deaths1+ dead2+ dead4+ dead7+ dead')
    expect(body.querySelector('#min-seats')!.value).toBe('5')
    expect(body.querySelector('#min-seats')!.textContent).toBe('Any table5+ players8+ players11+ players14+ players16+ players')
    expect(body.querySelector('#min-nights')!.value).toBe('2')
    expect(body.querySelector('#min-minutes')!.value).toBe('15')
    expect(asked).toHaveLength(1)
  })

  it('moves a threshold and shows all games without asking again', async () => {
    const { text, body, asked, addresses } = await run(stats())
    const minutes = body.querySelector('#min-minutes')!
    minutes.value = '0'
    minutes.listeners.get('change')!()
    expect(text('tile-real')).toMatch(/^11of 15 finished/)
    expect(addresses.at(-1)).toBe('/admin?days=7&minutes=0')
    // Most seats named: the try-out with no names goes, and so does the game left with only some.
    const named = body.querySelector('#min-named')!
    named.value = '2'
    named.listeners.get('change')!()
    expect(text('tile-real')).toMatch(/^5of 15 finished/)
    named.value = '0'
    named.listeners.get('change')!()
    const all = body.querySelectorAll('[data-games]').find(pill => pill.dataset.games === 'all')!
    all.listeners.get('click')!()
    expect(all.attributes.get('aria-pressed')).toBe('true')
    expect(text('tile-real')).toMatch(/^11of 15 finished/)
    expect(text('card-length')).toContain('Every game finished or left, try-outs included.')
    expect(text('card-scripts')).toContain('Every game started, try-outs included.')
    expect(addresses.at(-1)).toBe('/admin?days=7&minutes=0&games=all')
    body.querySelector('#reset')!.listeners.get('click')!()
    expect(minutes.value).toBe('15')
    expect(text('tile-real')).toBe('7of 15 finished or left')
    expect(addresses.at(-1)).toBe('/admin?days=7&games=all')
    expect(asked).toEqual(['/api/admin/stats?days=7'])
  })

  it('reads the thresholds from the address, held to a range the app knows', async () => {
    const { text, body } = await run(stats(), '?days=7&seats=9&nights=0&minutes=45')
    expect(body.querySelector('#min-seats')!.value).toBe('8')
    expect(body.querySelector('#min-minutes')!.value).toBe('30')
    // 8 seats or more and 30 minutes or more: the long game at 8 to 10 and the one stuck on night 1.
    expect(text('tile-real')).toMatch(/^8of 15 finished/)
  })
})
