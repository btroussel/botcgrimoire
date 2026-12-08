// The admin (docs/admin.md): /admin, a page that draws the usage counts, and /api/admin/stats, the
// JSON it draws them from. Neither is in the app's bundle or in dist/: the Worker answers both,
// and only once the request carries Cloudflare Access's word for an allowed address, checked here
// again whatever the dashboard says.
import { local } from '../origin'
import { accessCheck, accessConfig } from './access'
import { adminPage, pageHeaders } from './page'
import { sampleResults, sampleShelf } from './sample'
import type { QueryName, Result, Section, ShelfStats } from './stats'
import { analyticsApi, queryNames, readStatsQuery, runStats, serverDay, shapeStats } from './stats'

// Secrets, set with `wrangler secret put` or in the dashboard, never in wrangler.jsonc: nothing that
// names the maintainer sits in the public repository, and a deploy never overwrites them.
export interface AdminEnv {
  readonly ACCESS_TEAM_DOMAIN?: string
  readonly ACCESS_AUD?: string
  readonly ADMIN_EMAILS?: string
  readonly ANALYTICS_ACCOUNT_ID?: string
  readonly ANALYTICS_TOKEN?: string
  // Set only by a developer, in .dev.vars or with `wrangler dev --var ADMIN_LOCAL:1`.
  readonly ADMIN_LOCAL?: string
}

export interface AdminRuntime {
  readonly fetch: (url: string, init?: RequestInit) => Promise<Response>
  readonly now: () => number
}

export const isAdminPath = (pathname: string): boolean =>
  pathname === '/admin' || pathname.startsWith('/admin/') || pathname === '/api/admin' || pathname.startsWith('/api/admin/')

const shut = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
}
const plain = (status: number, text: string) => new Response(text, { status, headers: { ...shut, 'Content-Type': 'text/plain; charset=utf-8' } })
const json = (body: string) => new Response(body, { status: 200, headers: { ...shut, 'Content-Type': 'application/json; charset=utf-8' } })

// A minute's memory of an answer spares the free plan's daily queries when the page is reloaded.
const memoFor = 60_000

export const adminRoutes = (runtime: AdminRuntime) => {
  const check = accessCheck({ fetch: url => runtime.fetch(url), now: runtime.now })
  const memo = new Map<string, { readonly at: number; readonly body: string }>()

  const stats = async (url: URL, env: AdminEnv, sample: boolean, shelf: () => Promise<ShelfStats>): Promise<Response> => {
    const query = readStatsQuery(url.searchParams)
    if (!query) return plain(400, 'Bad request')
    const today = serverDay(runtime.now())
    const api = analyticsApi(env, runtime.fetch)
    const key = `${query.days}|${query.locale}|${sample}`
    const kept = memo.get(key)
    if (kept && runtime.now() - kept.at < memoFor) return json(kept.body)
    const missing = { error: 'Analytics is not set up: the Worker has no ANALYTICS_ACCOUNT_ID or ANALYTICS_TOKEN secret.' }
    const [results, shelved] = await Promise.all([
      sample ? sampleResults(query, today)
        : api ? runStats(api, query, today)
        : Object.fromEntries(queryNames.map(name => [name, missing])) as Record<QueryName, Result>,
      sample ? sampleShelf(today) : shelf().then((value): Section<ShelfStats> => value, () => ({ error: 'The shelf could not be read.' })),
    ])
    const body = JSON.stringify(shapeStats(query, today, results, shelved, new Date(runtime.now()).toISOString(), sample))
    if (Object.values(results).every(result => !('error' in result))) memo.set(key, { at: runtime.now(), body })
    return json(body)
  }

  return async (request: Request, url: URL, env: AdminEnv, shelf: () => Promise<ShelfStats>): Promise<Response> => {
    // The developer's own machine skips Access, which cannot stand in front of it. This cannot open
    // on the site: a request to the custom domain always has that domain as its hostname, never
    // localhost, and ADMIN_LOCAL is in no deployed configuration, only a developer's .dev.vars or
    // command line.
    const bypass = local(url.hostname) && env.ADMIN_LOCAL === '1'
    if (!bypass) {
      const config = accessConfig(env)
      if (!config) return plain(503, 'Admin is not set up')
      if (!(await check(request.headers.get('Cf-Access-Jwt-Assertion'), config))) return plain(403, 'Forbidden')
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Method not allowed')
    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
      return new Response(adminPage(nonce), { status: 200, headers: { ...shut, ...pageHeaders(nonce) } })
    }
    if (url.pathname === '/api/admin/stats') {
      // Sample data only where there is no store to ask: a local server with no analytics secrets.
      const sample = bypass && !analyticsApi(env, runtime.fetch)
      return stats(url, env, sample, shelf)
    }
    return plain(404, 'Not found')
  }
}
