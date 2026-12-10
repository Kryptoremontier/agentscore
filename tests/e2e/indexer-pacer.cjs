// The harness's one queue for the Intuition indexer (Etap 13). The indexer allows 75 requests per
// minute per IP (docs/audit/rate-limit.md) and answers 429 beyond that; in the harness the server
// and both browsers share one IP, so whichever shot fell into a spent minute showed "couldn't
// read" — a different handful of shots each run. Every indexer request, from the server
// (indexer-pace-server.cjs) and from the pages (screenshots.spec.ts), takes a ticket here first:
// at most SHOTS_INDEXER_PER_MINUTE in any 60 s, the rest wait their turn.
//
// Timing alone was not enough: a run asked the indexer 726 times in 12.9 minutes (56 a minute
// against 75 allowed), so the queue never emptied and a wait in it outlasted the shots' 10 s caps.
// Half of those requests were the pages' own, and most of them the same read again: one browser
// plays every visitor here, so ten shots that open the same profile ask the same nineteen
// questions ten times. So each distinct read of a page is asked of the indexer once per run
// (SHOTS_INDEXER_MEMO_MS, 20 minutes): the real answer, as the indexer gave it, kept here and
// shared by every shot that asks the same thing. The warm-up opens the heavy pages, so most first
// reads happen there, where a wait in the queue costs nothing. Only complete answers are kept
// (HTTP 200, no GraphQL `errors`); a stand-in or a failure a shot makes on purpose is answered by
// the shot's own route and never reaches the memo. The server's reads keep their own cache and
// its real TTLs: nothing about the app changes.
//   GET /ticket  → 200 when the request may go (body: ms waited)
//   GET /memo?key=…  → 200 + the kept answer, or 204: nobody has it, the caller reads it (others asking meanwhile wait for that read)
//   POST /memo?key=… → keeps the answer in the body
//   GET /refund  → a ticket whose request never left (its caller had given up while it waited)
//   GET /stats   → what was asked for, minute by minute, and the longest wait
const http = require('http')
const fs = require('fs')

const PORT = Number(process.env.SHOTS_PACER_PORT || 3199)
// 54, not the indexer's 75 (Etap 12b): a run that sits at the indexer's own limit has no room for
// anything else on the same IP, and one stray request then costs a shot. The run needs far less
// since the server's identical reads share one answer too (indexer-pace-server.cjs, point 4).
const PER_MINUTE = Number(process.env.SHOTS_INDEXER_PER_MINUTE || 54)
const WINDOW_MS = 60_000
const MEMO_MS = Number(process.env.SHOTS_INDEXER_MEMO_MS || 20 * 60_000)
// How long others wait for the one caller that went to read an answer before they read it themselves.
const MEMO_PENDING_MS = 12_000
// SHOTS_PACER_LOG=<file>: one line per request (when it was let through, how long it waited, who, which read).
const LOG = process.env.SHOTS_PACER_LOG

const sent = []      // when each ticket was given, last minute only
const waiting = []   // { res, since, who }
const stats = { tickets: 0, waited: 0, maxWaitMs: 0, byWho: {}, perMinute: {}, byRead: {}, refunded: 0, memoHits: 0, memoMisses: 0, serverMemoHits: 0, serverMemoMisses: 0, sharedByRead: {} }
let timer = null
const memo = new Map()     // key → { at, body }
const reading = new Map()  // key → { waiters: [res], timer }: one caller is reading this answer now

function give({ res, since, who, op }) {
  const now = Date.now()
  const waitedMs = now - since
  sent.push(now)
  stats.tickets++
  stats.byWho[who] = (stats.byWho[who] || 0) + 1
  if (op) stats.byRead[op] = (stats.byRead[op] || 0) + 1
  const minute = new Date(now).toISOString().slice(11, 16)
  stats.perMinute[minute] = (stats.perMinute[minute] || 0) + 1
  if (waitedMs > 50) stats.waited++
  if (waitedMs > stats.maxWaitMs) stats.maxWaitMs = waitedMs
  if (LOG) fs.appendFile(LOG, `${new Date(now).toISOString().slice(11, 23)} waited ${waitedMs} ms ${who} ${op || ''}\n`, () => {})
  res.writeHead(200, { 'content-type': 'text/plain' })
  res.end(String(waitedMs))
}

function pump() {
  timer = null
  const now = Date.now()
  while (sent.length && now - sent[0] >= WINDOW_MS) sent.shift()
  while (waiting.length && sent.length < PER_MINUTE) give(waiting.shift())
  if (waiting.length && !timer) timer = setTimeout(pump, Math.max(20, WINDOW_MS - (Date.now() - sent[0]) + 5))
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/ticket') {
    const entry = { res, since: Date.now(), who: url.searchParams.get('who') || 'other', op: url.searchParams.get('op') }
    waiting.push(entry)
    // A caller that gave up (its own timeout) leaves the queue: its turn is not spent.
    res.on('close', () => { const i = waiting.indexOf(entry); if (i >= 0) waiting.splice(i, 1) })
    pump()
    return
  }
  if (url.pathname === '/memo' && req.method === 'GET') {
    const key = url.searchParams.get('key')
    // Counted per asker: the pages' reads and the server's (indexer-pace-server.cjs), with the server's by name.
    const server = url.searchParams.get('who') === 'server'
    const op = url.searchParams.get('op')
    const hit = () => { if (server) { stats.serverMemoHits++; if (op) stats.sharedByRead[op] = (stats.sharedByRead[op] || 0) + 1 } else stats.memoHits++ }
    const miss = () => { if (server) stats.serverMemoMisses++; else stats.memoMisses++ }
    const kept = memo.get(key)
    if (kept && Date.now() - kept.at < MEMO_MS) {
      hit()
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(kept.body)
      return
    }
    const pending = reading.get(key)
    if (pending) { pending.waiters.push({ res, hit, miss }); return }
    // This caller reads it. If no answer comes back, the others stop waiting and read it themselves.
    const entry = { waiters: [] }
    entry.timer = setTimeout(() => { reading.delete(key); for (const w of entry.waiters) { w.miss(); w.res.writeHead(204); w.res.end() } }, MEMO_PENDING_MS)
    reading.set(key, entry)
    miss()
    res.writeHead(204)
    res.end()
    return
  }
  if (url.pathname === '/memo' && req.method === 'POST') {
    const key = url.searchParams.get('key')
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8')
      memo.set(key, { at: Date.now(), body })
      const pending = reading.get(key)
      if (pending) {
        clearTimeout(pending.timer)
        reading.delete(key)
        for (const w of pending.waiters) { w.hit(); w.res.writeHead(200, { 'content-type': 'application/json' }); w.res.end(body) }
      }
      // Nothing older than the memo's own age is kept.
      for (const [k, v] of memo) if (Date.now() - v.at >= MEMO_MS) memo.delete(k)
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('kept')
    })
    return
  }
  if (url.pathname === '/refund') {
    // The newest ticket goes back: the indexer never saw that request, so the minute is not spent on it.
    if (sent.length) { sent.pop(); stats.refunded++ }
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('ok')
    pump()
    return
  }
  if (url.pathname === '/stats') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ perMinuteLimit: PER_MINUTE, queued: waiting.length, ...stats }))
    return
  }
  res.writeHead(200, { 'content-type': 'text/plain' })
  res.end('indexer pacer')
}).listen(PORT, '127.0.0.1', () => console.log(`[indexer-pacer] ${PER_MINUTE} requests per minute, on 127.0.0.1:${PORT}`))
