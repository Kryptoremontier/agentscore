/**
 * What is counted about the config check (Etap 17, run B), for /admin/setup: three numbers per UTC
 * day, in the store and with the rules of the gate's counter (lib/gate-calls.ts):
 *
 *   checks   configs checked
 *   warned   of them, the ones where at least one address had a registry warning
 *   said     browser sessions that, after a check, said something (Trust or Against) about a tool
 *
 * A number and a day, nothing else: not which addresses, not who, not what was said. No store →
 * nothing is counted and the numbers are null, never 0. A slow or failing store never holds or fails
 * an answer.
 */

import { GATE_COUNT_TIMEOUT_MS, gateCallStore, isInternalCall } from './gate-calls'

export const CONFIG_CHECKS_DAYS = 14
const DAY = 86_400_000
const KEEP_SECONDS = 75 * 86_400
export type ConfigCount = 'checks' | 'warned' | 'said'
export const CONFIG_COUNTS: readonly ConfigCount[] = ['checks', 'warned', 'said']
const PREFIX = `agentscore:${process.env.NEXT_PUBLIC_NETWORK || 'testnet'}:config-checks:v1`
export const configCountDayKey = (what: ConfigCount, at: number) => `${PREFIX}:${what}:${new Date(at).toISOString().slice(0, 10)}`

export async function recordConfigCount(what: readonly ConfigCount[], headers?: Pick<Headers, 'get'> | null, now: number = Date.now()): Promise<void> {
  const store = isInternalCall(headers) ? null : gateCallStore()
  if (!store || what.length === 0) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    Promise.all(what.map((w) => store.incr(configCountDayKey(w, now), KEEP_SECONDS).catch((err) => console.warn('[config-checks] count dropped:', err instanceof Error ? err.message : err)))),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, GATE_COUNT_TIMEOUT_MS) }),
  ])
  clearTimeout(timer)
}

export type ConfigChecksRead = { status: 'read'; checks: number; warned: number; said: number; days: number } | { status: 'not-connected' } | { status: 'unread' }

/** The last 14 UTC days together, today included. */
export async function readConfigChecks(now: number = Date.now()): Promise<ConfigChecksRead> {
  const store = gateCallStore()
  if (!store) return { status: 'not-connected' }
  try {
    const keys = CONFIG_COUNTS.flatMap((w) => Array.from({ length: CONFIG_CHECKS_DAYS }, (_, i) => configCountDayKey(w, now - i * DAY)))
    const values = await store.mget(keys)
    const sum = (at: number) => values.slice(at * CONFIG_CHECKS_DAYS, (at + 1) * CONFIG_CHECKS_DAYS).reduce((s, v) => s + (v === null ? 0 : Number(v)), 0)
    const [checks, warned, said] = [sum(0), sum(1), sum(2)]
    return [checks, warned, said].every((v) => Number.isSafeInteger(v) && v >= 0) ? { status: 'read', checks, warned, said, days: CONFIG_CHECKS_DAYS } : { status: 'unread' }
  } catch {
    return { status: 'unread' }
  }
}
