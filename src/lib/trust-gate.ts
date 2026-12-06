/**
 * The trust gate (Etap 7): one yes/no for an agent that is about to pay or delegate to another
 * agent — who vouches, for what, and how old the data is. REST `GET /api/v1/agents/:id/gate`
 * and MCP `should_i_trust` both answer through `decideTrustGate` (any id: lib/gate-any-id.ts).
 *
 * Pure, and no new scoring: the inputs are the agent's attestations as the attestation reader
 * returns them, and the only derivations are the existing ones — the distinct people who count
 * (`countedAttesters(summarizeAttesters(…))`: live on any curve and past the dust floor; a 0-share
 * wallet never counts) and the agent tier (`calculateAgentTier`, thesis §6). The gate reads no
 * share price and no position value. The data's age is passed through as read.
 *
 * - **Fail closed.** A lookup or attestation read that failed → `unknown`, never `allow`
 *   (thesis §6, REPO_MAP §7 rule 5). `unknown` means "do not pay".
 * - **The policy is the caller's.** AgentScore never decides "trusted enough" on its own; the
 *   default is the thesis ladder's `{ minTier: 'trusted' }`. The tier rule itself is unchanged.
 * - **Nothing is for sale.** Only the policy and the agent's on-chain attestations shape a
 *   decision — no other parameter, header or payment is an input here.
 */

import { CANONICAL_DOMAINS_REGISTRY } from './canonical-domains'
import { summarizeAttesters, countedAttesters } from './agent-profile'
import { calculateAgentTier, AGENT_TIER_LADDER, type AgentTier } from './agent-tier'
import { COUNTS_AFTER_DAYS } from './trust-age'
import type { AttestedEntry } from './attestation-reader'

export type GatePolicy =
  | { minTier: 'trusted' | 'verified' }
  | { minPeople: number; area?: string } // area = canonical domain bucket name

export interface GateDecision {
  decision: 'allow' | 'deny' | 'unknown'
  /** Plain English, one sentence. */
  reason: string
  tier: AgentTier | null
  /** Distinct people who count (in `area` when the policy names one). */
  peopleVouching: number | null
  /**
   * People who trust it (in `area` when the policy names one) and do not count yet: a person
   * counts once they have trusted it for 7 days (Etap 10a). Additive; never part of the decision.
   */
  peoplePending: number | null
  areas: { area: string; people: number; tTrust: string }[] | null
  policy: GatePolicy
  meta: { dataAgeSeconds: number; dataReadAt: string }
}

/** One agent an ambiguous id fits (Etap 9). `peopleVouching: null` = that read failed. */
export interface GateCandidate {
  id: string
  name: string
  origin: 'agentscore' | 'erc8004'
  peopleVouching: number | null
}

/**
 * The gate's answer for any id (Etap 9, lib/gate-any-id.ts) — the decision plus two additive
 * fields: `agentId`, the Intuition term id the answer is about (null when the id named no single
 * agent, or the lookup failed), and `candidates`, only when the id fits more than one agent.
 */
export type GateAnswer = GateDecision & { agentId: string | null; candidates?: GateCandidate[] }

/** What the readers found for the id. `attested: null` = the attestation read failed. */
export type GateSubject =
  | { status: 'found'; attested: readonly AttestedEntry[] | null }
  | { status: 'not-found' }
  /** The lookup itself failed — the readers couldn't say whether the agent exists. */
  | { status: 'unread' }

/**
 * Who counts (Etap 10a), in the machine surfaces' own words — /docs, llms.txt; SKILL.md carries the
 * same sentence. The dust floor is lib/agent-tier.ts DUST_FLOOR_DEPOSIT_WEI; the days are lib/trust-age.ts.
 */
export const WHO_COUNTS_MAPPING =
  `A person counts for a trust context once they have put at least 0.01 tTRUST behind it and have trusted it for ${COUNTS_AFTER_DAYS} days. ` +
  'Until then they are listed, reported as pending (`peoplePending` on the gate, `tier.attestersPending` on the trust breakdown), and change neither the tier nor a decision.'

/** The thesis ladder (§6): Trusted or above. */
export const DEFAULT_GATE_POLICY: GatePolicy = { minTier: 'trusted' }

/** The area names a policy may use — the canonical domain buckets, exactly as labelled on-chain. */
export const GATE_AREAS: readonly string[] = CANONICAL_DOMAINS_REGISTRY.map((d) => d.label)

export const GATE_NOT_FOUND = 'Not found in AgentScore or the ERC-8004 registry'
export const GATE_LOOKUP_UNREAD =
  'Couldn’t read this agent from the Intuition network right now, so this is not a yes — do not pay or delegate; try again shortly.'
export const GATE_VOUCHES_UNREAD =
  'Couldn’t read who trusts this agent right now, so this is not a yes — do not pay or delegate; try again shortly.'

/** The id fits more than one agent: never a guess between them — `unknown`, naming the candidates. */
export function gateAmbiguousReason(raw: string, candidates: readonly GateCandidate[], more: number): string {
  const short = (id: string) => `${id.slice(0, 8)}…${id.slice(-4)}`
  const asked = raw.length > 80 ? `${raw.slice(0, 80)}…` : raw
  const names = candidates.map((c) => `${c.name} (${short(c.id)})`).join(', ')
  return `More than one agent fits ${JSON.stringify(asked)}: ${names}${more > 0 ? `, and ${more} more` : ''}. ` +
    'This is not a yes — do not pay or delegate; ask again with one agent’s Intuition term id (see candidates).'
}

const TIER_RANK: Record<AgentTier, number> = { unverified: 0, trusted: 1, verified: 2 }

// ─── Policy input ─────────────────────────────────────────────────────────────

export type PolicyParse = { ok: true; policy: GatePolicy } | { ok: false; error: string }

const present = (v: unknown) => v !== undefined && v !== null && v !== ''

/**
 * The caller's policy from REST query values (strings) or MCP arguments (typed). Only `minTier`,
 * `minPeople` and `area` are read. Anything that doesn't say one policy plainly is refused
 * (400 / MCP error) — never guessed, never a silent `deny`. Neither given → the default.
 */
export function parseGatePolicy(input: { minTier?: unknown; minPeople?: unknown; area?: unknown }): PolicyParse {
  const { minTier, minPeople, area } = input
  if (present(minTier) && present(minPeople)) {
    return { ok: false, error: 'Give either minTier or minPeople, not both.' }
  }
  if (present(area) && !present(minPeople)) {
    return { ok: false, error: 'area goes with minPeople (e.g. minPeople=1&area=Crypto / Onchain).' }
  }
  if (present(minTier)) {
    if (minTier !== 'trusted' && minTier !== 'verified') {
      return { ok: false, error: 'minTier must be "trusted" or "verified".' }
    }
    return { ok: true, policy: { minTier } }
  }
  if (present(minPeople)) {
    const n = typeof minPeople === 'number' ? minPeople
      : typeof minPeople === 'string' && /^\d+$/.test(minPeople.trim()) ? Number(minPeople.trim())
      : NaN
    if (!Number.isSafeInteger(n) || n < 1) {
      return { ok: false, error: 'minPeople must be a whole number, 1 or more.' }
    }
    if (!present(area)) return { ok: true, policy: { minPeople: n } }
    const wanted = typeof area === 'string' ? area.trim().toLowerCase() : null
    const label = wanted === null ? undefined : GATE_AREAS.find((a) => a.toLowerCase() === wanted)
    if (!label) {
      return { ok: false, error: `Unknown area ${JSON.stringify(area)}. Areas: ${GATE_AREAS.join(', ')}.` }
    }
    return { ok: true, policy: { minPeople: n, area: label } }
  }
  return { ok: true, policy: DEFAULT_GATE_POLICY }
}

// ─── The decision ─────────────────────────────────────────────────────────────

/** Exact decimal tTRUST from wei ("0.0099", "1", "0") — a string, so no float rounding. */
export function tTrustString(wei: bigint): string {
  const neg = wei < 0n
  const abs = neg ? -wei : wei
  const whole = abs / 1_000_000_000_000_000_000n
  const frac = (abs % 1_000_000_000_000_000_000n).toString().padStart(18, '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`
}

/** Per area (trust context): the distinct people who count and the tTRUST they put in — areas with nobody who counts are left out. */
function areasOf(attested: readonly AttestedEntry[], now: number): NonNullable<GateDecision['areas']> {
  const byArea = new Map<string, AttestedEntry[]>()
  for (const e of attested) byArea.set(e.domain.label, [...(byArea.get(e.domain.label) ?? []), e])
  return [...byArea.entries()]
    .map(([area, entries]) => {
      const people = countedAttesters(summarizeAttesters(entries, now))
      return { area, people: people.length, wei: people.reduce((s, p) => s + p.countedStake, 0n) }
    })
    .filter((a) => a.people > 0)
    .sort((a, b) => b.people - a.people || (a.wei === b.wei ? a.area.localeCompare(b.area) : a.wei > b.wei ? -1 : 1))
    .map(({ area, people, wei }) => ({ area, people, tTrust: tTrustString(wei) }))
}

/**
 * "1 person trusts this agent for Social" — `midSentence` after a colon ("Unverified: no one
 * trusts …"). Its own words, not the UI copy module: a machine answer never changes because a
 * screen's wording did. Etap 8a: Intuition's words — trust, for a trust context (`area`).
 */
const trustPhrase = (n: number, area?: string, midSentence = false) =>
  `${n === 0 ? (midSentence ? 'no one trusts' : 'No one trusts') : n === 1 ? '1 person trusts' : `${n} people trust`} this agent${area ? ` for ${area}` : ''}`

/**
 * A tier in a reason: the name people read, and the API value where they differ (Etap 8a). The
 * gate's own words, like trustPhrase — not the UI copy module's labels.
 */
const TIER_NAME: Record<AgentTier, string> = { unverified: 'Unverified', trusted: 'Established (`trusted`)', verified: 'Verified' }
const tierName = (tier: AgentTier) => TIER_NAME[tier]

export function decideTrustGate(
  subject: GateSubject,
  policy: GatePolicy,
  meta: GateDecision['meta'],
  now: number = Date.now(),
): GateDecision {
  const base = { tier: null, peopleVouching: null, peoplePending: null, areas: null, policy, meta }
  if (subject.status === 'unread') return { ...base, decision: 'unknown', reason: GATE_LOOKUP_UNREAD }
  if (subject.status === 'not-found') return { ...base, decision: 'deny', reason: GATE_NOT_FOUND }
  if (subject.attested === null) return { ...base, decision: 'unknown', reason: GATE_VOUCHES_UNREAD }

  const attested = subject.attested
  const tier = calculateAgentTier(summarizeAttesters(attested, now)).tier
  const areas = areasOf(attested, now)
  // People here who do not count yet (the 7-day rule): said next to the count, never added to it.
  const pendingIn = (entries: readonly AttestedEntry[]) =>
    summarizeAttesters(entries, now).filter((a) => !(a.countedStake > 0n) && (a.pending?.length ?? 0) > 0).length
  const pendingNote = (n: number) => (n > 0 ? ` ${n === 1 ? '1 more person trusts it and does' : `${n} more people trust it and do`} not count yet: a person counts once they have trusted it for ${COUNTS_AFTER_DAYS} days.` : '')

  if ('minTier' in policy) {
    const people = countedAttesters(summarizeAttesters(attested, now)).length
    const peoplePending = pendingIn(attested)
    const label = tierName(tier)
    const min = tierName(policy.minTier)
    const rung = AGENT_TIER_LADDER[policy.minTier]
    const allow = TIER_RANK[tier] >= TIER_RANK[policy.minTier]
    const reason = allow
      ? `${label}: ${trustPhrase(people, undefined, true)}, which meets your minimum of ${min}.`
      : `${label}: ${trustPhrase(people, undefined, true)}; your minimum is ${min} (at least ${rung.minAttesters} people and ${tTrustString(rung.minAttestedWei)} tTRUST behind their trust).${pendingNote(peoplePending)}`
    return { decision: allow ? 'allow' : 'deny', reason, tier, peopleVouching: people, peoplePending, areas, policy, meta }
  }

  const inArea = policy.area === undefined ? attested : attested.filter((e) => e.domain.label === policy.area)
  const people = countedAttesters(summarizeAttesters(inArea, now)).length
  const peoplePending = pendingIn(inArea)
  const allow = people >= policy.minPeople
  const reason = `${trustPhrase(people, policy.area)}; your policy needs at least ${policy.minPeople}.${allow ? '' : pendingNote(peoplePending)}`
  return { decision: allow ? 'allow' : 'deny', reason, tier, peopleVouching: people, peoplePending, areas, policy, meta }
}
