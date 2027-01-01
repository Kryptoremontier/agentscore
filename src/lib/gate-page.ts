/**
 * Etap 13, run B — the /gate page's own plumbing, shared by the server page, the browser's poll
 * and the link preview: which query parameters are the policy, the addresses built from them, and
 * what one read of the gate came to.
 *
 * The page shows what an agent hears. It asks the same endpoint an agent asks
 * (`GET /api/v1/gate`), through the same cache, and decides nothing itself.
 *
 * One rule above the others: a read that failed is `failed`, with the error. It is never the
 * answer from before, and never an `allow`.
 */

import type { GateAnswer, GatePolicy, GatePolicyInput } from './trust-gate'

/** The policy's query parameters: exactly the ones the REST gate reads (lib/gate-route.ts). */
export const GATE_POLICY_PARAMS = ['minTier', 'minPeople', 'area', 'minPeopleITrust', 'trustedWallets', 'minAgeDays', 'maxPeopleAgainst', 'denyOn', 'policy'] as const

/** Seconds between two reads on the page. The endpoint's own cache is 15 s: a read costs the indexer nothing most of the time. */
export const GATE_PAGE_POLL_SECONDS = 12
/** A read with no answer within this long is a failed read. */
export const GATE_PAGE_FETCH_TIMEOUT_MS = 10_000
/** The longest `q` the endpoint takes. */
export const GATE_Q_MAX = 2048

export type PageSearchParams = Record<string, string | string[] | undefined>

const all = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v])

/** What the page was asked: the thing, and the policy parameters as they were given (order kept, nothing else). */
export function gatePageQuery(sp: PageSearchParams): { q: string; policyQuery: string; input: GatePolicyInput & { denyOn: string[] | null } } {
  const q = (all(sp.q)[0] ?? '').trim()
  const policy = new URLSearchParams()
  for (const name of GATE_POLICY_PARAMS) for (const value of all(sp[name])) if (value !== '') policy.append(name, value)
  const one = (name: (typeof GATE_POLICY_PARAMS)[number]) => policy.get(name)
  return {
    q,
    policyQuery: policy.toString(),
    input: {
      minTier: one('minTier'), minPeople: one('minPeople'), area: one('area'), minPeopleITrust: one('minPeopleITrust'),
      trustedWallets: policy.getAll('trustedWallets'), minAgeDays: one('minAgeDays'), maxPeopleAgainst: one('maxPeopleAgainst'), policy: one('policy'),
      // Etap 17: the caller's own rule on what its registry says (lib/gate-facts.ts parses it).
      denyOn: policy.has('denyOn') ? policy.getAll('denyOn') : null,
    },
  }
}

/** A policy written in code, as the address of the page (and the endpoint) carries it. */
export function gatePolicyQuery(policy: GatePolicy): string {
  const given = policy as Partial<Record<(typeof GATE_POLICY_PARAMS)[number], string | number>>
  const query = new URLSearchParams()
  for (const name of GATE_POLICY_PARAMS) if (given[name] !== undefined) query.append(name, String(given[name]))
  return query.toString()
}

/** Which of the two policies (lib/gate-docs.ts GATE_POLICIES) a page's own query is: registry facts, or people. */
export const policySide = (policyQuery: string): 'people' | 'warnings' => (new URLSearchParams(policyQuery).get('policy') === 'warnings' ? 'warnings' : 'people')
/** The other one, shown beside it: registry facts next to any policy on people, and the default on people next to registry facts. */
export const otherPolicyQuery = (policyQuery: string): string => (policySide(policyQuery) === 'warnings' ? '' : 'policy=warnings')

/** An address stays readable in a link: its slashes are kept. */
const qParam = (q: string) => encodeURIComponent(q).replace(/%2F/gi, '/')
const withPolicy = (path: string, q: string, policyQuery: string) => `${path}?q=${qParam(q)}${policyQuery ? `&${policyQuery}` : ''}`

/** The endpoint the page reads — the one an agent asks. */
export const gateApiPath = (q: string, policyQuery = '') => withPolicy('/api/v1/gate', q, policyQuery)
/** The page itself: the address a person shares. */
export const gatePagePath = (q: string, policyQuery = '') => withPolicy('/gate', q, policyQuery)
/** The link preview of that page. */
export const gateImagePath = (q: string, policyQuery = '') => withPolicy('/gate/og', q, policyQuery)

/** One read of the gate, as the page holds it. */
export type GateView =
  | { status: 'answer'; answer: GateAnswer }
  /** The read failed: no answer. `at` is when it was tried (ISO 8601). */
  | { status: 'failed'; error: string; at: string }

/** What an HTTP answer of the endpoint came to. Anything that is not a whole answer is a failed read. */
export function gateViewOf(httpStatus: number, body: unknown, now: number = Date.now()): GateView {
  const b = body as { success?: unknown; data?: Partial<GateAnswer> | null; error?: unknown } | null
  const data = b?.data
  if (httpStatus === 200 && b?.success === true && data && (data.decision === 'allow' || data.decision === 'deny' || data.decision === 'unknown')
    && typeof data.reason === 'string' && Array.isArray(data.people) && data.policy && data.meta) {
    return { status: 'answer', answer: data as GateAnswer }
  }
  const error = typeof b?.error === 'string' && b.error ? b.error : `the gate answered HTTP ${httpStatus}`
  return { status: 'failed', error, at: new Date(now).toISOString() }
}

/** A read that threw (no network, no answer in time). */
export function gateViewOfError(err: unknown, now: number = Date.now()): GateView {
  const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
  const error = timedOut ? `no answer within ${GATE_PAGE_FETCH_TIMEOUT_MS / 1000} s` : err instanceof Error && err.message ? err.message : 'the request failed'
  return { status: 'failed', error, at: new Date(now).toISOString() }
}

/** The decision the page prints: a failed read is UNKNOWN, whatever was on the page before. */
export const gateViewDecision = (view: GateView): GateAnswer['decision'] => (view.status === 'answer' ? view.answer.decision : 'unknown')
