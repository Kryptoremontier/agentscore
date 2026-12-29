/**
 * Etap 13, run B — the /gate page's first read, on the server: the same function the REST gate
 * and MCP `should_i_trust` answer with (lib/gate-answer.ts gateAnswerFor), under the policy the
 * page's address carries. Our own page is not an outside caller: nothing is counted here.
 *
 * Three outcomes: nothing was asked (no `q`), the policy was refused (as the endpoint refuses it,
 * with its sentence), or one read of the gate — an answer, or a failed read with its error.
 */

import { gateAnswerFor } from './gate-answer'
import { parseDenyOn } from './gate-facts'
import { GATE_Q_MAX, gatePageQuery, type GateView, type PageSearchParams } from './gate-page'
import { runWithReadLedger } from './server-cache'
import { parseGatePolicy, statedPolicy, type StatedGatePolicy } from './trust-gate'

export type GatePageRead =
  | { status: 'empty' }
  /** The policy does not parse (or `q` is too long): the endpoint would answer 400 with this sentence. */
  | { status: 'refused'; q: string; error: string }
  | { status: 'asked'; q: string; policyQuery: string; policy: StatedGatePolicy; view: GateView }

export async function readGateForPage(sp: PageSearchParams, now: () => number = Date.now): Promise<GatePageRead> {
  const { q, policyQuery, input } = gatePageQuery(sp)
  if (!q) return { status: 'empty' }
  if (q.length > GATE_Q_MAX) return { status: 'refused', q: `${q.slice(0, 80)}…`, error: `q is too long (${GATE_Q_MAX} characters at most)` }
  const parsed = parseGatePolicy(input)
  if (!parsed.ok) return { status: 'refused', q, error: parsed.error }
  const deny = parseDenyOn(input.denyOn ?? null)
  if (!deny.ok) return { status: 'refused', q, error: deny.error }
  const policy = { ...statedPolicy(parsed.policy, parsed.trustedWallets), ...(deny.denyOn ? { denyOn: deny.denyOn } : {}) }
  let view: GateView
  try {
    // One read ledger: the answer's `meta` is the age of what this read used.
    const answer = await runWithReadLedger(() => gateAnswerFor(q, parsed.policy, { trustedWallets: parsed.trustedWallets, denyOn: deny.denyOn }))
    view = { status: 'answer', answer }
  } catch (err) {
    view = { status: 'failed', error: err instanceof Error && err.message ? err.message : 'the read failed', at: new Date(now()).toISOString() }
  }
  return { status: 'asked', q, policyQuery, policy, view }
}
