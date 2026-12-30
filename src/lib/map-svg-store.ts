/**
 * The README picture's cache (Etap 16, run 2), on the server. A view of /map/<owner>/<repo>.svg is
 * answered from what is kept here and never starts a read of GitHub or of the indexer by itself:
 *
 * - A picture is **made** when the repo's map is read for somebody: a visit to /map?q=<repo>, a
 *   link preview (`keepPicture`, called by lib/map-address.ts; the home page's three are read only in part and make none). What is kept is the
 *   picture's few numbers (lib/map-svg.ts `SvgPicture`): public facts about a public repo, and nothing
 *   about who asked.
 * - A view of a repo nobody has put on the map answers the neutral "Not on the map yet" picture and
 *   reads nothing: a stranger cannot make us read a repo by asking for its picture.
 * - A kept picture older than `SVG_FRESH_MS` is **served as it is** while a new one is made after the
 *   response, at most once per `SVG_RETRY_MS` for a repo, wherever the request lands (the time of the
 *   last try is kept with the picture). The new one comes from the map's own cached reads
 *   (lib/repo-read.ts keeps a repo 6 hours; who spoke is the list's shared read).
 * - Per repo, the store is asked at most once a minute by one server process (`LOOK_MS`); every view
 *   in between is answered from memory. All repos together: `LOOKS_A_MINUTE`; past it, a repo this
 *   process does not know gets the "busy" picture and the store is left alone.
 *
 * The store is the snapshot store (Upstash, lib/snapshot-store.ts). Without one, pictures live in this
 * process only. A slow or failing store never fails a view.
 */

import { snapshotStore } from './snapshot-store'
import { createRateLimiter } from './rate-limit'
import { isPicture, type SvgPicture } from './map-svg'

export const SVG_FRESH_MS = 6 * 3600_000
export const SVG_RETRY_MS = 3600_000
/** A picture nobody has looked at for this long is forgotten. */
export const SVG_KEEP_SECONDS = 45 * 86_400
export const LOOK_MS = 60_000
export const LOOKS_A_MINUTE = 240
const MEMORY_MAX = 2_000

/** `picture: null` with `gone`: GitHub said there is no such public repo. */
export interface KeptPicture { picture: SvgPicture | null; gone?: boolean; madeAt: number; triedAt: number }

const PREFIX = `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:map-svg:v1`
export const svgKey = (repo: string) => `${PREFIX}:${repo.toLowerCase()}`

interface Remembered { kept: KeptPicture | null; lookedAt: number }
/** One memory per server process (`next dev` evaluates a module again per route). */
function memory(): Map<string, Remembered> {
  const g = globalThis as { __agentscoreMapSvg?: Map<string, Remembered> }
  return (g.__agentscoreMapSvg ??= new Map())
}
let looks = createRateLimiter({ limit: LOOKS_A_MINUTE, windowMs: 60_000 })

/** Tests only. */
export function resetSvgMemoryForTests(): void {
  memory().clear()
  looks = createRateLimiter({ limit: LOOKS_A_MINUTE, windowMs: 60_000 })
}

function remember(repo: string, kept: KeptPicture | null, now: number) {
  const m = memory()
  if (m.size >= MEMORY_MAX && !m.has(repo)) m.clear()
  m.set(repo, { kept, lookedAt: now })
}

function parse(text: string | null): KeptPicture | null {
  if (!text) return null
  try {
    const v = JSON.parse(text) as KeptPicture
    const sound = !!v && Number.isFinite(v.madeAt) && Number.isFinite(v.triedAt) && (v.picture === null ? v.gone === true : isPicture(v.picture))
    return sound ? { picture: v.picture, gone: v.gone === true ? true : undefined, madeAt: v.madeAt, triedAt: v.triedAt } : null
  } catch {
    return null
  }
}

async function write(repo: string, kept: KeptPicture, now: number): Promise<void> {
  remember(repo, kept, now)
  await snapshotStore()?.set(svgKey(repo), JSON.stringify(kept), SVG_KEEP_SECONDS).catch((err) => console.warn('[map-svg] picture not kept:', err instanceof Error ? err.message : err))
}

/** How long this process does not write the same picture again: the home page reads its three repos every few minutes. */
const SAME_MS = 3 * 3600_000

/** Keep the picture a read has just made. A picture whose people could not be read never replaces one that says who spoke. */
export async function keepPicture(repo: string, picture: SvgPicture, now: number = Date.now()): Promise<void> {
  const key = repo.toLowerCase()
  const mine = memory().get(key)?.kept
  if (mine?.picture && now - mine.madeAt < SAME_MS && JSON.stringify(mine.picture) === JSON.stringify(picture)) return
  if (picture.spoken === null) {
    const look = await lookPicture(key, now)
    if (look.status === 'kept' && look.kept.picture?.spoken) return write(key, { ...look.kept, triedAt: now }, now)
  }
  return write(key, { picture, madeAt: now, triedAt: now }, now)
}

/** GitHub says there is no public repo at this address: a kept picture of it is not shown any more. A typo never gets an entry. */
export async function keepGone(repo: string, now: number = Date.now()): Promise<void> {
  const key = repo.toLowerCase()
  const look = await lookPicture(key, now)
  if (look.status === 'kept' && !look.kept.gone) await write(key, { picture: null, gone: true, madeAt: now, triedAt: now }, now)
}

export type SvgLook =
  | { status: 'kept'; kept: KeptPicture; stale: boolean }
  /** Nobody has put this repo on the map. */
  | { status: 'unknown' }
  /** Too many repos asked of the store in this minute. */
  | { status: 'busy' }

/** What is kept for a repo. Reads the store at most once a minute per repo; never anything else. */
export async function lookPicture(repo: string, now: number = Date.now()): Promise<SvgLook> {
  const key = repo.toLowerCase()
  const answer = (kept: KeptPicture | null): SvgLook => (kept ? { status: 'kept', kept, stale: now - kept.madeAt > SVG_FRESH_MS } : { status: 'unknown' })
  const had = memory().get(key)
  if (had && now - had.lookedAt < LOOK_MS) return answer(had.kept)
  const store = snapshotStore()
  if (!store) return answer(had?.kept ?? null)
  if (!looks.take('all').ok) return had?.kept ? answer(had.kept) : { status: 'busy' }
  try {
    const kept = parse(await store.get(svgKey(key)))
    // A store that has forgotten what this process still holds: the process's copy stands.
    remember(key, kept ?? had?.kept ?? null, now)
    return answer(kept ?? had?.kept ?? null)
  } catch {
    remember(key, had?.kept ?? null, now)
    return answer(had?.kept ?? null)
  }
}

/**
 * May a new picture be made for this stale one now? At most once per `SVG_RETRY_MS` for a repo: the
 * try is written down before the read starts, so a second server that looks a minute later sees it.
 */
export async function claimRefresh(repo: string, kept: KeptPicture, now: number = Date.now()): Promise<boolean> {
  if (now - kept.madeAt <= SVG_FRESH_MS || now - kept.triedAt < SVG_RETRY_MS) return false
  await write(repo.toLowerCase(), { ...kept, triedAt: now }, now)
  return true
}
