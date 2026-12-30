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
 * for, as one set of public repo names (the pictures are kept under the same names). The proxy stands
 * between us and whoever reads a README, so there is nothing about a reader to keep, and nothing is.
 *
 * No store → nothing is counted and the number is null, never 0. A slow or failing store never holds
 * or fails an answer.
 */

import { GATE_COUNT_TIMEOUT_MS, gateCallStore, isInternalCall } from './gate-calls'
import { upstashCommandFromEnv } from './snapshot-store'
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

/** A set of repo names: add one, count them. Upstash's SADD and SCARD. */
export interface ReadmeStore { add(repo: string): Promise<void>; count(): Promise<number> }
const README_KEY = () => `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:map-readmes:v1`
let readmeOverride: ReadmeStore | null | undefined
function readmeStore(): ReadmeStore | null {
  if (readmeOverride !== undefined) return readmeOverride
  const call = upstashCommandFromEnv()
  if (!call) return null
  return {
    add: async (repo) => { await call(['SADD', README_KEY(), repo], GATE_COUNT_TIMEOUT_MS) },
    count: async () => Number(await call(['SCARD', README_KEY()])),
  }
}
export function setReadmeStoreForTests(store: ReadmeStore | null | undefined): void { readmeOverride = store; told.clear() }
export function memoryReadmeStore(): ReadmeStore & { data: Set<string>; adds: number } {
  const data = new Set<string>()
  const store = { data, adds: 0, add: async (repo: string) => { store.adds++; data.add(repo) }, count: async () => data.size }
  return store
}

/** GitHub's image proxy names itself ("github-camo (…)"): a README on GitHub is where it asks from. */
export const isGitHubProxy = (headers: Pick<Headers, 'get'> | null | undefined): boolean => /^github-camo\b/i.test(headers?.get('user-agent') ?? '')
/** Each repo is sent to the store once by a server process: 1,000 views are one write, or none. */
const told = new Set<string>()
const TOLD_MAX = 5_000

/** A kept picture was asked for by GitHub's proxy: its repo is in a README there. Never awaited by the answer. */
export async function recordReadme(repo: string, headers: Pick<Headers, 'get'> | null | undefined): Promise<void> {
  const name = repo.toLowerCase()
  if (!isGitHubProxy(headers) || told.has(name)) return
  const store = readmeStore()
  if (!store) return
  if (told.size >= TOLD_MAX) told.clear()
  told.add(name)
  await store.add(name).catch((err) => { told.delete(name); console.warn('[map-asks] readme not counted:', err instanceof Error ? err.message : err) })
}

/** `lists`, `says` and `readmes` (run 2), then `presses` and `started`, then `shares`, are additions: an older reader of this answer finds `repos` where it was.
 *  `readmes` is every README so far, not the last 14 days; null when that one could not be read. */
export type MapAsksRead = { status: 'read'; repos: number; lists: number; says: number; readmes: number | null; days: number; presses: number; started: number; shares: Record<ShareWay, number> } | { status: 'not-connected' } | { status: 'unread' }

const COUNTS: readonly MapCount[] = ['repos', 'lists', 'says', 'presses', 'started', ...SHARE_WAYS.map((w) => `share-${w}` as const)]

/** The last 14 UTC days together, today included: one request to the store for all of them. */
export async function readMapRepos(now: number = Date.now()): Promise<MapAsksRead> {
  const store = gateCallStore()
  if (!store) return { status: 'not-connected' }
  try {
    const readmes = readmeStore()?.count().then((n) => (Number.isSafeInteger(n) && n >= 0 ? n : null), () => null) ?? null
    const values = await store.mget(COUNTS.flatMap((what) => Array.from({ length: MAP_ASKS_DAYS }, (_, i) => mapCountDayKey(what, now - i * DAY))))
    const sums = COUNTS.map((_, c) => values.slice(c * MAP_ASKS_DAYS, (c + 1) * MAP_ASKS_DAYS).reduce((sum: number, v) => sum + (v === null ? 0 : Number(v)), 0))
    const [repos, lists, says, presses, started, ...shared] = sums
    return sums.every((n) => Number.isSafeInteger(n) && n >= 0) ? { status: 'read', repos, lists, says, readmes: await readmes, days: MAP_ASKS_DAYS, presses, started, shares: Object.fromEntries(SHARE_WAYS.map((w, i) => [w, shared[i]])) as Record<ShareWay, number> } : { status: 'unread' }
  } catch {
    return { status: 'unread' }
  }
}
