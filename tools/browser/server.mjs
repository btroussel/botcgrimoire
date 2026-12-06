import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { connect } from 'node:net'

const { createTestHarness } = createRequire(import.meta.url)('wrangler')

// Run the production routing rules. Only the worker script varies between test releases;
// a proxy is needed because browsers fetch worker updates outside Playwright's routing.
const host = createTestHarness({ workers: [{ configPath: './wrangler.jsonc' }] })
const { url: harness } = await host.listen()
const original = await readFile(new URL('../../dist/sw.js', import.meta.url), 'utf8')
let release = 'v1'
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1:4173')
    if (url.pathname === '/__test__/ready') { response.end('ready'); return }
    if (url.pathname === '/__test__/release' && request.method === 'POST') {
      const next = url.searchParams.get('version')
      if (!['v1', 'v2', 'broken'].includes(next)) {
        response.writeHead(400); response.end(); return
      }
      release = next
      response.end(release); return
    }
    if (url.pathname === '/sw.js') {
      let script = original.replace(/\$\{CACHE_PREFIX\}[^`]+/, '${CACHE_PREFIX}' + release)
      if (release === 'broken') script = script.replace('const PRECACHE = [',
        'const PRECACHE = [["/__test__/missing.js","' + '0'.repeat(44) + '"],')
      response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' })
      response.end(script); return
    }
    if (url.pathname === '/__test__/missing.js') { response.writeHead(503); response.end(); return }
    // A deposited script's body goes through whole; nothing else the app sends has one.
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined
    const result = await host.fetch(url, { method: request.method, headers: request.headers, redirect: 'manual', ...(body ? { body } : {}) })
    const headers = Object.fromEntries(result.headers)
    delete headers['content-length']
    delete headers['content-encoding']
    response.writeHead(result.status, headers)
    response.end(Buffer.from(await result.arrayBuffer()))
  } catch (error) {
    console.error(error)
    response.writeHead(500); response.end(String(error))
  }
})
// The shared town's sockets go straight through to the harness, which runs the relay's Durable
// Object as production does. A script's short link goes through the proxy above to the same
// harness, and its own Durable Object.
server.on('upgrade', (request, socket, head) => {
  const upstream = connect(Number(harness.port), harness.hostname, () => {
    const lines = [`${request.method} ${request.url} HTTP/1.1`]
    for (let i = 0; i < request.rawHeaders.length; i += 2) lines.push(`${request.rawHeaders[i]}: ${request.rawHeaders[i + 1]}`)
    upstream.write(`${lines.join('\r\n')}\r\n\r\n`)
    if (head.length > 0) upstream.write(head)
    upstream.pipe(socket)
    socket.pipe(upstream)
  })
  const drop = () => { upstream.destroy(); socket.destroy() }
  upstream.on('error', drop)
  socket.on('error', drop)
})
server.listen(4173, '127.0.0.1')
const stop = async () => { server.closeAllConnections(); server.close(); await host.close() }
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
