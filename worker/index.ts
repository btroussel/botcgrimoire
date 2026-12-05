// The site's Worker. Cloudflare serves the static export itself; only /api/* runs this script
// (wrangler.jsonc), and the one thing under it is the shared town's relay: a WebSocket per
// screen, held by a Durable Object per town code (docs/model.md, The shared town).
import { DurableObject } from 'cloudflare:workers'

import { isTownCode } from '../src/store/townProtocol'
import type { Attachment, Room, RoomSocket } from './room'
import { departed, expire, receive } from './room'

interface Env {
  readonly ASSETS: { fetch(request: Request): Promise<Response> }
  readonly TOWNS: DurableObjectNamespace
}

// A page on another site may not open a town: the relay answers the app's own pages, and on a
// local server while developing, a page served locally on another port.
const local = (hostname: string) => hostname === 'localhost' || hostname === '127.0.0.1'
const sameSite = (request: Request, url: URL): boolean => {
  const origin = request.headers.get('Origin')
  if (!origin) return true
  try {
    const from = new URL(origin)
    return from.host === url.host || (local(from.hostname) && local(url.hostname))
  } catch {
    return false
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const town = /^\/api\/town\/([^/]+)$/.exec(url.pathname)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (!town || !isTownCode(town[1]!)) return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    if (!sameSite(request, url)) return new Response('Forbidden', { status: 403 })
    return env.TOWNS.get(env.TOWNS.idFromName(town[1]!)).fetch(request)
  },
}

// One town. Its sockets use the hibernation API, so a quiet evening costs no running time: each
// socket's role rides on it as its attachment, and what the room keeps is in storage.
export class Town extends DurableObject<Env> {
  private room(): Room {
    return {
      storage: {
        get: key => this.ctx.storage.get(key),
        put: (key, value) => this.ctx.storage.put(key, value),
        delete: key => this.ctx.storage.delete(key),
        deleteAll: () => this.ctx.storage.deleteAll(),
        setAlarm: at => this.ctx.storage.setAlarm(at),
      },
      sockets: () => this.ctx.getWebSockets().map(wrap),
      now: () => Date.now(),
    }
  }

  override async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ role: 'pending' } satisfies Attachment)
    return new Response(null, { status: 101, webSocket: client })
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return
    await receive(this.room(), wrap(ws), message)
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try { ws.close(code === 1005 ? 1000 : code, 'bye') } catch { /* already closed */ }
    await departed(this.room())
  }

  override async webSocketError(): Promise<void> {
    await departed(this.room())
  }

  override async alarm(): Promise<void> {
    await expire(this.room())
  }
}

// A socket that is closing still shows in the list while its close is handled, so it counts as
// gone from then on.
const open = 1
const wrap = (ws: WebSocket): RoomSocket => ({
  get attachment() { return (ws.deserializeAttachment() as Attachment | null) ?? { role: 'pending' } },
  get open() { return ws.readyState === open },
  attach: attachment => ws.serializeAttachment(attachment),
  send: text => { try { ws.send(text) } catch { /* gone meanwhile */ } },
  close: (code, reason) => { try { ws.close(code, reason) } catch { /* already closed */ } },
})
