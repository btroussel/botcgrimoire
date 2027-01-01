import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { test } from 'node:test'
import { createHash, webcrypto } from 'node:crypto'

const root = new URL('../dist/', import.meta.url)
const script = await readFile(new URL('sw.js', root), 'utf8')
const origin = 'https://botcgrimoire.test'
const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
const bytesOf = async (response) => Buffer.from(await response.arrayBuffer())
const responseOf = (value) => value instanceof Response ? value.clone() : new Response(value)

function worker({ failDownload = false, failCacheRead = false, source = script, files, browserCache = new Map(),
  storage = new Map([['unrelated', new Map()], ['botc-grimoire-old', new Map()]]) } = {}) {
  const handlers = {}
  const network = []
  const puts = []
  let offline = false
  let inFlight = 0
  let peak = 0
  let skipped = false
  let claimed = false
  const key = (request) => new URL(typeof request === 'string' ? request : request.url, origin).pathname
  const caches = {
    keys: async () => [...storage.keys()],
    delete: async (name) => storage.delete(name),
    open: async (name) => {
      if (!storage.has(name)) storage.set(name, new Map())
      const cache = storage.get(name)
      return {
        put: async (request, response) => {
          const url = key(request)
          puts.push({ cache: name, url })
          cache.set(url, response.clone())
        },
        match: async (request) => {
          if (failCacheRead) throw new Error('cache unavailable')
          return cache.has(key(request)) ? responseOf(cache.get(key(request))) : undefined
        },
        keys: async () => [...cache.keys()].map((pathname) => new Request(origin + pathname)),
        delete: async (request) => cache.delete(key(request)),
      }
    },
  }
  vm.runInNewContext(source, {
    URL, Response, caches, crypto: webcrypto, btoa,
    Request: class extends Request { constructor(url, options) { super(new URL(url, origin), options) } },
    fetch: async (request) => {
      network.push(request)
      if (failDownload || offline) throw new Error('network unavailable')
      peak = Math.max(peak, ++inFlight)
      try {
        const url = key(request)
        await new Promise((resolve) => setTimeout(resolve, 0))
        // The browser's HTTP cache answers unless a request asks for a fresh copy.
        if (request.cache !== 'reload' && browserCache.has(url)) return responseOf(browserCache.get(url))
        return files ? files.has(url) ? responseOf(files.get(url)) : new Response('missing', { status: 404 })
          : new Response(await readFile(new URL(decodeURI(url).slice(1), root)))
      } finally { inFlight-- }
    },
    self: {
      location: { origin },
      addEventListener: (name, handler) => { handlers[name] = handler },
      clients: { claim: async () => { claimed = true } },
      skipWaiting: async () => { skipped = true },
    },
  })
  const dispatch = async (name, event = {}) => {
    let result
    handlers[name]({ ...event, waitUntil: (promise) => { result = promise }, respondWith: (promise) => { result = promise } })
    const response = await result
    // Browsers reject redirected cached responses for navigation's manual redirect mode.
    if (name === 'fetch' && event.request.redirect === 'manual' && response?.redirected) {
      throw new TypeError('A redirected response was used for a request whose redirect mode is not follow')
    }
    return response
  }
  const navigate = (pathname) => dispatch('fetch', { request: { url: origin + pathname, method: 'GET', mode: 'navigate', redirect: 'manual' } })
  return { dispatch, navigate, storage, network, puts, peak: () => peak,
    goOffline: () => { offline = true; network.length = 0 }, skipped: () => skipped, claimed: () => claimed }
}

test('offline navigation includes unvisited game IDs, history and query strings', async () => {
  const w = worker()
  await w.dispatch('install')
  w.goOffline()
  for (const [route, file] of [
    ['/', 'index.html'], ['/index.html', 'index.html'], ['/settings.html', 'settings.html'],
    ['/settings?test=1', 'settings.html'], ['/scripts', 'scripts.html'],
    ['/new', 'new.html'], ['/history', 'history.html'], ['/fr', 'fr.html'], ['/nb-no/', 'nb-no.html'],
    ['/history/local-123/?test=1', 'history/_.html'],
    ['/game/local-123', 'game/_.html'], ['/game/local-123/history/', 'game/_/history.html'],
    ['/nowhere', '404.html'],
  ]) {
    assert.deepEqual(await bytesOf(await w.navigate(route)), await readFile(new URL(file, root)))
  }
  assert.equal(w.network.length, 0)
})

test('the site\'s API and the host\'s own paths always reach the network, online or not', async () => {
  const files = new Map([['/index.html', 'homepage'], ['/404.html', 'not found']])
  const w = worker({ source: build('api', files), files })
  await w.dispatch('install')
  for (const offline of [false, true]) {
    if (offline) w.goOffline()
    assert.equal(await w.navigate('/cdn-cgi/trace'), undefined)
    for (const path of ['/api/scripts/ABCDEFGH', '/api/usage']) {
      assert.equal(await w.dispatch('fetch', { request: { url: origin + path, method: 'GET', mode: 'cors' } }), undefined)
    }
  }
  assert.equal(await (await w.navigate('/apiary')).text(), 'not found')
  const precached = JSON.parse(/const PRECACHE = (\[.*?\])\n/.exec(script)[1]).map(([url]) => url)
  assert.equal(precached.some((url) => /^\/api(\/|\.|$)/.test(url)), false)
})

test('every exported asset is cached before installation succeeds', async () => {
  const w = worker()
  await w.dispatch('install')
  w.goOffline()
  const shell = [...w.storage.entries()].find(([name]) => name.startsWith('botc-grimoire-') && name !== 'botc-grimoire-old' && name !== 'botc-grimoire-assets')[1]
  const assets = w.storage.get('botc-grimoire-assets')
  // Read from the export itself, so a file left out of the offline list shows here.
  const online = ['sw.js', '_headers', '_redirects', 'search.jpg', 'robots.txt', 'sitemap.xml', '_sitemap.html', 'icons/favicon.png', '_expo/.routes.json']
  const exported = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
    .map((entry) => relative(fileURLToPath(root), join(entry.parentPath, entry.name)))
    .filter((file) => !online.includes(file) && !file.endsWith('.map'))
  for (const kind of ['.html', '.js', '.svg', '.webp', '.woff2']) assert.ok(exported.some((file) => file.endsWith(kind)))
  for (const file of exported) {
    assert.ok(shell.has(`/${file}`) || assets.has(`/${file}`), file)
    assert.deepEqual(await bytesOf(await w.dispatch('fetch', { request: { url: `${origin}/${file}`, method: 'GET', mode: 'cors' } })), await readFile(new URL(file, root)), file)
  }
  assert.equal(w.network.length, 0)
  assert.ok(w.peak() <= 4)
})

test('a failed installation preserves the previous offline build', async () => {
  const w = worker({ failDownload: true })
  await assert.rejects(w.dispatch('install'))
  assert.ok(w.storage.has('botc-grimoire-old'))
  assert.equal(w.storage.size, 2)
  assert.equal(w.skipped(), false)
})

const build = (version, files) => template.replace('__VERSION__', version).replace('/* __PRECACHE__ */ []',
  JSON.stringify([...files].map(([url, bytes]) => [url, createHash('sha256').update(bytes).digest('base64')])))

test('failed update rolls back newly written shared assets while keeping active build assets intact', async () => {
  const v1Files = new Map([
    ['/index.html', 'v1 page'],
    ['/assets/art.1111.webp', 'same art'],
    ['/_expo/static/js/web/entry-v1.js', 'v1 code'],
  ])
  const v1 = worker({ source: build('v1', v1Files), files: v1Files })
  await v1.dispatch('install')
  await v1.dispatch('activate')

  const v2Files = new Map([
    ['/index.html', 'v2 page'],
    ['/assets/art.1111.webp', 'same art'],
    ['/_expo/static/js/web/entry-v2.js', 'v2 code'],
    ['/_expo/static/js/web/missing-v2.js', 'missing'],
  ])
  const downloads = new Map(v2Files)
  downloads.delete('/_expo/static/js/web/missing-v2.js')
  const v2 = worker({ source: build('v2', v2Files), files: downloads, storage: v1.storage })
  await assert.rejects(v2.dispatch('install'))
  assert.equal(v1.storage.has('botc-grimoire-v2'), false)
  assert.equal(v1.storage.get('botc-grimoire-assets').has('/_expo/static/js/web/entry-v2.js'), false)
  assert.equal(v1.storage.get('botc-grimoire-assets').has('/assets/art.1111.webp'), true)
  assert.equal(v1.storage.get('botc-grimoire-assets').has('/_expo/static/js/web/entry-v1.js'), true)
})
