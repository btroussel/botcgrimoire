// A character's own page on the official wiki, read when the Storyteller opens its card and the
// device is online. The wiki answers any origin, so the page comes straight from it and nothing
// passes through our Worker. Only the sections a Storyteller reads while running a character are
// kept, as plain text: no markup from the page reaches the screen. The page is in English. A
// failed read leaves the card with its link alone, and the next opening tries again.
import type { CharacterId, Team } from '../../content'
import { character, characters } from '../../content'

export type WikiSectionKey = 'summary' | 'howToRun' | 'examples'
// A run of a line's text, a character's name or a team word carrying its team for the colour.
export interface WikiRun { readonly text: string; readonly team?: Team }
export interface WikiLine { readonly runs: readonly WikiRun[]; readonly bullet: boolean }
export interface WikiSection { readonly key: WikiSectionKey; readonly lines: readonly WikiLine[] }

const origin = 'https://wiki.bloodontheclocktower.com'
// In the order the card shows them: what it does, then examples, then how to run it.
const headlines = new Map<string, WikiSectionKey>([['Summary', 'summary'], ['Examples', 'examples'], ['How_to_Run', 'howToRun']])
const mostExamples = 4

const title = (id: CharacterId) => character(id).name.replace(/ /g, '_')

// Bundled characters only: a homebrew one has no page there.
export const wikiPage = (id: CharacterId): string | undefined => characters.has(id)
  ? `${origin}/${encodeURIComponent(title(id))}`
  : undefined

// The page is English, so names are matched in English, longest first, whole words only.
const teamWords: readonly (readonly [string, Team])[] = [['Townsfolk', 'townsfolk'], ['Outsiders', 'outsider'], ['Outsider', 'outsider'],
  ['Minions', 'minion'], ['Minion', 'minion'], ['Demons', 'demon'], ['Demon', 'demon']]
let names: { readonly pattern: RegExp; readonly team: ReadonlyMap<string, Team> } | undefined
const runsOf = (text: string): readonly WikiRun[] => {
  if (!names) {
    const all = [...[...characters.values()].map(c => [c.name, c.team] as const).filter(([name]) => name.length > 1), ...teamWords]
      .sort((a, b) => b[0].length - a[0].length)
    const escaped = all.map(([name]) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    names = { pattern: new RegExp(`\\b(${escaped.join('|')})\\b`, 'g'), team: new Map(all) }
  }
  const runs: WikiRun[] = []
  let at = 0
  for (const match of text.matchAll(names.pattern)) {
    const name = match[1]!
    if (match.index > at) runs.push({ text: text.slice(at, match.index) })
    const team = names.team.get(name)
    runs.push(team ? { text: name, team } : { text: name })
    at = match.index + name.length
  }
  if (at < text.length) runs.push({ text: text.slice(at) })
  return runs
}

const sectionsOf = (html: string): readonly WikiSection[] => {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const found = new Map<WikiSectionKey, { text: string; bullet: boolean }[]>()
  let current: { text: string; bullet: boolean }[] | undefined
  let key: WikiSectionKey | undefined
  for (const element of doc.querySelectorAll('h2, p, li')) {
    if (element.tagName === 'H2') {
      key = headlines.get(element.querySelector('.mw-headline')?.id ?? '')
      current = key ? found.get(key) ?? [] : undefined
      if (key && current && !found.has(key)) found.set(key, current)
      continue
    }
    if (!current || (element.tagName === 'P' && element.closest('li'))) continue
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
    // Each example is its own short paragraph on the page, read best as a list.
    if (text) current.push({ text, bullet: element.tagName === 'LI' || key === 'examples' })
  }
  // The summary opens with the ability in quotes, which the card already shows.
  const summary = found.get('summary')
  if (summary?.[0]?.text.startsWith('"')) summary.shift()
  const examples = found.get('examples')
  if (examples) examples.splice(mostExamples)
  return [...headlines.values()].flatMap(key => {
    const lines = found.get(key)
    return lines?.length ? [{ key, lines: lines.map(line => ({ runs: runsOf(line.text), bullet: line.bullet })) }] : []
  })
}

const read = new Map<CharacterId, Promise<readonly WikiSection[]>>()

export const readWiki = (id: CharacterId): Promise<readonly WikiSection[]> => {
  const known = read.get(id)
  if (known) return known
  const url = `${origin}/api.php?action=parse&page=${encodeURIComponent(title(id))}&prop=text&format=json`
    + '&formatversion=2&redirects=1&disablelimitreport=1&disableeditsection=1&origin=*'
  const reading = fetch(url, { credentials: 'omit' })
    .then(response => response.ok ? response.json() as Promise<{ parse?: { text?: string } }> : Promise.reject(new Error(String(response.status))))
    .then(body => sectionsOf(body.parse?.text ?? ''))
  reading.catch(() => read.delete(id))
  read.set(id, reading)
  return reading
}
