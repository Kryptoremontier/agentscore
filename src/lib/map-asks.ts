/**
 * How many times a public repo was put on the map (Etap 16): one counter per UTC day, in the store and
 * with the rules of the gate's counter (lib/gate-calls.ts). A number and a day, nothing else: not which
 * repo, not who, not whether it is the same one again. A pasted config never comes here.
 *
 * Run 2 counts two more things the same way: list links opened (`lists`), and Trust or Against started
 * from a list (`says`). A number and a day: not which list, not which tool, nothing about the visitor.
 *
 * Two more since 2026-12-29: how many times Trust or Against was pressed under the picture (until 2026-12-30: "Say it for viem")
 * (`presses`), and Trust or Against started from any map (`started`). Which tool, and who, is kept nowhere.
 *
 * And how many times a map was shared, by way (`shares`, 2026-12-30): the phone's sheet, X, Telegram,
 * Discord, the link, the picture. The way and a day: not which map, not who.
 *
 * And how many READMEs carry a map (`readmes`): the repos whose picture GitHub's image proxy has asked
 * for, as public repo names, each with the time it was last asked for. A name leaves 12 months after that (Etap 20 A). The proxy stands
 * between us and whoever reads a README, so there is nothing about a reader to keep, and nothing is.
 *
 * No store → nothing is counted and the number is null, never 0. A slow or failing store never holds
 * or fails an answer.
 */

import { GATE_COUNT_TIMEOUT_MS, gateCallStore, isInternalCall } from './gate-calls'
import { upstashCommandFromEnv, type UpstashCommand } from './snapshot-store'
import { SHARE_WAYS, type ShareWay } from './map-post'

export const MAP_ASKS_DAYS = 14
const DAY = 86_400_000
const KEEP_SECONDS = 45 * 86_400
/** What is counted: repos put on the map, list links opened, Trust or Against started from a list; Trust or Against under a picture pressed, Trust or Against started from any map (a list too). */
export type MapCount = 'repos' | 'lists' | 'says' | 'presses' | 'started' | `share-${ShareWay}`
const NAME: Record<MapCount, string> = { repos: 'map-repos', lists: 'map-lists', says: 'map-list-says', presses: 'map-button', started: 'map-started', ...(Object.fromEntries(SHARE_WAYS.map((w) => [`share-${w}`, `map-share-${w}`])) as Record<`share-${ShareWay}`, string>) }
const prefix = (what: MapCount) => `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:${NAME[what]}:v1`
export const mapCountDayKey = (what: MapCount, at: number) => `${prefix(what)}:${new Date(at).toISOString().slice(0, 10)}`
export const mapAskDayKey = (at: number) => mapCountDayKey('repos', at)

export async function recordMapCount(what: MapCount, headers?: Pick<Headers, 'get'> | null, now: number = Date.now()): Promise<void> {
  const store = isInternalCall(headers) ? null : gateCallStore()
  if (!store) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    store.incr(mapCountDayKey(what, now), KEEP_SECONDS).catch((err) => console.warn('[map-asks] count dropped:', err instanceof Error ? err.message : err)),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, GATE_COUNT_TIMEOUT_MS) }),
  ])
  clearTimeout(timer)
}
export const recordMapRepo = (headers?: Pick<Headers, 'get'> | null, now: number = Date.now()) => recordMapCount('repos', headers, now)

/** Repo names, each with when it was last seen: note one, count the ones seen in the last 12 months. */
export interface ReadmeStore { add(repo: string, now: number): Promise<void>; count(now: number): Promise<number> }
export const README_KEEP_MS = 365 * DAY
const README_KEY = () => `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:map-readmes:v2`
/** Until Etap 20 A: a plain set with no dates and no end. */
const README_OLD_KEY = () => `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:map-readmes:v1`

/**
 * The store over Redis commands: a sorted set by last-seen time. The names of the older set are kept and get the same
 * limit from the day they are first found here: the old set is given 12 months, once, and its names are copied with that
 * day as their date, where they have none (`NX`). It is copied again until it is gone, because the build before this one
 * may still be writing to it.
 */
export function readmeStoreOn(call: UpstashCommand): ReadmeStore {
  let copiedAt = 0
  const copyOld = async (now: number) => {
    if (now - copiedAt < DAY) return
    const names = await call(['SMEMBERS', README_OLD_KEY()], GATE_COUNT_TIMEOUT_MS)
    if (Array.isArray(names) && names.length > 0) {
      if (Number(await call(['TTL', README_OLD_KEY()], GATE_COUNT_TIMEOUT_MS)) === -1) await call(['EXPIRE', README_OLD_KEY(), README_KEEP_MS / 1000], GATE_COUNT_TIMEOUT_MS)
      await call(['ZADD', README_KEY(), 'NX', ...names.flatMap((n) => [now, String(n)])], GATE_COUNT_TIMEOUT_MS)
    }
    copiedAt = now
  }
  const dropOld = (now: number) => call(['ZREMRANGEBYSCORE', README_KEY(), '-inf', now - README_KEEP_MS], GATE_COUNT_TIMEOUT_MS)
  return {
    add: async (repo, now) => {
      await copyOld(now)
      await call(['ZADD', README_KEY(), now, repo], GATE_COUNT_TIMEOUT_MS)
      await dropOld(now)
    },
    count: async (now) => {
      await copyOld(now)
      await dropOld(now)
      return Number(await call(['ZCARD', README_KEY()]))
    },
  }
}
let readmeOverride: ReadmeStore | null | undefined
function readmeStore(): ReadmeStore | null {
  if (readmeOverride !== undefined) return readmeOverride
  const call = upstashCommandFromEnv()
  return call ? (fromEnv ??= readmeStoreOn(call)) : null
}
/** One per process: it remembers when the older set was last copied. */
let fromEnv: ReadmeStore | undefined
export function setReadmeStoreForTests(store: ReadmeStore | null | undefined): void { readmeOverride = store; told.clear() }
export function memoryReadmeStore(): ReadmeStore & { data: Map<string, number>; adds: number } {
  const data = new Map<string, number>()
  const store = {
    data, adds: 0,
    add: async (repo: string, now: number) => { store.adds++; data.set(repo, now) },
    count: async (now: number) => [...data.values()].filter((at) => at > now - README_KEEP_MS).length,
  }
  return store
}

/** GitHub's image proxy names itself ("github-camo (…)"): a README on GitHub is where it asks from. */
export const isGitHubProxy = (headers: Pick<Headers, 'get'> | null | undefined): boolean => /^github-camo\b/i.test(headers?.get('user-agent') ?? '')
/** Each repo is sent to the store once a day by a server process: 1,000 views are one write, and a README that stays keeps its name. */
const told = new Map<string, number>()
const TOLD_MAX = 5_000

/** A kept picture was asked for by GitHub's proxy: its repo is in a README there. Never awaited by the answer. */
export async function recordReadme(repo: string, headers: Pick<Headers, 'get'> | null | undefined, now: number = Date.now()): Promise<void> {
  const name = repo.toLowerCase()
  if (!isGitHubProxy(headers) || now - (told.get(name) ?? -DAY) < DAY) return
  const store = readmeStore()
  if (!store) return
  if (told.size >= TOLD_MAX) told.clear()
  told.set(name, now)
  await store.add(name, now).catch((err) => { told.delete(name); console.warn('[map-asks] readme not counted:', err instanceof Error ? err.message : err) })
}

/** `lists`, `says` and `readmes` (run 2), then `presses` and `started`, then `shares`, are additions: an older reader of this answer finds `repos` where it was.
 *  `readmes` is the last 12 months, not the last 14 days; null when that one could not be read. */
export type MapAsksRead = { status: 'read'; repos: number; lists: number; says: number; readmes: number | null; days: number; presses: number; started: number; shares: Record<ShareWay, number> } | { status: 'not-connected' } | { status: 'unread' }

const COUNTS: readonly MapCount[] = ['repos', 'lists', 'says', 'presses', 'started', ...SHARE_WAYS.map((w) => `share-${w}` as const)]

/** The last 14 UTC days together, today included: one request to the store for all of them. */
export async function readMapRepos(now: number = Date.now()): Promise<MapAsksRead> {
  const store = gateCallStore()
  if (!store) return { status: 'not-connected' }
  try {
    const readmes = readmeStore()?.count(now).then((n) => (Number.isSafeInteger(n) && n >= 0 ? n : null), () => null) ?? null
    const values = await store.mget(COUNTS.flatMap((what) => Array.from({ length: MAP_ASKS_DAYS }, (_, i) => mapCountDayKey(what, now - i * DAY))))
    const sums = COUNTS.map((_, c) => values.slice(c * MAP_ASKS_DAYS, (c + 1) * MAP_ASKS_DAYS).reduce((sum: number, v) => sum + (v === null ? 0 : Number(v)), 0))
    const [repos, lists, says, presses, started, ...shared] = sums
    return sums.every((n) => Number.isSafeInteger(n) && n >= 0) ? { status: 'read', repos, lists, says, readmes: await readmes, days: MAP_ASKS_DAYS, presses, started, shares: Object.fromEntries(SHARE_WAYS.map((w, i) => [w, shared[i]])) as Record<ShareWay, number> } : { status: 'unread' }
  } catch {
    return { status: 'unread' }
  }
}
