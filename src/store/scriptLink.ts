// A custom script carried in a link (docs/app.md, Links that carry the script): the script file
// rides in the address fragment, which a browser never sends to the host. The app made such links
// before the site kept scripts, and the official Script Tool still makes its own, so both are read
// here and open offline. Sharing now creates a short link instead (scriptShare.ts).
import type { CustomScript } from '../content'
import { embeddedLogo } from '../content'

export const linkKey = '#script='

const isEmbedded = (image: unknown): boolean =>
  (typeof image === 'string' ? [image] : Array.isArray(image) ? image : []).some((src) => typeof src === 'string' && src.startsWith('data:'))

// A script that embeds images of its own, a homebrew character's icon or the script's logo, also
// offers its file to the device's share sheet.
export const hasEmbeddedArt = (script: CustomScript): boolean => script.items.some((item) => typeof item !== 'string' && 'image' in item && isEmbedded(item.image))

export const hasEmbeddedLogo = (script: CustomScript): boolean => embeddedLogo(script) !== undefined

// A shared link inflates to a few kilobytes. One made by hand to inflate without end is refused
// at this size rather than filling the page's memory.
const maxFile = 5_000_000

const inflate = async (bytes: Uint8Array, format: CompressionFormat = 'deflate-raw'): Promise<Uint8Array> => {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream(format)).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxFile) {
      await reader.cancel()
      throw new RangeError('a script link past the size limit')
    }
    chunks.push(value)
  }
  const file = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    file.set(chunk, at)
    at += chunk.length
  }
  return file
}

const fromBase64url = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

// The official Script Tool's link, which botcscripts.com makes too: the file gzipped, in base64,
// in a `script` query parameter that the tool escapes once and the address escapes again. It
// carries the whole script as ours does, so it opens offline.
const toolLink = /[?&]script=([\w%+/=-]+)/

const unescaped = (text: string): string => {
  let out = text
  for (let i = 0; i < 3 && out.includes('%'); i++) out = decodeURIComponent(out)
  return out
}

const utf8 = (bytes: Uint8Array): string => new TextDecoder('utf-8', { fatal: true }).decode(bytes)

// The file text a link carries, ours or the Script Tool's, from a whole address or the fragment
// alone, with whatever a message put around it, such as the full stop that ends a sentence;
// nothing when the text holds no script link. A link cut short rejects, so the caller can tell
// it from no link at all.
export const linkedScriptText = async (link: string): Promise<string | undefined> => {
  const at = link.indexOf(linkKey)
  if (at >= 0) {
    const payload = /^[\w-]*/.exec(link.slice(at + linkKey.length))?.[0] ?? ''
    return utf8(await inflate(fromBase64url(payload)))
  }
  const tool = toolLink.exec(link)?.[1]
  if (tool === undefined) return undefined
  return utf8(await inflate(fromBase64url(unescaped(tool).replace(/ /g, '+')), 'gzip'))
}
