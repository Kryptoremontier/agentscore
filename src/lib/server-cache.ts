/**
 * Shared server cache for COMPLETE reads (Etap 4b-cache).
 *
 * The indexer allows 75 requests per minute per IP, and every server-side read (REST, MCP,
 * the landing's API calls) shares Vercel's egress (docs/audit/rate-limit.md). This wraps a
 * read in `unstable_cache` (the Vercel Data Cache, shared across function instances) so that
 * repeated calls within a TTL cost nothing — under three rules:
 *
 * 1. **Only complete reads are stored.** A read reports `{ value, complete }`. A read that
 *    threw, stopped at a row cap, or settled a sub-read as unknown (`null`) is returned to its
 *    caller as-is and never stored: the next caller reads again (REPO_MAP §7 rule 5 — a
 *    failure pinned for a whole TTL would be served as if it were the data).
 * 2. **Every cached answer says how old it is.** Each read records when it hit the indexer
 *    into the request's read ledger (`runWithReadLedger`); `currentFreshness()` gives the
 *    answer's `dataAgeSeconds` (oldest read behind it; 0 when everything was read live) and
 *    `complete` (false → the response must not be cached downstream either).
 * 3. **A visitor never waits for a refill (Etap 7a).** Any complete entry younger than its hard
 *    ceiling (`hardCeilingSeconds`, default 1 h; 24 h for SERVER_CACHE_CEILING's keys) is served at once with its real age; once it is
 *    past its TTL `unstable_cache` refills it in the background (one read in flight per key —
 *    rule below). Before Etap 7a an entry past 2 × TTL made the visitor wait for a full live
 *    read — with little traffic, almost every visit (production: 6–12 s for /agents). Only with
 *    no entry at all, or one past the ceiling, does the caller wait for a live read; when that
 *    live read fails, the last complete read is served with its real age (Etap 4c: a page never
 *    goes blank while we hold good data). No entry at all and a failed read → the failure. A
 *    failed refill never replaces the entry: only complete reads are stored (rule 1).
 *    With no entry at all — after a deploy, since the keys change with the build — the read's
 *    last-good snapshot (option `snapshot`, lib/snapshot-store.ts; Etap 7c) is served at once
 *    with its real age, under the same ceiling, and one refill runs after the response.
 * 4. **Each entry's TTL is the configured one ±10 %,** drawn when the entry is read, so entries
 *    filled together don't refill together every TTL (`jitteredTtl`).
 *
 * Don't nest: Next bypasses `unstable_cache` for a cached function called inside another's
 * callback (it re-reads live). Compose cached reads outside — `getPlatformStats` and the agent
 * detail do — so each keeps its own entry and age.
 *
 * Wallet-specific reads (the user's own position, an evaluator's positions) are never wrapped.
 */

import { unstable_cache } from 'next/cache'
// The store Next keeps per request and waits on after the response (its own background refills).
import { staticGenerationAsyncStorage } from 'next/dist/client/components/static-generation-async-storage.external'
// Vercel's "keep this function alive until the promise settles" (Etap 9d). A no-op outside Vercel.
import { waitUntil as vercelWaitUntil } from '@vercel/functions'
import { encodeForCache, decodeFromCache } from './json-codec'
import { snapshotStore } from './snapshot-store'

// ─── Read ledger (per request) ────────────────────────────────────────────────

export interface ReadRecord {
  key: string
  /** Epoch ms at which the data hit the indexer. */
  readAt: number
  /** Served from the cache (true) or read live for this request (false). */
  cached: boolean
  complete: boolean
}

interface Ledger {
  reads: ReadRecord[]
  parent: Ledger | null
}

interface AsyncStore<S> {
  run<R>(store: S | undefined, fn: () => R): R
  getStore(): S | undefined
}
type LedgerStore = AsyncStore<Ledger>

/**
 * AsyncLocalStorage without a static `node:async_hooks` import: client pages import api-data (for
 * shared helpers and types), and webpack can't bundle a `node:` URI for the browser — the build
 * failed on it. The Next server sets `globalThis.AsyncLocalStorage`; plain Node (tests, scripts)
 * has `process.getBuiltinModule`; in a browser bundle nothing is ledgered (a no-op store).
 */
function createAsyncStore<S>(): AsyncStore<S> {
  type Ctor = new () => AsyncStore<S>
  const fromGlobal = (globalThis as { AsyncLocalStorage?: Ctor }).AsyncLocalStorage
  const fromNode = typeof process !== 'undefined'
    ? (process as { getBuiltinModule?: (id: string) => { AsyncLocalStorage?: Ctor } | undefined }).getBuiltinModule?.('node:async_hooks')?.AsyncLocalStorage
    : undefined
  const Als = fromGlobal ?? fromNode
  if (Als) return new Als()
  return { run: (_store, fn) => fn(), getStore: () => undefined }
}

/** Created on first use (the Next server sets `globalThis.AsyncLocalStorage` before any request). */
function lazyAsyncStore<S>(): AsyncStore<S> {
  let instance: AsyncStore<S> | null = null
  return {
    run: (store, fn) => (instance ??= createAsyncStore<S>()).run(store, fn),
    getStore: () => (instance ??= createAsyncStore<S>()).getStore(),
  }
}

const ledgerStore: LedgerStore = lazyAsyncStore<Ledger>()

/** Run `fn` with a fresh read ledger (one per REST request / MCP tool call). */
export function runWithReadLedger<T>(fn: () => T): T {
  return ledgerStore.run({ reads: [], parent: null }, fn)
}

function record(entry: ReadRecord): void {
  for (let l = ledgerStore.getStore() ?? null; l; l = l.parent) l.reads.push(entry)
}

/** Run `fn` in a child ledger that still reports to its parent; returns what `fn` read. */
async function collect<T>(fn: () => Promise<T>): Promise<{ value: T; reads: ReadRecord[] }> {
  const child: Ledger = { reads: [], parent: ledgerStore.getStore() ?? null }
  const value = await ledgerStore.run(child, fn)
  return { value, reads: child.reads }
}

/**
 * One part of an answer with its own age: `fn` runs in a child ledger (its reads still count
 * for the whole answer) and the part's freshness is what `fn` alone read. For answers made of
 * independently cached parts (the /agents page: corpus, cohort, attestations).
 */
export async function readWithFreshness<T>(fn: () => Promise<T>, now: () => number = Date.now): Promise<{ value: T; freshness: Freshness }> {
  const { value, reads } = await collect(fn)
  return { value, freshness: freshnessOf(reads, now()) }
}

export interface Freshness {
  /** Whole seconds since the oldest read behind this answer hit the indexer. 0 = read live. */
  dataAgeSeconds: number
  /** ISO-8601 time of that oldest read — absolute, so a CDN hop can't hide it. */
  dataReadAt: string
  /** false = some read behind this answer was incomplete: it must not be cached anywhere. */
  complete: boolean
}

export function freshnessOf(reads: readonly ReadRecord[], now: number = Date.now()): Freshness {
  const oldest = reads.reduce((min, r) => Math.min(min, r.readAt), now)
  return {
    dataAgeSeconds: Math.max(0, Math.floor((now - oldest) / 1000)),
    dataReadAt: new Date(oldest).toISOString(),
    complete: reads.every((r) => r.complete),
  }
}

/**
 * Record an uncached read that shapes this answer — e.g. an on-chain price that fell back, or a
 * cached sub-read that failed and was settled to `null` — so the answer is marked incomplete.
 */
export function recordLiveRead(key: string, complete: boolean, readAt: number = Date.now()): void {
  record({ key, readAt, cached: false, complete })
}

/** A read whose failure the caller settles to `null` (unknown, never 0): recorded as incomplete. */
export function unknownOnFailure<T>(key: string, read: Promise<T>): Promise<T | null> {
  return read.catch((err) => {
    console.warn(`[server-cache] ${key} unread:`, err instanceof Error ? err.message : err)
    recordLiveRead(key, false)
    return null
  })
}

/** Freshness of everything read so far in this request (live answer outside a ledger). */
export function currentFreshness(now: number = Date.now()): Freshness {
  return freshnessOf(ledgerStore.getStore()?.reads ?? [], now)
}

// ─── JSON codec (unstable_cache stores JSON) ─────────────────────────────────

// In lib/json-codec.ts so the browser can decode an API answer without importing this module.
export { encodeForCache, decodeFromCache } from './json-codec'

// ─── The cache ────────────────────────────────────────────────────────────────

/** What a wrapped read returns: its value and whether that value is complete. */
export interface CompleteRead<T> {
  value: T
  complete: boolean
}

/** A stored entry: the encoded value, when it hit the indexer, and its own TTL (seconds). */
type Stamped = { v: unknown; readAt: number; ttl?: number }

/** Each entry's TTL: the configured one ±10 %. */
export const TTL_JITTER = 0.1

/** `seconds` ±TTL_JITTER, drawn from `random()` ∈ [0, 1); whole seconds, at least 1. */
export function jitteredTtl(seconds: number, random: () => number = Math.random): number {
  return Math.max(1, Math.round(seconds * (1 - TTL_JITTER + 2 * TTL_JITTER * random())))
}

/** The subset of `unstable_cache` this module uses — injectable for tests. */
export type CacheImpl = <A extends unknown[]>(
  cb: (...args: A) => Promise<Stamped>,
  keyParts: string[],
  options: {
    revalidate: number
    tags: string[]
    /**
     * Refill now (Etap 9d, POST /api/v1/refresh): skip the stored entry, run `cb`, store what it
     * returns. When `cb` throws (an incomplete read) nothing is stored: the old entry stays.
     */
    force?: boolean
  },
) => (...args: A) => Promise<Stamped>

/**
 * `unstable_cache`, or — outside a Next server (scripts, unit tests), where it has no
 * incremental cache and throws before running the read — the read itself, uncached.
 *
 * `force`: inside a `fetchCache: 'force-no-store'` scope, `unstable_cache` (next 14.2
 * unstable-cache.js) skips its read, runs the callback and stores the result with the call's own
 * `revalidate`, the path Next takes for a nested cached call. A callback that throws stores nothing.
 */
const nextCache: CacheImpl = (cb, keyParts, options) => {
  const cached = unstable_cache(cb, keyParts, { revalidate: options.revalidate, tags: options.tags })
  return async (...args) => {
    try {
      const store = options.force ? staticGenerationAsyncStorage.getStore() : undefined
      if (store) return await staticGenerationAsyncStorage.run({ ...store, fetchCache: 'force-no-store' }, () => cached(...args))
      return await cached(...args)
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Invariant: incrementalCache missing')) return cb(...args)
      throw e
    }
  }
}

let defaultCache: CacheImpl = nextCache

/** Tests only: swap the cache behind every completeReadCache that didn't pass its own. */
export function setDefaultCacheImplForTests(impl: CacheImpl | null): void {
  defaultCache = impl ?? nextCache
}

const INCOMPLETE = Symbol.for('agentscore.server-cache.incomplete')

/** Thrown inside the cache callback so `unstable_cache` stores nothing; caught outside. */
class IncompleteRead extends Error {
  readonly [INCOMPLETE] = true
  constructor(readonly stamped: Stamped, key: string) {
    super(`incomplete read not cached: ${key}`)
  }
}
const isIncomplete = (e: unknown): e is IncompleteRead =>
  !!e && typeof e === 'object' && (e as Record<symbol, unknown>)[INCOMPLETE] === true

// ─── Last-good snapshot (Etap 7c) ─────────────────────────────────────────────

/**
 * The last complete read of a read, as the snapshot store keeps it (lib/snapshot-store.ts). The
 * Data Cache keys change with most builds (they include the minified callback's source), so after
 * a deploy there is often no entry; this copy outlives the build. `version` is the read's
 * SNAPSHOT_VERSION, in the key of both: a build whose stored shape differs bumps it and never reads
 * the old shape, from either.
 */
interface Snapshot { key: string; version: number; readAt: number; v: unknown }

/** Snapshot keys: per network (a mainnet build never reads testnet data), per read, per version. */
const SNAPSHOT_PREFIX = `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:snapshot`

/** A snapshot is written at most this often per read and instance (the store's free plan counts commands). */
export const SNAPSHOT_WRITE_INTERVAL_MS = 5 * 60_000

/** FNV-1a — a short, stable name for a read's arguments (cohort attestations: 264 term ids). */
function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function snapshotKeyFor(key: string, version: number, args: readonly unknown[] = []): string {
  const k = JSON.stringify(args)
  return `${SNAPSHOT_PREFIX}:${key}:${version}${k === '[]' ? '' : `:${fnv1a(k)}`}`
}

const SNAPSHOT_SERVE = Symbol.for('agentscore.server-cache.snapshot-serve')

/** Thrown from the cache callback on a miss when a snapshot can answer: nothing is stored. */
class SnapshotServe extends Error {
  readonly [SNAPSHOT_SERVE] = true
  constructor(readonly snapshot: Snapshot) {
    super(`served from the last-good snapshot: ${snapshot.key}`)
  }
}
const isSnapshotServe = (e: unknown): e is SnapshotServe =>
  !!e && typeof e === 'object' && (e as Record<symbol, unknown>)[SNAPSHOT_SERVE] === true

/** Is the caller still waiting on the cache callback? (see the callback in completeReadCache) */
interface CallerWait { settled: boolean }
const callerStore = lazyAsyncStore<CallerWait>()

const backgroundOutsideNext = new Set<Promise<void>>()

// ─── After the response (Etap 9d) ─────────────────────────────────────────────

/**
 * The platform's hook that keeps a serverless function alive until a promise settles. On Vercel it
 * is `waitUntil` (@vercel/functions): a promise left running after the response is otherwise not
 * guaranteed to finish, since the instance can be frozen as soon as the response is sent.
 */
export type PlatformWaitUntil = (task: Promise<unknown>) => void

const vercelHook: PlatformWaitUntil = (task) => {
  try { vercelWaitUntil(task) } catch { /* no request context (a script): nothing to extend */ }
}
let platformWaitUntil: PlatformWaitUntil = vercelHook

/** Tests only: watch (or replace) what is handed to the platform hook. */
export function setPlatformWaitUntilForTests(hook: PlatformWaitUntil | null): void {
  platformWaitUntil = hook ?? vercelHook
}

const keptAlive = new WeakSet<Promise<unknown>>()

/** Hand `task` to the platform hook (once per promise): the function lives until it settles. */
export function keepAlive(task: Promise<unknown>): void {
  if (keptAlive.has(task)) return
  keptAlive.add(task)
  platformWaitUntil(task.then(() => undefined, () => undefined))
}

/**
 * Next's own refills of stale entries (`unstable_cache` puts them in the store's
 * `pendingRevalidates`, with their Data Cache writes), handed to the platform hook as well. Next
 * 14.2 passes them to a built-in waitUntil only when the platform wires one into its request
 * context; this does not depend on that.
 */
function keepNextRefillsAlive(): void {
  const pending = staticGenerationAsyncStorage.getStore()?.pendingRevalidates
  for (const p of Object.values(pending ?? {})) keepAlive(p as Promise<unknown>)
}

/**
 * Run `task` after the response: kept alive by the platform hook and, in a Next request, also in
 * the store's `pendingRevalidates` (the path Next's own refills take). Outside Next (tests,
 * scripts) it just runs; `settleBackgroundForTests` waits for it.
 */
export function afterResponse(id: string, task: () => Promise<unknown>): void {
  const p = task().then(() => undefined, (err) => console.warn(`[server-cache] ${id}:`, err instanceof Error ? err.message : err))
  keepAlive(p)
  const store = staticGenerationAsyncStorage.getStore()
  if (store) {
    store.pendingRevalidates ??= {}
    store.pendingRevalidates[id] = p
  } else {
    backgroundOutsideNext.add(p)
    void p.finally(() => backgroundOutsideNext.delete(p))
  }
}

/**
 * Run `task` in the background without holding the response (Etap 9d, POST /api/v1/refresh): kept
 * alive only by the platform hook (Vercel's waitUntil). Not in `pendingRevalidates`: outside Vercel,
 * Next holds the response open until those settle (10 s for a refresh, measured on `next start`).
 */
export function inBackground(id: string, task: () => Promise<unknown>): void {
  const p = task().then(() => undefined, (err) => console.warn(`[server-cache] ${id}:`, err instanceof Error ? err.message : err))
  keepAlive(p)
  backgroundOutsideNext.add(p)
  void p.finally(() => backgroundOutsideNext.delete(p))
}

/** Tests only: wait for work started outside a Next request (snapshot refills). */
export async function settleBackgroundForTests(): Promise<void> {
  while (backgroundOutsideNext.size) await Promise.all([...backgroundOutsideNext])
}

export interface CompleteReadCacheOptions<A extends unknown[]> {
  /** Seconds a complete read is served from the cache — each entry gets this ±10 % (jitteredTtl). */
  revalidate: number
  /** Tags for `revalidateTag` (per call, e.g. `agent:<termId>`). */
  tags: (...args: A) => string[]
  /**
   * Past this age the caller waits for a live read instead of being served the entry (and
   * refilling it in the background). Default HARD_CEILING_SECONDS (1 h).
   */
  hardCeilingSeconds?: number
  /**
   * Keep the last complete read in the snapshot store (lib/snapshot-store.ts) under this schema
   * version — SNAPSHOT_VERSION.<read>. With no Data Cache entry (after a deploy) the snapshot is
   * served at once with its real age, under the same hard ceiling, and one refill runs after the
   * response. Bump the version whenever the stored value's shape changes.
   */
  snapshot?: number
  /**
   * This cache refills its stale entries itself, after the response, at most once a minute per
   * entry and instance; Next is told they never go stale. Next logs a stack trace for every
   * background refill that fails: right for one indexer read, not for a hundred packages of one page.
   * The read must say its own failures (the registries' do, in one line per run: lib/registry-queue.ts).
   */
  ownRefill?: boolean
  cache?: CacheImpl
  now?: () => number
  /** Tests only: the draw behind each entry's jittered TTL. */
  random?: () => number
}

/** Past this age an entry is not served while the indexer answers (Etap 7a): the caller waits for a live read. */
export const HARD_CEILING_SECONDS = 3600

/** What Next is told about entries that refill themselves (`ownRefill`): older than any ceiling. */
const NEVER_STALE_SECONDS = 365 * 86_400

/** Entries whose TTL one completeReadCache remembers (per argument list) before forgetting the oldest. */
const TTL_MEMORY = 1000

/** A cached read: call it to read; `refresh(...args)` refills its entry now (Etap 9d). */
export type CachedRead<A extends unknown[], T> = ((...args: A) => Promise<T>) & {
  refresh: (...args: A) => Promise<RefreshOutcome>
}

/**
 * The reads in flight, one list per server process: keyed by cache key and arguments. On
 * `globalThis` because a module-level Map is per module instance, and `next dev` makes a new
 * instance for every route it compiles (see `readOnce`). In production the module is evaluated
 * once, so this is the same list it always was.
 */
function processInflight(): Map<string, Promise<unknown>> {
  const g = globalThis as { __agentscoreReadsInFlight?: Map<string, Promise<unknown>> }
  return (g.__agentscoreReadsInFlight ??= new Map())
}

/** Tests only: forget the reads in flight (a read left pending by one test is not the next one's). */
export function resetInflightForTests(): void {
  processInflight().clear()
}

export function completeReadCache<A extends unknown[], T>(
  key: string,
  read: (...args: A) => Promise<CompleteRead<T>>,
  options: CompleteReadCacheOptions<A>,
): CachedRead<A, T> {
  // Late-bound: a clock captured at module load would outlive a swapped Date (fake timers).
  const now = options.now ?? (() => Date.now())
  const random = options.random ?? Math.random
  // Above any entry's jittered TTL (at most 1.1 ×), so a fresh entry is never past it.
  const ceilingMs = Math.max(options.hardCeilingSeconds ?? HARD_CEILING_SECONDS, options.revalidate * 2) * 1000

  // A read and everything it read in turn: complete only if all of it was; as old as its oldest part.
  const readFresh = async (...args: A): Promise<{ stamped: Stamped; complete: boolean }> => {
    const { value: r, reads } = await collect(() => read(...args))
    // As of when the read answered (a live answer is age 0, however long its pages took).
    const readAt = reads.reduce((min, x) => Math.min(min, x.readAt), now())
    return {
      stamped: { v: encodeForCache(r.value), readAt, ttl: jitteredTtl(options.revalidate, random) },
      complete: r.complete && reads.every((x) => x.complete),
    }
  }

  // Each entry keeps its own TTL, drawn when it was read (Etap 4b-finish): entries filled together
  // at start-up refilled together every 300 s — 37 indexer requests that minute against a typical
  // 15–17. `unstable_cache` judges an entry stale by the `revalidate` of the call, not of the entry,
  // so each call passes the TTL of the entry it last saw (or stored) under these arguments. A fresh
  // draw per call would not spread anything: under steady traffic the first caller with a short
  // draw would refill every entry at ~0.9 × TTL, together again.
  const ttlSeen = new Map<string, number>()
  const rememberTtl = (k: string, ttl: number | undefined) => {
    if (ttl == null) return
    if (!ttlSeen.has(k) && ttlSeen.size >= TTL_MEMORY) ttlSeen.delete(ttlSeen.keys().next().value as string)
    ttlSeen.set(k, ttl)
  }

  // One read in flight per key and arguments on this instance (Etap 4b-finish). Without it, every
  // caller that missed while a read was still running started its own — and Next starts one
  // background refill per request that hits a stale entry — so a slow indexer (60 s 504s, seen under
  // load) multiplied the requests exactly when it could least take them. Concurrent callers share
  // the one read, its result and its completeness; nothing is kept once it settles.
  //
  // The list is the process's, not this module instance's (Etap 13): `next dev` evaluates this
  // module again for every route it compiles, and a list per instance made each of them read the
  // same thing at once — the agent corpus three times in the first seven seconds of a cold start,
  // 51 indexer requests in ten seconds against the 75 a minute allows.
  const inflight = processInflight() as Map<string, Promise<{ stamped: Stamped; complete: boolean }>>
  const flightKey = (a: readonly unknown[]) => `${key}\u0000${JSON.stringify(a)}`
  const readOnce = (...args: A): Promise<{ stamped: Stamped; complete: boolean }> => {
    const k = flightKey(args)
    let p = inflight.get(k)
    if (!p) {
      p = readFresh(...args).finally(() => { if (inflight.get(k) === p) inflight.delete(k) })
      inflight.set(k, p)
    }
    return p
  }

  // The last-good snapshot (Etap 7c): read on a miss, written after a complete read.
  const version = options.snapshot
  const lastSnapshotWrite = new Map<string, number>()
  const readSnapshot = async (args: A): Promise<Snapshot | null> => {
    const store = version != null ? snapshotStore() : null
    if (!store || version == null) return null
    try {
      const text = await store.get(snapshotKeyFor(key, version, args))
      if (!text) return null
      const snap = JSON.parse(text) as Partial<Snapshot>
      // Another build's shape (or another read's) is never served.
      if (snap.key !== key || snap.version !== version || typeof snap.readAt !== 'number' || !('v' in snap)) return null
      // Past the hard ceiling a snapshot is as stale as an entry would be: the caller reads live.
      if (now() - snap.readAt > ceilingMs) return null
      return snap as Snapshot
    } catch (err) {
      console.warn(`[server-cache] ${key}: snapshot unread:`, err instanceof Error ? err.message : err)
      return null
    }
  }
  const writeSnapshot = async (args: A, stamped: Stamped): Promise<void> => {
    const store = version != null ? snapshotStore() : null
    if (!store || version == null) return
    const sk = snapshotKeyFor(key, version, args)
    const last = lastSnapshotWrite.get(sk)
    if (last != null && now() - last < SNAPSHOT_WRITE_INTERVAL_MS) return
    lastSnapshotWrite.set(sk, now())
    const snap: Snapshot = { key, version, readAt: stamped.readAt, v: stamped.v }
    try {
      await store.set(sk, JSON.stringify(snap), (2 * ceilingMs) / 1000)
    } catch (err) {
      lastSnapshotWrite.delete(sk)
      console.warn(`[server-cache] ${key}: snapshot not written:`, err instanceof Error ? err.message : err)
    }
  }

  // The cached call for these arguments. `force`: refill now (refresh below). Every run of the
  // callback (a miss, a stale entry's background refill, a forced refill) is kept alive until it
  // has finished, stored included (Etap 9d): a refill left running after the response is not
  // guaranteed to finish on a serverless platform.
  const makeCached = (args: A, force: boolean) => {
    const k = JSON.stringify(args)
    return (options.cache ?? defaultCache)(
      (...a: A) => {
        const run = refill(force, ...a)
        keepAlive(run)
        return run
      },
      // The version is part of the key (2026-12-30): a build whose callback compiles to the same source
      // keeps the Data Cache of the build before it, and would be served values of the older shape.
      [version != null ? `agentscore:${key}:${version}` : `agentscore:${key}`],
      { revalidate: options.ownRefill ? NEVER_STALE_SECONDS : ttlSeen.get(k) ?? options.revalidate, tags: [key, ...options.tags(...args)], ...(force ? { force: true } : {}) },
    )
  }

  const refill = async (force: boolean, ...a: A): Promise<Stamped> => {
    const wait = !force && version != null && snapshotStore() ? callerStore.getStore() : undefined
    if (wait) {
      // Called on a miss (the caller waits on this callback) or as the background refill of a
      // stale entry (started while the cached value is being returned)? One macrotask later only
      // the refill's caller has its value. On a miss a snapshot answers at once (thrown, so
      // nothing is stored: the caller serves it and starts the one refill after the response).
      await new Promise((r) => setTimeout(r, 0))
      if (!wait.settled) {
        const snap = await readSnapshot(a)
        if (snap) throw new SnapshotServe(snap)
      }
    }
    // A forced refill reads after anything already in flight (which may predate the change it
    // was asked for), never shares it.
    if (force) await inflight.get(flightKey(a))?.catch(() => undefined)
    const { stamped, complete } = await readOnce(...a)
    if (!complete) throw new IncompleteRead(stamped, key)
    rememberTtl(JSON.stringify(a), stamped.ttl) // about to be stored: this is the entry's TTL now
    await writeSnapshot(a, stamped) // only a complete read is ever kept (rule 1)
    return stamped
  }

  const getter = async (...args: A): Promise<T> => {
    const k = JSON.stringify(args)
    const cached = makeCached(args, false)
    let stamped: Stamped
    try {
      const wait: CallerWait = { settled: false }
      try {
        stamped = await callerStore.run(wait, () => cached(...args))
      } finally {
        wait.settled = true // before any macrotask: a stale entry's refill sees it (the callback above)
        keepNextRefillsAlive() // a stale entry: Next's refill (and its Data Cache write) runs on after the response
      }
      rememberTtl(k, stamped.ttl)
    } catch (e) {
      if (isSnapshotServe(e)) {
        // No Data Cache entry (a new build), a snapshot under the ceiling: served now, with its age.
        // One refill after the response, outside this caller (its own ledger: it shapes later answers).
        afterResponse(`agentscore:snapshot-refill:${key}:${k}`, () =>
          ledgerStore.run({ reads: [], parent: null }, () => callerStore.run(undefined, () => cached(...args))))
        record({ key, readAt: e.snapshot.readAt, cached: true, complete: true })
        return decodeFromCache<T>(e.snapshot.v)
      }
      if (!isIncomplete(e)) throw e
      record({ key, readAt: e.stamped.readAt, cached: false, complete: false })
      return decodeFromCache<T>(e.stamped.v)
    }
    const t = now()
    if (t - stamped.readAt > ceilingMs) {
      // Past the hard ceiling (a long quiet spell or a long outage): read live, returned as-is.
      // Under it, the entry was served below and `unstable_cache` refills it in the background.
      let live: { stamped: Stamped; complete: boolean }
      try {
        // Next refills no entry of an `ownRefill` read, so what was read here is stored here.
        live = options.ownRefill ? await storeNow(args) : await readOnce(...args)
      } catch (err) {
        // The indexer can't be read: the last complete read, with its real age — never an error
        // while we hold good data, never data passed off as fresh (REPO_MAP §7 rule 6).
        console.warn(`[server-cache] ${key}: live read failed, serving the last complete read (${Math.round((t - stamped.readAt) / 1000)} s old):`, err instanceof Error ? err.message : err)
        record({ key, readAt: stamped.readAt, cached: true, complete: true })
        return decodeFromCache<T>(stamped.v)
      }
      record({ key, readAt: live.stamped.readAt, cached: false, complete: live.complete })
      return decodeFromCache<T>(live.stamped.v)
    }
    // Served at once, whatever its age under the ceiling, with that age (stale-while-revalidate:
    // past its TTL `unstable_cache` has already started the one background refill, through
    // readOnce). A value this request stored itself was read live (age ≈ 0); one read earlier is cached.
    if (options.ownRefill && t - stamped.readAt > (stamped.ttl ?? options.revalidate) * 1000 && mayRefresh(k)) {
      afterResponse(`agentscore:own-refill:${key}:${k}`, () => ledgerStore.run({ reads: [], parent: null }, () => callerStore.run(undefined, async () => {
        await storeNow(args).catch(() => {}) // said by the read itself
        await new Promise((r) => setTimeout(r, REFRESH_WRITE_GRACE_MS))
      })))
    }
    record({ key, readAt: stamped.readAt, cached: t - stamped.readAt >= 1000, complete: true })
    return decodeFromCache<T>(stamped.v)
  }

  /** A read now, stored when it is complete. An incomplete one is answered and not stored; a failed one throws. */
  const storeNow = async (args: A): Promise<{ stamped: Stamped; complete: boolean }> => {
    try {
      return { stamped: await makeCached(args, true)(...args), complete: true }
    } catch (e) {
      if (isIncomplete(e)) return { stamped: e.stamped, complete: false }
      throw e
    }
  }

  // Refill now (Etap 9d): a fresh read stored over the entry if it is complete; the old entry stays
  // otherwise. At most one per key and arguments per REFRESH_MIN_INTERVAL_MS on this instance.
  const lastRefresh = new Map<string, number>()
  const mayRefresh = (k: string): boolean => {
    const last = lastRefresh.get(k)
    if (last != null && now() - last < REFRESH_MIN_INTERVAL_MS) return false
    if (!lastRefresh.has(k) && lastRefresh.size >= TTL_MEMORY) lastRefresh.delete(lastRefresh.keys().next().value as string)
    lastRefresh.set(k, now())
    return true
  }
  const refresh = async (...args: A): Promise<RefreshOutcome> => {
    const k = JSON.stringify(args)
    if (!mayRefresh(k)) return 'skipped'
    try {
      // Its own ledger and no caller wait: it shapes later answers, not this request's.
      const stamped = await ledgerStore.run({ reads: [], parent: null }, () => callerStore.run(undefined, () => makeCached(args, true)(...args)))
      rememberTtl(k, stamped.ttl)
      // The store's write runs after the call returns (next 14.2 cacheNewResult is not awaited on
      // this path): stay alive long enough for it to land.
      await new Promise((r) => setTimeout(r, REFRESH_WRITE_GRACE_MS))
      return 'refreshed'
    } catch (e) {
      if (!isIncomplete(e)) console.warn(`[server-cache] ${key}: refresh failed, the entry is kept:`, e instanceof Error ? e.message : e)
      return 'kept'
    }
  }

  const exposed = Object.assign(getter, { refresh })
  refreshers.set(key, refresh as (...args: unknown[]) => Promise<RefreshOutcome>)
  return exposed
}

/** What a refresh did: stored a fresh complete read, kept the old entry (incomplete or failed read), or skipped (one ran just now). */
export type RefreshOutcome = 'refreshed' | 'kept' | 'skipped'

/** A key is refreshed at most this often per instance: a burst of writes costs one read per key per minute (docs/OPS.md, the budget). */
export const REFRESH_MIN_INTERVAL_MS = 60_000

/** How long a refresh stays alive after its read, for the Data Cache write to land. */
export let REFRESH_WRITE_GRACE_MS = 1_500

/** Tests only. */
export function setRefreshWriteGraceForTests(ms: number): void {
  REFRESH_WRITE_GRACE_MS = ms
}

/** Every completeReadCache's refresh, by key (POST /api/v1/refresh names keys, never functions). */
const refreshers = new Map<string, (...args: unknown[]) => Promise<RefreshOutcome>>()

/** Refill one cached read now. A key no module registered yet answers 'kept' (nothing to refill). */
export function refreshCachedRead(key: string, args: readonly unknown[] = []): Promise<RefreshOutcome> {
  const r = refreshers.get(key)
  return r ? r(...args) : Promise.resolve('kept')
}

/** The TTLs (seconds) — one place, quoted by REPO_MAP §3 and llms.txt. */
export const SERVER_CACHE_TTL = {
  agentCorpus: 60,
  platformStats: 300,
  domains: 60,
  agentDetail: 30,
  evaluatorLeaderboard: 300,
  /** /leaderboard (contributors) — was its own unstable_cache at the same 300 s. */
  contributorLeaderboard: 300,
  /** The ERC-8004 cohort (identity links + declarations) behind the cohort agent detail. */
  erc8004Cohort: 300,
  /** Attestations on every ERC-8004 cohort agent — the /agents attester lines (AgentScore rows' come with the corpus). */
  cohortAttestations: 60,
  /** The list's items (Etap 10b): the seed list, the tool atoms people trust, and who trusts them (lib/items-list.ts). */
  items: 60,
  /** Etap 14c: what a tool says about itself (its GitHub topics, npm keywords, PyPI classifiers), per source. */
  itemDeclared: 6 * 3600,
  /** Etap 16: what a public repo runs on (lib/repo-read.ts), per repo. */
  mapRepo: 6 * 3600,
  /** Etap 17 B: a registry's facts (lib/registry-facts-read.ts): npm's release dates, OSV's advisories, the file that confirms a repository. */
  npmTimes: 6 * 3600,
  advisories: 6 * 3600,
  repoNames: 6 * 3600,
  npmMaintainers: 6 * 3600,
} as const

/**
 * Hard ceilings (seconds) where one is set per key (Etap 7a): under it a complete entry is served at
 * once with its age and refilled in the background; past it the caller waits for a live read. The
 * shared, slow-changing reads — the /agents list's three parts (the corpus, the cohort and its
 * attestations) and /stats' parts — get 24 h: every answer shows its age, and the warm-up job
 * (warm-cache.yml) is best-effort, so a visitor waits for a live read only when there is no entry.
 * Everything else keeps the default HARD_CEILING_SECONDS (1 h).
 */
export const SERVER_CACHE_CEILING = {
  agentCorpus: 86_400,
  erc8004Cohort: 86_400,
  cohortAttestations: 86_400,
  items: 86_400,
  itemDeclared: 86_400,
  platformStats: 86_400,
  domains: 86_400,
  evaluatorLeaderboard: 86_400,
  npmTimes: 86_400,
  advisories: 86_400,
  repoNames: 86_400,
  npmMaintainers: 86_400,
} as const

/**
 * Snapshot schema versions (Etap 7c) — one per read kept in the snapshot store, the same reads as
 * SERVER_CACHE_CEILING. Bump a read's version in the same change that alters what it stores (its
 * value's shape or meaning): a new build then ignores snapshots in the old shape.
 */
export const SNAPSHOT_VERSION = {
  // 2 (Etap 10a): every person in an attestation entry carries `putInWei` and `since`.
  // 3 (Etap 11): every entry carries both sides (`againstStakes`, `bothSides`); an entry can have people only against.
  // 4 (Etap 12): every agent carries `people` / `peoplePending`, and `score.kind`.
  agentCorpus: 4,
  erc8004Cohort: 1,
  cohortAttestations: 3,
  // 2 (Etap 11): the items' attestation entries carry both sides.
  items: 2,
  // 1 (Etap 14c): `{ source, words }`, one source's declared words.
  // 2 (Etap 17 B): the registry's whole document as the facts read it (lib/registry-docs.ts), words included.
  // 3 (2026-12-30): a PyPI document carries who maintains the project.
  // 4 (2026-12-30): an npm document carries the packages it names (`needs`).
  itemDeclared: 4,
  // 1 (Etap 17 B): `{ firstReleaseAt, lastReleaseAt }` · `{ ids, more }` · `{ name, workspace }`.
  npmTimes: 1,
  advisories: 1,
  repoNames: 1,
  npmMaintainers: 1,
  // 2 (Etap 10a): agentsEstablished / agentsVerified count people past the dust floor, after 7 days.
  platformStats: 2,
  domains: 1,
  // 2 (Etap 10a): a position's value is the contract's previewRedeem; PositionPNL carries `curveId`.
  evaluatorLeaderboard: 2,
} as const
