// Who may open the admin (docs/admin.md). Cloudflare Access stands in front of /admin and
// /api/admin with a policy for the maintainer's address, and the Worker checks Access's word again
// itself, so a mistake in the dashboard does not open the page: the signed token Access adds to
// every request it lets through must verify against the configured team's keys, be meant for the
// configured application, be current, and name an allowed address.
//
// Every failure is the same false, and nothing here throws or logs: a malformed token, a key the
// team never published and an address not on the list look alike from outside.

export interface AccessConfig {
  readonly teamDomain: string // https://<team>.cloudflareaccess.com
  readonly aud: string // the Access application's audience tag
  readonly emails: readonly string[] // lower case
}

export interface AccessRuntime {
  readonly fetch: (url: string) => Promise<Response>
  readonly now: () => number
}

// The secrets as set on the Worker, or nothing when one is missing or not in the shape it must
// have: the admin then stays shut.
export const accessConfig = (env: { readonly ACCESS_TEAM_DOMAIN?: string | undefined; readonly ACCESS_AUD?: string | undefined; readonly ADMIN_EMAILS?: string | undefined }): AccessConfig | undefined => {
  const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim().replace(/\/+$/, '') ?? ''
  const aud = env.ACCESS_AUD?.trim() ?? ''
  const emails = (env.ADMIN_EMAILS ?? '').split(',').map(email => email.trim().toLowerCase()).filter(email => email.includes('@'))
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(teamDomain) || aud === '' || emails.length === 0) return undefined
  return { teamDomain, aud, emails }
}

// A clock a little off on either side is no reason to turn the maintainer away.
const leeway = 60
// Access publishes two keys and rotates them every few weeks, keeping the old one valid for days.
const keysLast = 10 * 60 * 1000
const refetchAfter = 10 * 1000
const longestToken = 16_384

type Keys = ReadonlyMap<string, CryptoKey>
interface Fetched { readonly keys: Keys; readonly at: number }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const fromBase64url = (text: string): Uint8Array | undefined => {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return undefined
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
    return Uint8Array.from(binary, c => c.charCodeAt(0))
  } catch {
    return undefined
  }
}

const jsonOf = (bytes: Uint8Array | undefined): Record<string, unknown> | undefined => {
  if (!bytes) return undefined
  try {
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    return isRecord(value) ? value : undefined
  } catch {
    return undefined
  }
}

const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const

// The team's published keys that can check an RS256 signature, by their id.
const importKeys = async (body: unknown): Promise<Keys> => {
  const keys = new Map<string, CryptoKey>()
  if (!isRecord(body) || !Array.isArray(body.keys)) return keys
  for (const jwk of body.keys) {
    if (!isRecord(jwk) || jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || typeof jwk.n !== 'string' || typeof jwk.e !== 'string') continue
    if (jwk.alg !== undefined && jwk.alg !== 'RS256') continue
    if (jwk.use !== undefined && jwk.use !== 'sig') continue
    try {
      keys.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, rsa, false, ['verify']))
    } catch { /* a key that does not import checks nothing */ }
  }
  return keys
}

// The check, with its own memory of the team's keys: worker/index.ts keeps one for the life of the
// isolate, and each test makes its own.
export const accessCheck = (runtime: AccessRuntime) => {
  const fetched = new Map<string, Fetched>()

  const load = async (teamDomain: string): Promise<Fetched | undefined> => {
    try {
      const response = await runtime.fetch(`${teamDomain}/cdn-cgi/access/certs`)
      if (!response.ok) return undefined
      const keys = await importKeys(await response.json())
      const loaded = { keys, at: runtime.now() }
      fetched.set(teamDomain, loaded)
      return loaded
    } catch {
      return undefined
    }
  }

  // A key id the remembered keys lack sends for them again, once and not more often than every few
  // seconds, so a rotation is picked up at once and a made-up id cannot make every request fetch.
  const keyFor = async (teamDomain: string, kid: string): Promise<CryptoKey | undefined> => {
    let known = fetched.get(teamDomain)
    let sent = false
    if (!known || runtime.now() - known.at > keysLast) {
      known = await load(teamDomain) ?? known
      sent = true
    }
    if (!known) return undefined
    const key = known.keys.get(kid)
    if (key || sent || runtime.now() - known.at < refetchAfter) return key
    return (await load(teamDomain))?.keys.get(kid)
  }

  return async (token: string | null | undefined, config: AccessConfig): Promise<boolean> => {
    try {
      if (typeof token !== 'string' || token.length > longestToken) return false
      const parts = token.split('.')
      if (parts.length !== 3 || parts.some(part => part === '')) return false
      const [head, body, signature] = parts as [string, string, string]
      const header = jsonOf(fromBase64url(head))
      const claims = jsonOf(fromBase64url(body))
      const signed = fromBase64url(signature)
      // RS256 exactly: a token that names none, or a shared-secret algorithm, is not Access's.
      if (!header || !claims || !signed || header.alg !== 'RS256' || typeof header.kid !== 'string') return false
      const now = runtime.now() / 1000
      if (claims.iss !== config.teamDomain) return false
      const aud = claims.aud
      if (!(aud === config.aud || (Array.isArray(aud) && aud.includes(config.aud)))) return false
      if (typeof claims.exp !== 'number' || claims.exp + leeway <= now) return false
      if (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || claims.nbf - leeway > now)) return false
      if (typeof claims.email !== 'string' || !config.emails.includes(claims.email.trim().toLowerCase())) return false
      const key = await keyFor(config.teamDomain, header.kid)
      if (!key) return false
      return await crypto.subtle.verify(rsa, key, signed as BufferSource, new TextEncoder().encode(`${head}.${body}`) as BufferSource)
    } catch {
      return false
    }
  }
}
