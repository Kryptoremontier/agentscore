/**
 * How many times a public repo was put on the map (Etap 16): one counter per UTC day, in the store and
 * with the rules of the gate's counter (lib/gate-calls.ts). A number and a day, nothing else: not which
 * repo, not who, not whether it is the same one again. A pasted config never comes here.
 *
 * No store → nothing is counted and the number is null, never 0. A slow or failing store never holds
 * or fails an answer.
 */

import { GATE_COUNT_TIMEOUT_MS, gateCallStore, isInternalCall } from './gate-calls'

export const MAP_ASKS_DAYS = 14
const DAY = 86_400_000
const KEEP_SECONDS = 45 * 86_400
const PREFIX = `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:map-repos:v1`
export const mapAskDayKey = (at: number) => `${PREFIX}:${new Date(at).toISOString().slice(0, 10)}`

export async function recordMapRepo(headers?: Pick<Headers, 'get'> | null, now: number = Date.now()): Promise<void> {
  const store = isInternalCall(headers) ? null : gateCallStore()
  if (!store) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    store.incr(mapAskDayKey(now), KEEP_SECONDS).catch((err) => console.warn('[map-asks] count dropped:', err instanceof Error ? err.message : err)),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, GATE_COUNT_TIMEOUT_MS) }),
  ])
  clearTimeout(timer)
}

export type MapAsksRead = { status: 'read'; repos: number; days: number } | { status: 'not-connected' } | { status: 'unread' }

/** The last 14 UTC days together, today included. */
export async function readMapRepos(now: number = Date.now()): Promise<MapAsksRead> {
  const store = gateCallStore()
  if (!store) return { status: 'not-connected' }
  try {
    const values = await store.mget(Array.from({ length: MAP_ASKS_DAYS }, (_, i) => mapAskDayKey(now - i * DAY)))
    const repos = values.reduce((sum, v) => sum + (v === null ? 0 : Number(v)), 0)
    return Number.isSafeInteger(repos) && repos >= 0 ? { status: 'read', repos, days: MAP_ASKS_DAYS } : { status: 'unread' }
  } catch {
    return { status: 'unread' }
  }
}
