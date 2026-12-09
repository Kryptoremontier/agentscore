// Server preload for the harness (playwright.config.ts). Two things, both only in the harness:
//
// 1. A harness page asks like a visitor's page. Playwright turns the browser's HTTP cache off as
//    soon as a page has a route (page.route), and Chromium then sends `Cache-Control: no-cache`
//    with every request. `next dev` reads that header as a hard refresh and skips its data cache
//    for the whole request (IncrementalCache.get), so every page load and every API call of a shot
//    read everything from the indexer again: the agent corpus four times in the first seven
//    seconds, the minute's 75 requests gone before the first shot. A visitor's browser does not
//    send that header, and production ignores it; here it is taken off the incoming request.
//
// 2. Every GraphQL request the dev server makes takes a ticket from the pacer first
//    (indexer-pacer.cjs), so the server and the pages together stay under the indexer's 75
//    requests per minute. No pacer answering → the request goes as it always did.
const http = require('http')

const emit = http.Server.prototype.emit
http.Server.prototype.emit = function emitAsAVisitorAsks(event, req, ...rest) {
  if (event === 'request' && req && req.headers) {
    if (req.headers['cache-control'] === 'no-cache') delete req.headers['cache-control']
    if (req.headers.pragma === 'no-cache') delete req.headers.pragma
  }
  return emit.call(this, event, req, ...rest)
}

const PORT = Number(process.env.SHOTS_PACER_PORT || 3199)
const realFetch = globalThis.fetch

// The operation's name (or the start of an unnamed query), for the pacer's per-read counts.
function nameOf(init) {
  try {
    const query = String(JSON.parse(init.body).query)
    const named = /^\s*(?:query|mutation|subscription)\s+(\w+)/.exec(query)
    return named ? named[1] : query.replace(/\s+/g, ' ').trim().slice(0, 48)
  } catch { return 'unnamed' }
}

function ticket(op) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: `/ticket?who=server&op=${encodeURIComponent(op)}`, timeout: 90_000 }, (res) => { res.resume(); res.on('end', resolve) })
    req.on('timeout', () => { req.destroy(); resolve() })
    req.on('error', () => resolve())
  })
}

globalThis.fetch = async function fetchPaced(input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url
  if (url && url.includes('/v1/graphql')) {
    await ticket(nameOf(init))
    // The caller's own timeout ran out in the queue: the request will not be sent, so its turn goes back.
    if (init && init.signal && init.signal.aborted) http.get({ host: '127.0.0.1', port: PORT, path: '/refund' }, (res) => res.resume()).on('error', () => {})
  }
  return realFetch(input, init)
}
