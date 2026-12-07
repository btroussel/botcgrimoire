// Who may call the Worker. A page on another site may not open a town, deposit a script or send
// usage counts: the Worker answers the app's own pages, and on a local server while developing, a
// page served locally on another port.
export const local = (hostname: string) => hostname === 'localhost' || hostname === '127.0.0.1'

// A request with no Origin header passes: a WebSocket from a tool or a link opened by hand sends
// none. A caller that needs a browser's own word, as the usage counts do, checks it is present.
export const sameSite = (request: Request, url: URL): boolean => {
  const origin = request.headers.get('Origin')
  if (!origin) return true
  try {
    const from = new URL(origin)
    return from.host === url.host || (local(from.hostname) && local(url.hostname))
  } catch {
    return false
  }
}
