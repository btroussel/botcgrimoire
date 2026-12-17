// A character's own page on the official wiki, read when the Storyteller opens its card and the
// device is online. The wiki answers any origin, so the page comes straight from it and nothing
// passes through our Worker. Only the sections a Storyteller reads while running a character are
// kept, as plain text: no markup from the page reaches the screen. The page is in English. A
// failed read leaves the card with its link alone, and the next opening tries again.
import type { CharacterId } from '../../content'
import { character, characters } from '../../content'

export type WikiSectionKey = 'summary' | 'howToRun' | 'examples'
export interface WikiLine { readonly text: string; readonly bullet: boolean }
export interface WikiSection { readonly key: WikiSectionKey; readonly lines: readonly WikiLine[] }

const origin = 'https://wiki.bloodontheclocktower.com'
const headlines = new Map<string, WikiSectionKey>([['Summary', 'summary'], ['How_to_Run', 'howToRun'], ['Examples', 'examples']])
const mostExamples = 4

const title = (id: CharacterId) => character(id).name.replace(/ /g, '_')

// Bundled characters only: a homebrew one has no page there.
export const wikiPage = (id: CharacterId): string | undefined => characters.has(id)
  ? `${origin}/${encodeURIComponent(title(id))}`
  : undefined

const sectionsOf = (html: string): readonly WikiSection[] => {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const found = new Map<WikiSectionKey, WikiLine[]>()
  let current: WikiLine[] | undefined
  for (const element of doc.querySelectorAll('h2, p, li')) {
    if (element.tagName === 'H2') {
      const key = headlines.get(element.querySelector('.mw-headline')?.id ?? '')
      current = key ? found.get(key) ?? [] : undefined
      if (key && current && !found.has(key)) found.set(key, current)
      continue
    }
    if (!current || (element.tagName === 'P' && element.closest('li'))) continue
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (text) current.push({ text, bullet: element.tagName === 'LI' })
  }
  // The summary opens with the ability in quotes, which the card already shows.
  const summary = found.get('summary')
  if (summary?.[0]?.text.startsWith('"')) summary.shift()
  const examples = found.get('examples')
  if (examples) examples.splice(mostExamples)
  return [...headlines.values()].flatMap(key => {
    const lines = found.get(key)
    return lines?.length ? [{ key, lines }] : []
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
