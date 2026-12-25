import { adminPage } from './page'
import { sampleResults, sampleShelf } from './sample'
import type { Stats } from './stats'
import { shapeStats } from './stats'

const nonce = 'bm9uY2Vub25jZW5vbmNlMQ=='
const html = adminPage(nonce)
const script = /<script nonce="[^"]+">([\s\S]*)<\/script>/.exec(html)![1]!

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
})
