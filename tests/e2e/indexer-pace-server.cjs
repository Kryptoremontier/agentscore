// Server preload for the harness (playwright.config.ts). Only in the harness:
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
//
// 3. With SHOTS_STAND_IN=1 (Etap 11), reads about two items that do not exist on chain are
//    answered here with stand-in rows (against-standin.cjs says what, and why), without asking the
//    indexer. Only reads that are about one of those two items; every other read goes out untouched.
//
// 4. The server's identical reads share one answer for the run, as the pages' do (Etap 12b). The
//    app's caches are shorter than a run (about a quarter of an hour), so the server asked the
//    indexer the same questions again and again: 495 of a run's 573 indexer requests were the
//    server's (main, 2026-12-10), and the busiest minute was the queue's whole limit, 68 of 68.
//    Nothing the harness shows changes within a run (it sends
//    no transaction), so each distinct read goes to the indexer once and its real answer is kept
//    by the pacer (indexer-pacer.cjs, the same memo, SHOTS_INDEXER_MEMO_MS). Only complete answers
//    are kept (HTTP 200, no GraphQL `errors`): a failure is never shared and is asked again. The
//    app's own caches and TTLs are untouched; to the app the indexer just answers the same.
//    SHOTS_SERVER_MEMO=0 turns it off.
//
// 5. With SHOTS_RECORDED_GITHUB=1 (Etap 14c), api.github.com/repos/<owner>/<repo> is answered from
//    github-recorded.json: what each seed's repository says about itself (topics and language),
//    recorded from this branch's Vercel preview, because the build sandbox cannot reach GitHub's API.
//    The map's repositories (Etap 16) are answered from github-trees.json: that they are there, and
//    what their folders hold, one level at a time. GitHub's marks and dates (Etap 17, run B:
//    archived, created_at, pushed_at) are in github-facts.json for the repositories the registry
//    shots ask about; a repository without them is answered without them ("the answer did not say").
//    A repository in none of the files is not asked for real (Etap 17, run B): the sandbox's refusal
//    is a 403, which the app rightly reads as GitHub's rate limit and then asks GitHub nothing for
//    ten minutes, so one unrecorded repository made every later GitHub read of the run "unread".
//    It is answered 502 here: that one read failed, and the page says so. Our own repository is
//    still asked for real (the sandbox reaches it).
//
// 6. A run is hundreds of visitors, and to the server all of them had one address: the app's own
//    per-visitor limits (60 a minute on /api/items/facts) can then refuse a page that asked once,
//    because the shots before it tapped every tool of a map (the likely reason check-registry-hold
//    once read "Couldn't read what its registry says", 2026-12-30; not proven). Here the address changes every five seconds, so a
//    limit still stops one page that asks too much. How many of those a minute really had is logged.
const http = require('http')
const { createHash } = require('crypto')

const factsAsked = []
let toldFacts = 0
/** Said once a minute at most: under one address the app would have refused these. */
function countFacts(now) {
  factsAsked.push(now)
  while (factsAsked[0] < now - 60_000) factsAsked.shift()
  if (factsAsked.length > 60 && now - toldFacts > 60_000) { toldFacts = now; console.warn(`[harness] ${factsAsked.length} reads of /api/items/facts in a minute, from all visitors together`) }
}

const emit = http.Server.prototype.emit
http.Server.prototype.emit = function emitAsAVisitorAsks(event, req, ...rest) {
  if (event === 'request' && req && req.headers) {
    if (req.headers['cache-control'] === 'no-cache') delete req.headers['cache-control']
    if (req.headers.pragma === 'no-cache') delete req.headers.pragma
    const now = Date.now()
    if (!req.headers['x-forwarded-for']) req.headers['x-forwarded-for'] = `10.0.${Math.floor(now / 5_000 / 250) % 250}.${Math.floor(now / 5_000) % 250}`
    if (req.method === 'POST' && req.url === '/api/items/facts') countFacts(now)
  }
  return emit.call(this, event, req, ...rest)
}

const PORT = Number(process.env.SHOTS_PACER_PORT || 3199)
const recordedGithub = process.env.SHOTS_RECORDED_GITHUB === '1' ? require('./github-recorded.json').repos : null

const recordedTrees = process.env.SHOTS_RECORDED_GITHUB === '1' ? require('./github-trees.json').repos : null
const recordedFacts = process.env.SHOTS_RECORDED_GITHUB === '1' ? require('./github-facts.json').repos : null
const OUR_REPO = /^https:\/\/api\.github\.com\/repos\/kryptoremontier\/agentscore(?:[/?#]|$)/i

// A recorded folder's id: its own path, hashed. The map asks for the main folder (HEAD), then for a folder by its id.
const folderId = (repo, folder) => createHash('sha1').update(`${repo}:${folder}`).digest('hex')

/** One level of a recorded repo: the direct children of `folder` ('' = the main folder). */
function recordedLevel(key, repo, folder) {
  const under = folder ? `${folder}/` : ''
  const entries = new Map()
  for (const [path, isDir] of [...(repo.dirs || []).map((d) => [d, true]), ...repo.paths.map((p) => [p, false])]) {
    if (!path.startsWith(under)) continue
    const [name, ...rest] = path.slice(under.length).split('/')
    const tree = isDir || rest.length > 0
    if (!entries.has(name)) entries.set(name, { path: name, type: tree ? 'tree' : 'blob', sha: folderId(key, under + name) })
  }
  return [...entries.values()]
}

/** Every folder a recorded repo has: the ones listed, and the ones on the way to a recorded file. */
function recordedFolders(repo) {
  const all = new Set()
  for (const p of [...(repo.dirs || []), ...(repo.paths || []).map((f) => f.split('/').slice(0, -1).join('/'))]) {
    const parts = p.split('/').filter(Boolean)
    parts.forEach((_, i) => all.add(parts.slice(0, i + 1).join('/')))
  }
  return [...all]
}

/** GitHub says its limit on every answer; /admin/setup reads it there. */
const limitHeaders = (remaining) => ({ 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': String(remaining), 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600) })

function githubTree(url) {
  if (!recordedTrees) return null
  const m = /^https:\/\/api\.github\.com\/repos\/([^/?#]+)\/([^/?#]+)(?:\/git\/trees\/(HEAD|[0-9a-f]{40}))?$/.exec(url)
  const key = m && `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`.toLowerCase()
  const repo = m && recordedTrees[key]
  if (!repo) return null
  // Any recorded folder can be asked for by its id (Etap 17: a repo declares where its packages are).
  const folder = m[3] === 'HEAD' || !m[3] || repo.status ? '' : recordedFolders(repo).find((f) => folderId(key, f) === m[3])
  if (folder === undefined) return new Response('{"message":"Not Found"}', { status: 404, headers: { 'content-type': 'application/json', ...limitHeaders(4999), 'x-agentscore-recorded': 'github-trees.json' } })
  const body = repo.status ? {} : !m[3] ? { full_name: repo.full_name, private: false, ...(recordedGithub[key] ? { topics: recordedGithub[key], language: null } : {}), ...(recordedFacts[key] || {}) } : { truncated: false, tree: recordedLevel(key, repo, folder || '') }
  return new Response(JSON.stringify(body), {
    status: repo.status || 200,
    headers: { 'content-type': 'application/json', ...limitHeaders(repo.status === 403 || repo.status === 429 ? 0 : 4999), 'x-agentscore-recorded': 'github-trees.json' },
  })
}

function githubRecorded(url) {
  if (!recordedGithub) return null
  const m = /^https:\/\/api\.github\.com\/repos\/([^/?#]+)\/([^/?#]+)$/.exec(url)
  if (!m) return null
  const key = `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`.toLowerCase()
  const words = recordedGithub[key]
  const facts = recordedFacts[key]
  if (!words && !facts) return null
  // Topics and language as GitHub answers them; the language is the last word recorded.
  return new Response(JSON.stringify({ ...(words ? { topics: words, language: null } : {}), private: false, ...(facts || {}) }), {
    status: 200,
    headers: { 'content-type': 'application/json', ...limitHeaders(4999), 'x-agentscore-recorded': 'github-recorded.json' },
  })
}
const realFetch = globalThis.fetch
const standIn = process.env.SHOTS_STAND_IN === '1' ? require('./against-standin.cjs') : null

function bodyOf(init) {
  try { return JSON.parse(init.body) } catch { return null }
}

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

const SERVER_MEMO = process.env.SHOTS_SERVER_MEMO !== '0'

// The pacer's memo, from the server's side. GET: the kept answer, or null (this caller reads it;
// others asking meanwhile wait for that read, indexer-pacer.cjs). No pacer answering → null.
function memoGet(key, op) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: `/memo?key=${key}&who=server&op=${encodeURIComponent(op)}`, timeout: 20_000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve(null) }
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      res.on('error', () => resolve(null))
    })
    req.on('timeout', () => { req.destroy(); resolve(null) })
    req.on('error', () => resolve(null))
  })
}

function memoPut(key, body) {
  const req = http.request({ host: '127.0.0.1', port: PORT, path: `/memo?key=${key}`, method: 'POST', timeout: 5_000 }, (res) => res.resume())
  req.on('timeout', () => req.destroy())
  req.on('error', () => {})
  req.end(body)
}

// A read's key: where it goes and exactly what it asks. Anything that is not a plain query has none.
function memoKeyOf(url, init) {
  if (!SERVER_MEMO || !init || typeof init.body !== 'string') return null
  if (String(init.method || 'GET').toUpperCase() !== 'POST') return null
  if (/\bmutation\b|\bsubscription\b/.test(init.body)) return null
  return createHash('sha1').update(url).update('\n').update(init.body).digest('hex')
}

const complete = (status, body) => status === 200 && !/^\s*\{\s*"errors"/.test(body) && !/"errors"\s*:\s*\[/.test(body.slice(-400))

globalThis.fetch = async function fetchPaced(input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url
  const recorded = url ? githubTree(url) || githubRecorded(url) : null
  if (recorded) return recorded
  if (recordedGithub && url && url.startsWith('https://api.github.com/repos/') && !OUR_REPO.test(url)) {
    return new Response('{"message":"Not recorded for the harness"}', { status: 502, headers: { 'content-type': 'application/json', ...limitHeaders(4999), 'x-agentscore-recorded': 'none' } })
  }
  if (!url || !url.includes('/v1/graphql')) return realFetch(input, init)
  if (standIn) {
    const body = bodyOf(init)
    const json = body ? standIn.answer(body) : null
    if (json) return new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const op = nameOf(init)
  const key = memoKeyOf(url, init)
  if (key) {
    const kept = await memoGet(key, op)
    // The caller gave up while it waited for another's read: its own fetch says so, as it would have.
    if (init.signal && init.signal.aborted) return realFetch(input, init)
    if (kept !== null) return new Response(kept, { status: 200, headers: { 'content-type': 'application/json' } })
  }
  await ticket(op)
  // The caller's own timeout ran out in the queue: the request will not be sent, so its turn goes back.
  if (init && init.signal && init.signal.aborted) http.get({ host: '127.0.0.1', port: PORT, path: '/refund' }, (res) => res.resume()).on('error', () => {})
  const response = await realFetch(input, init)
  if (key) {
    // Read from a copy: the caller gets the indexer's response as it came.
    response.clone().text().then((body) => { if (complete(response.status, body)) memoPut(key, body) }, () => {})
  }
  return response
}
