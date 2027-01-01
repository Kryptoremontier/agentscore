/**
 * The gate's whole answer, from one place (Etap 17, run B): the people's decision
 * (lib/gate-any-id.ts), then the labels (lib/gate-labels.ts), then what its registry says
 * (lib/gate-facts.ts). REST, the batch route, MCP `should_i_trust` and the /gate page all call this,
 * so no surface can answer without one of the three.
 */

import { trustGateFor, type GateCaller } from './gate-any-id'
import { withGateFacts, type DenyOn } from './gate-facts'
import { withGateLabels } from './gate-labels'
import { warmFacts } from './registry-facts-read'
import { askedAddress, versionNamedIn } from './tool-command'
import type { GatePolicy } from './trust-gate'

export interface GateAsk extends GateCaller {
  /** The caller's own rule on registry facts; null = none. */
  denyOn?: readonly DenyOn[] | null
}

export async function gateAnswerFor(id: string, policy: GatePolicy, ask: GateAsk = {}) {
  const decided = await trustGateFor(id, policy, { trustedWallets: ask.trustedWallets })
  return withGateFacts(await withGateLabels(decided), ask.denyOn ?? null, {}, versionNamedIn(id))
}

export type FullGateAnswer = Awaited<ReturnType<typeof gateAnswerFor>>

/** At most this many addresses in one batch. */
export const GATE_BATCH_MAX = 20
/** A list of addresses as a caller gives it: strings, 1 to GATE_BATCH_MAX, each at most 500 characters. */
export function parseGateAddresses(raw: unknown): { ok: true; addresses: string[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: `addresses must be a list of 1 to ${GATE_BATCH_MAX} addresses.` }
  if (raw.length > GATE_BATCH_MAX) return { ok: false, error: `addresses takes at most ${GATE_BATCH_MAX} addresses (${raw.length} given).` }
  const addresses = raw.map((a) => (typeof a === 'string' ? a.trim() : ''))
  if (addresses.some((a) => a === '' || a.length > 500)) return { ok: false, error: 'Every entry of addresses must be an address: a string of 1 to 500 characters.' }
  return { ok: true, addresses }
}

/** How many of a batch are read at once: the indexer is asked about each. */
const BATCH_AT_ONCE = 4

/** The same answer per address, in the order asked. One failed answer never fails the others: the gate itself never throws. */
export async function gateAnswersFor(ids: readonly string[], policy: GatePolicy, ask: GateAsk = {}): Promise<Array<{ address: string; answer: FullGateAnswer }>> {
  // The registries first, together: one request to OSV for the whole list.
  await warmFacts(ids.map(askedAddress)).catch(() => {})
  const out: Array<{ address: string; answer: FullGateAnswer }> = new Array(ids.length)
  let next = 0
  const worker = async () => {
    for (;;) {
      const i = next++
      if (i >= ids.length) return
      out[i] = { address: ids[i], answer: await gateAnswerFor(ids[i], policy, ask) }
    }
  }
  await Promise.all(Array.from({ length: Math.min(BATCH_AT_ONCE, ids.length) }, worker))
  return out
}
