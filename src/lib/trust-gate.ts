/**
 * The trust gate (Etap 7; any address and people in the answer: Etap 13): one answer for an agent
 * that is about to add an MCP server, call a tool, pay or delegate — who trusts it, for what, and
 * how old the data is. REST `GET /api/v1/gate?q=`, `GET /api/v1/agents/:id/gate` and MCP
 * `should_i_trust` all answer through `decideTrustGate` (the lookup: lib/gate-any-id.ts).
 *
 * Pure, and no new scoring: the inputs are the subject's attestations as the attestation reader
 * returns them. The tier is `calculateAgentTier` (thesis §6), unchanged, for agents and items
 * alike. A person is a wallet with live shares, past the dust floor, on any curve. The gate reads
 * no share price and no position value. The data's age is passed through as read.
 *
 * - **Fail closed.** A lookup or attestation read that failed → `unknown`, never `allow`
 *   (thesis §6, REPO_MAP §7 rule 5). `unknown` means "do not proceed on this answer".
 * - **The policy is the caller's.** AgentScore never decides "trusted enough" on its own; the
 *   default is the thesis ladder's `{ minTier: 'trusted' }`. A caller may count only the people it
 *   trusts (`trustedWallets` + `minPeopleITrust`) and choose how old a position must be
 *   (`minAgeDays`, with the people policies; the tier always uses its own 7 days).
 * - **Nothing is for sale.** Only the policy and the on-chain attestations shape a decision — no
 *   other parameter, header or payment is an input here.
 * - **`signal` is not the decision.** It says what people have said: `trusted`, `none` (nobody has
 *   said anything: not a warning), `unknown` (unread), and since Etap 11 `pending` (people are
 *   there and none of them counts yet), `mixed` (people on both sides, not Disputed), `against`
 *   (only people against it, not Disputed) and `disputed` (the tier rule says so).
 * - **Both sides (Etap 11).** A statement has people who trust it and people against it; the gate
 *   reads both by the same rule (past the dust floor, on any curve, the same days). A caller may
 *   refuse on the other side with `maxPeopleAgainst`; a `minTier` policy refuses a Disputed item
 *   because a Disputed item is never Established or Verified. A people policy without
 *   `maxPeopleAgainst` refuses a Disputed item too (Etap 12); with it, the caller's limit decides.
 */

import { CANONICAL_DOMAINS_REGISTRY } from './canonical-domains'
import { summarizeAttesters, summarizeAgainst, countedAttesters, agentTierOf } from './agent-profile'
import { AGENT_TIER_LADDER, isPastDustFloor, type AgentTier } from './agent-tier'
import { COUNTS_AFTER_DAYS } from './trust-age'
import { isLivePosition } from './live-position'
import { contextByName, contextSlug } from './trust-contexts'
import { SITE_URL } from './site'
import type { ArpUsage } from './arp-usage'
import type { AttestedEntry } from './attestation-reader'

/**
 * A policy as a caller gives it. `minAgeDays` (people policies only): how many full days a person
 * must have trusted it to be counted; left out = 7, the tier's own rule.
 * `maxPeopleAgainst` (Etap 11, people policies only): the most people against it (who count, in
 * `area` when one is named) the caller accepts. Left out, people against are not limited by number, but a
 * Disputed item is denied (plan §9, Etap 11, point 7); given, it is exactly the caller's limit, Disputed or not.
 * `minTier` needs none: a Disputed item is never Established or Verified, so the tier rule already refuses it.
 */
export type GatePolicy =
  | { minTier: 'trusted' | 'verified' }
  | { minPeople: number; area?: string; minAgeDays?: number; maxPeopleAgainst?: number } // area = a trust context's shown name (GATE_AREAS)
  | { minPeopleITrust: number; area?: string; minAgeDays?: number; maxPeopleAgainst?: number } // counted among the caller's `trustedWallets`
  | WarningsPolicy

/**
 * Etap 19 A: the named policy `policy=warnings`. It asks for no people: registry facts decide
 * (added to the answer after this decision), and only a Disputed item, or more people against it than `maxPeopleAgainst`, is
 * denied because of people. This file never reads a registry, so its own answer under this policy is
 * `unknown` until the facts are beside it: an answer that skipped them can never be an `allow`.
 */
export interface WarningsPolicy { policy: 'warnings'; maxPeopleAgainst?: number }
export const isWarningsPolicy = (p: object | null | undefined): p is WarningsPolicy => !!p && 'policy' in p && p.policy === 'warnings'

/** The policy as the answer states it: with the age rule it applied, and how many wallets the caller named. */
export type StatedGatePolicy = GatePolicy & { minAgeDays: number; trustedWallets?: number }

/**
 * What people have said, in one word. Not the decision.
 *  - `trusted`: somebody who trusts it counts, and nobody is against it.
 *  - `none`: nobody has said anything. Not a warning.
 *  - `unknown`: it could not be read.
 *  - `pending` (Etap 11): people are there, on either side, and none of them counts yet under the
 *    age rule this answer applied. Before Etap 11 this case read `trusted`.
 *  - `mixed` (Etap 11): people on both sides, and it is not Disputed.
 *  - `against` (Etap 11): only people against it, and it is not Disputed (one person, or too little behind them).
 *  - `disputed` (Etap 11): the tier rule says Disputed (`disputed: true`).
 */
export type GateSignal = 'trusted' | 'none' | 'unknown' | 'pending' | 'mixed' | 'against' | 'disputed'
export const GATE_SIGNALS: readonly GateSignal[] = ['trusted', 'none', 'unknown', 'pending', 'mixed', 'against', 'disputed']
/** Nothing is reserved any more: `disputed` and `mixed` are returned since Etap 11. Kept (empty) for callers that read it. */
export const GATE_SIGNALS_RESERVED: readonly string[] = []

/** One person behind the answer, for one trust context. */
export interface GatePerson {
  /** Their ENS name when the indexer has one, else null (show the wallet). */
  name: string | null
  wallet: string
  /** `trust`: "it worked for me". `against` (Etap 11): "it didn't work for me". */
  side: 'trust' | 'against'
  /**
   * The trust context (an `area`) by its name, the atom's label on chain (since Etap 14l for every context).
   */
  context: string
  /** Since when, ISO 8601: the start of their current unbroken position. null = could not be established. */
  since: string | null
  /** Do they count, on their side, under the age rule this answer applied (`policy.minAgeDays`)? */
  counts: boolean
  /** When they start to count, ISO 8601; null when they already count or `since` is unknown. */
  countsFrom: string | null
}

/** What the answer is about. */
export interface GateAbout {
  kind: 'agent' | 'item'
  name: string
  /** An item's address (`github.com/owner/repo`); null for an agent. */
  address: string | null
  /** false = an item nobody has said anything about: its atom does not exist yet. */
  atom: boolean
}

export interface GateDecision {
  decision: 'allow' | 'deny' | 'unknown'
  /** Plain English: the decision under the caller's policy, and the age rule applied. */
  reason: string
  tier: AgentTier | null
  /** Distinct people who count (in `area` when the policy names one). */
  peopleVouching: number | null
  /**
   * People who trust it (in `area` when the policy names one) and do not count yet under the age
   * rule applied. Additive; never part of the decision.
   */
  peoplePending: number | null
  areas: { area: string; people: number; tTrust: string }[] | null
  policy: StatedGatePolicy
  meta: { dataAgeSeconds: number; dataReadAt: string }
  // ── Etap 13 (additions) ──
  /** One plain sentence about what people have said — not the decision. */
  summary: string
  signal: GateSignal
  /** Up to GATE_PEOPLE_MAX people (in `area` when the policy names one): those who count first, then the earliest. */
  people: GatePerson[]
  /** How many more there are than `people` lists. */
  peopleMore: number
  /** Where a human can say it under their own name after using it. null = there is nothing to say it about. */
  sayUrl: string | null
  /**
   * Only when the caller named `trustedWallets`: which of them have spoken. `count` = those who
   * trust it and count; `against` (Etap 11) = those who are against it and count. `people` lists
   * both, each with its `side`.
   */
  peopleYouTrust: { count: number; people: GatePerson[]; against: number } | null
  /** What the answer is about; null when the id named nothing, or the lookup failed. */
  subject: GateAbout | null
  // ── Etap 11 (additions) ──
  /** The tier rule says Disputed (then `tier` is `unverified`). null = not read, or nothing to read. */
  disputed: boolean | null
  /** Distinct people against it who count (in `area` when the policy names one). */
  peopleAgainst: number | null
  /** People against it (in `area` when the policy names one) who do not count yet under the age rule applied. */
  peopleAgainstPending: number | null
  /** Per area (trust context): the distinct people against it who count. `areas` is the people who trust it, unchanged. */
  areasAgainst: { area: string; people: number }[] | null
}

/**
 * One agent an ambiguous id fits (Etap 9), or one address a bare package name can mean (Etap 19 A: then `id` is
 * that address, and `origin` its registry). `id` is what to ask with next. `peopleVouching: null` = that read failed.
 */
export interface GateCandidate {
  id: string
  name: string
  /** `github`: a package one command installs from a repository (Etap 20 A). */
  origin: 'agentscore' | 'erc8004' | 'npm' | 'pypi' | 'github'
  peopleVouching: number | null
}

/**
 * The gate's answer for any id (lib/gate-any-id.ts) — the decision plus `agentId`, the Intuition
 * term id the answer is about (an agent's, or an item's atom; null when the id named no single
 * thing, the item has no atom yet, or the lookup failed), and `candidates`, only when the id fits
 * more than one agent.
 */
/**
 * What the resolver answers (lib/gate-any-id.ts). `usage` (Etap 13) is what agents report through
 * ARP: a machine signal in its own block, added after the decision. It is never read by
 * `decideTrustGate`, so it cannot change the people count, the tier or the decision. null = not
 * read: the read failed, or the answer is about no single thing.
 */
export type GateAnswer = GateDecision & { agentId: string | null; usage: ArpUsage | null; candidates?: GateCandidate[] }

/** What the readers found for the id. `attested: null` = the attestation read failed. */
export type GateSubject =
  | { status: 'found'; attested: readonly AttestedEntry[] | null; /** The agent's name, when the reader has it. */ name?: string }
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

/**
 * Disputed (Etap 11, thesis §6 P3), in the machine surfaces' own words — /docs, llms.txt; SKILL.md
 * carries the same rule. Not a fourth tier value: a field next to the tier.
 */
export const DISPUTED_MAPPING =
  'Disputed (`tier: "unverified"` with `disputed: true` in the API; "Disputed" on screen): at least 2 people against, ' +
  'with at least 0.05 tTRUST behind them, and at least one in three of everyone who spoke. People against count by the same rule as people who trust it ' +
  `(0.01 tTRUST, ${COUNTS_AFTER_DAYS} days). A Disputed item is never Established or Verified. ` +
  'A wallet with positions on both sides of one statement counts on neither. One wallet can never make an item Disputed.'

/** The thesis ladder (§6): Trusted or above. */
export const DEFAULT_GATE_POLICY: GatePolicy = { minTier: 'trusted' }

/**
 * The area names an answer uses: every trust context by its name, the atom's label on chain. The
 * four added in Etap 14e were plain-word atoms until Etap 14l, and a policy may still name them by
 * that word (`area=payment` and `area=Payments / Commerce` are one area), without letter case.
 */
export const GATE_AREAS: readonly string[] = CANONICAL_DOMAINS_REGISTRY.map((d) => d.label)
/** The areas as an error or a document lists them: the name, and the former name a request may still send (Etap 14l). */
export const GATE_AREAS_WORDS: string = CANONICAL_DOMAINS_REGISTRY
  .map((d) => (d.formerNames?.length ? `${d.label} (or ${d.formerNames.join(', ')})` : d.label)).join(', ')

/** One area an answer names, with the atom behind it (Etap 14e). */
export interface GateAreaLabel {
  /** The shown name: what `policy.area`, `areas[].area`, `areasAgainst[].area` and `people[].context` carry. */
  area: string
  /** The atom's own label on Intuition: the same as `area` for every context since Etap 14l. */
  onChainLabel: string
  /** The atom's term id, the same on testnet and mainnet. */
  termId: string
}

/**
 * Etap 14e: every area this answer names (the policy's, `areas`, `areasAgainst`, the people's
 * contexts), each with its on-chain label and atom id, in the registry's order. Read from the
 * answer, after the decision: it changes no count and no decision. An answer that names no area: [].
 */
export function gateAreaLabels(d: {
  policy?: object | null
  areas?: readonly { area: string }[] | null
  areasAgainst?: readonly { area: string }[] | null
  people?: readonly { context: string }[] | null
  peopleYouTrust?: { people?: readonly { context: string }[] | null } | null
}): GateAreaLabel[] {
  const named = new Set<string>()
  const area = d.policy && 'area' in d.policy ? d.policy.area : null
  if (typeof area === 'string' && area) named.add(area)
  for (const a of d.areas ?? []) named.add(a.area)
  for (const a of d.areasAgainst ?? []) named.add(a.area)
  for (const p of d.people ?? []) named.add(p.context)
  for (const p of d.peopleYouTrust?.people ?? []) named.add(p.context)
  return CANONICAL_DOMAINS_REGISTRY.filter((c) => named.has(c.label)).map((c) => ({ area: c.label, onChainLabel: c.onChainLabel, termId: c.termId }))
}

/** The most wallets a caller may name as its circle. */
export const GATE_TRUSTED_WALLETS_MAX = 200
/** The largest `maxPeopleAgainst` a caller may give (anything larger is no limit: leave it out). */
export const GATE_MAX_PEOPLE_AGAINST_MAX = 1_000_000
/** The longest age a caller may ask for (ten years: anything longer is a typo). */
export const GATE_MIN_AGE_DAYS_MAX = 3650
/** How many people an answer lists. */
export const GATE_PEOPLE_MAX = 10

export const GATE_NOT_FOUND = 'Not found in AgentScore or the ERC-8004 registry'
/** An item nobody has said anything about, atom or not. Not a yes and not a warning. */
export const GATE_NOBODY = 'Nobody has said anything about this yet.'
export const GATE_LOOKUP_UNREAD =
  'Couldn’t read this agent from the Intuition network right now, so this is not a yes — do not pay or delegate; try again shortly.'
export const GATE_VOUCHES_UNREAD =
  'Couldn’t read who trusts this agent right now, so this is not a yes — do not pay or delegate; try again shortly.'
/** `policy=warnings` before the registry's facts are beside the decision (the step after this one). */
export const GATE_FACTS_NOT_READ =
  'Your policy (policy=warnings) is decided on what its registry says, and that was not read, so this is not a yes: do not proceed on this answer; try again shortly.'
const SUMMARY_UNREAD = 'Couldn’t read what people have said about this right now. This is not a yes and not a no.'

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

export type PolicyParse =
  /** `trustedWallets`: the caller's circle, lowercased and de-duplicated; null = none named. */
  | { ok: true; policy: GatePolicy; trustedWallets: string[] | null }
  | { ok: false; error: string }

export interface GatePolicyInput {
  minTier?: unknown
  minPeople?: unknown
  area?: unknown
  minPeopleITrust?: unknown
  /** A list, or one string with commas or spaces between addresses (the REST query). */
  trustedWallets?: unknown
  minAgeDays?: unknown
  /** Etap 11: the most people against it the caller accepts (people policies, and `policy=warnings`). */
  maxPeopleAgainst?: unknown
  /** Etap 19 A: a policy by its name. One exists: `warnings`. */
  policy?: unknown
}

const present = (v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)

/** A whole number from a number or a digits-only string; NaN for anything else. */
const wholeNumber = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN

const WALLET = /^0x[0-9a-fA-F]{40}$/

/** The caller's circle: every entry a wallet address, at most GATE_TRUSTED_WALLETS_MAX, compared without letter case. */
function parseTrustedWallets(input: unknown): { ok: true; wallets: string[] } | { ok: false; error: string } {
  const parts: unknown[] = Array.isArray(input) ? input.flatMap((v) => (typeof v === 'string' ? v.split(/[\s,]+/) : [v]))
    : typeof input === 'string' ? input.split(/[\s,]+/) : [input]
  const given = parts.filter((p) => p !== '')
  const out = new Set<string>()
  for (const p of given) {
    if (typeof p !== 'string' || !WALLET.test(p)) {
      const shown = typeof p === 'string' ? (p.length > 60 ? `${p.slice(0, 60)}…` : p) : String(p)
      return { ok: false, error: `trustedWallets: ${JSON.stringify(shown)} is not a wallet address (0x and 40 hex characters).` }
    }
    out.add(p.toLowerCase())
  }
  if (out.size === 0) return { ok: false, error: 'trustedWallets is empty: name at least one wallet address.' }
  if (out.size > GATE_TRUSTED_WALLETS_MAX) {
    return { ok: false, error: `trustedWallets takes at most ${GATE_TRUSTED_WALLETS_MAX} wallet addresses (${out.size} given).` }
  }
  return { ok: true, wallets: [...out] }
}

/**
 * The caller's policy from REST query values (strings) or MCP arguments (typed). Only `minTier`,
 * `minPeople`, `minPeopleITrust`, `area`, `minAgeDays`, `maxPeopleAgainst` and `trustedWallets` are read. Anything
 * that doesn't say one policy plainly is refused (400 / MCP error) — never guessed, never a silent
 * `deny`. No policy given → the default. `trustedWallets` may go with any policy: the answer then
 * says which of them trust it (`peopleYouTrust`); only `minPeopleITrust` decides on them.
 */
export function parseGatePolicy(input: GatePolicyInput): PolicyParse {
  const { minTier, minPeople, area, minPeopleITrust, trustedWallets, minAgeDays, maxPeopleAgainst, policy } = input
  const kinds = [present(minTier), present(minPeople), present(minPeopleITrust)].filter(Boolean).length
  if (kinds > 1) {
    // The wording before Etap 13, for the two policies that existed then.
    if (present(minTier) && present(minPeople) && !present(minPeopleITrust)) return { ok: false, error: 'Give either minTier or minPeople, not both.' }
    return { ok: false, error: 'Give one of minTier, minPeople or minPeopleITrust, not several.' }
  }
  const byName = present(policy)
  if (byName && policy !== 'warnings') {
    return { ok: false, error: 'policy must be "warnings". Leave it out for a policy on people (minTier, minPeople or minPeopleITrust; the default is minTier "trusted").' }
  }
  if (byName && kinds > 0) return { ok: false, error: 'policy=warnings asks for no people: give it without minTier, minPeople and minPeopleITrust.' }
  const peoplePolicy = present(minPeople) || present(minPeopleITrust)
  if (present(area) && !peoplePolicy) {
    return { ok: false, error: 'area goes with minPeople (e.g. minPeople=1&area=Crypto / Onchain).' }
  }
  if (present(minAgeDays) && !peoplePolicy) {
    return { ok: false, error: `minAgeDays goes with minPeople or minPeopleITrust. minTier always uses the tier’s own ${COUNTS_AFTER_DAYS}-day rule.` }
  }
  if (present(maxPeopleAgainst) && !peoplePolicy && !byName) {
    return { ok: false, error: 'maxPeopleAgainst goes with minPeople or minPeopleITrust. minTier needs none: a Disputed item is never Established or Verified.' }
  }
  if (present(minPeopleITrust) && !present(trustedWallets)) {
    return { ok: false, error: 'minPeopleITrust needs trustedWallets: the wallet addresses of the people you trust.' }
  }

  let circle: string[] | null = null
  if (present(trustedWallets)) {
    const wallets = parseTrustedWallets(trustedWallets)
    if (!wallets.ok) return wallets
    circle = wallets.wallets
  }

  if (present(minTier)) {
    if (minTier !== 'trusted' && minTier !== 'verified') {
      return { ok: false, error: 'minTier must be "trusted" or "verified".' }
    }
    return { ok: true, policy: { minTier }, trustedWallets: circle }
  }
  let against: number | undefined
  if (present(maxPeopleAgainst)) {
    against = wholeNumber(maxPeopleAgainst)
    if (!Number.isSafeInteger(against) || against < 0 || against > GATE_MAX_PEOPLE_AGAINST_MAX) {
      return { ok: false, error: 'maxPeopleAgainst must be a whole number, 0 or more (leave it out for no limit).' }
    }
  }
  if (byName) return { ok: true, policy: { policy: 'warnings', ...(against === undefined ? {} : { maxPeopleAgainst: against }) }, trustedWallets: circle }
  if (!peoplePolicy) return { ok: true, policy: DEFAULT_GATE_POLICY, trustedWallets: circle }

  const which = present(minPeople) ? 'minPeople' : 'minPeopleITrust'
  const n = wholeNumber(present(minPeople) ? minPeople : minPeopleITrust)
  if (!Number.isSafeInteger(n) || n < 1) {
    return { ok: false, error: `${which} must be a whole number, 1 or more.` }
  }
  let label: string | undefined
  if (present(area)) {
    // The name or a former name (Etap 14l), without letter case; the answer states the name.
    label = typeof area === 'string' ? contextByName(area)?.label : undefined
    if (!label) {
      return { ok: false, error: `Unknown area ${JSON.stringify(area)}. Areas: ${GATE_AREAS_WORDS}.` }
    }
  }
  let age: number | undefined
  if (present(minAgeDays)) {
    age = wholeNumber(minAgeDays)
    if (!Number.isSafeInteger(age) || age < 0 || age > GATE_MIN_AGE_DAYS_MAX) {
      return { ok: false, error: `minAgeDays must be a whole number from 0 to ${GATE_MIN_AGE_DAYS_MAX} (default ${COUNTS_AFTER_DAYS}).` }
    }
  }
  const rest = { ...(label ? { area: label } : {}), ...(age === undefined ? {} : { minAgeDays: age }), ...(against === undefined ? {} : { maxPeopleAgainst: against }) }
  return {
    ok: true,
    policy: which === 'minPeople' ? { minPeople: n, ...rest } : { minPeopleITrust: n, ...rest },
    trustedWallets: circle,
  }
}

/** The age rule a policy applies: the caller's `minAgeDays` with a people policy, else the tier's own days. */
export function gateAgeDays(policy: GatePolicy): number {
  return 'minAgeDays' in policy ? policy.minAgeDays ?? COUNTS_AFTER_DAYS : COUNTS_AFTER_DAYS
}

/** The policy as an answer states it. */
export function statedPolicy(policy: GatePolicy, trustedWallets: readonly string[] | null = null): StatedGatePolicy {
  return { ...policy, minAgeDays: gateAgeDays(policy), ...(trustedWallets ? { trustedWallets: trustedWallets.length } : {}) }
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
 * Etap 11 — the other side per area: the distinct people against it who count. Its own list, so
 * `areas` is exactly what it was. People only: no amount. Areas with nobody against who counts are left out.
 */
function areasAgainstOf(attested: readonly AttestedEntry[], now: number): NonNullable<GateDecision['areasAgainst']> {
  const byArea = new Map<string, AttestedEntry[]>()
  for (const e of attested) byArea.set(e.domain.label, [...(byArea.get(e.domain.label) ?? []), e])
  return [...byArea.entries()]
    .map(([area, entries]) => ({ area, people: countedAttesters(summarizeAgainst(entries, now)).length }))
    .filter((a) => a.people > 0)
    .sort((a, b) => b.people - a.people || a.area.localeCompare(b.area))
}

const DAY_MS = 24 * 60 * 60 * 1000

/** One live position past the dust floor: a person, on one side, for one trust context. Dust never counts and is not listed. */
interface Row { wallet: string; area: string; since: number | null; side: 'trust' | 'against' }

/**
 * The rows of one side. A wallet on both sides of a statement is on neither list (the reader's
 * `bothSides`), so it is in no row here: one wallet, one side.
 */
function rowsOf(attested: readonly AttestedEntry[], side: 'trust' | 'against' = 'trust'): Row[] {
  const rows: Row[] = []
  for (const e of attested) {
    for (const s of (side === 'trust' ? e.attesterStakes : e.againstStakes) ?? []) {
      if (!s?.wallet || !isLivePosition({ shares: s.shares }) || !isPastDustFloor(s.putInWei)) continue
      rows.push({ wallet: s.wallet, area: e.domain.label, since: typeof s.since === 'number' && Number.isFinite(s.since) ? s.since : null, side })
    }
  }
  return rows
}

/**
 * Does the row count at `now` under an age of `days`? With 0 days everyone listed counts, from
 * their first minute. Otherwise a start that could not be read never counts (fail closed), exactly
 * as lib/trust-age.ts `countsAt` — which is this function at 7 days.
 */
const rowCounts = (r: Row, days: number, now: number) => days === 0 || (r.since !== null && r.since + days * DAY_MS <= now)

const distinct = (rows: readonly Row[]) => new Set(rows.map((r) => r.wallet.toLowerCase()))

/** Who counts and who waits among `rows` (distinct wallets): a wallet counts if any of its rows does. */
function tally(rows: readonly Row[], days: number, now: number): { counted: Set<string>; pending: Set<string> } {
  const counted = distinct(rows.filter((r) => rowCounts(r, days, now)))
  const pending = new Set([...distinct(rows)].filter((w) => !counted.has(w)))
  return { counted, pending }
}

const iso = (ms: number) => new Date(ms).toISOString()
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Dec 14" (UTC) — a date a person reads; the exact time is in `people[].countsFrom`. */
const dayOf = (ms: number) => { const d = new Date(ms); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` }

function personOf(r: Row, days: number, now: number, names: Readonly<Record<string, string | null>>): GatePerson {
  const counts = rowCounts(r, days, now)
  return {
    name: names[r.wallet.toLowerCase()] ?? null,
    wallet: r.wallet,
    side: r.side,
    context: r.area,
    since: r.since === null ? null : iso(r.since),
    counts,
    countsFrom: counts || r.since === null ? null : iso(r.since + days * DAY_MS),
  }
}

/** Those who count first, then the earliest; a start that could not be read goes last. */
function listed(rows: readonly Row[], days: number, now: number): Row[] {
  const rank = (r: Row) => (rowCounts(r, days, now) ? 0 : 1)
  return [...rows].sort((a, b) =>
    rank(a) - rank(b) || (a.since ?? Infinity) - (b.since ?? Infinity) || a.wallet.toLowerCase().localeCompare(b.wallet.toLowerCase()) || a.area.localeCompare(b.area) || a.side.localeCompare(b.side))
}

/**
 * The rows an answer lists, at most `max`: the order of `listed` over both sides, with room kept
 * for each side that has people (up to half the list), so the people against are never cut off by
 * the people for, or the other way round.
 */
function listedBothSides(trust: readonly Row[], against: readonly Row[], days: number, now: number, max: number): Row[] {
  const t = listed(trust, days, now)
  const a = listed(against, days, now)
  const keepA = Math.min(a.length, Math.max(max - t.length, Math.floor(max / 2)))
  const keepT = Math.min(t.length, max - keepA)
  return listed([...t.slice(0, keepT), ...a.slice(0, keepA)], days, now)
}

const peopleTrust = (n: number) => (n === 1 ? '1 person trusts' : `${n} people trust`)
const peopleAgainstIt = (n: number) => (n === 0 ? 'No one is against it' : n === 1 ? '1 person is against it' : `${n} people are against it`)

/** The rows of both sides. */
interface Sides { trust: Row[]; against: Row[] }

/** When the people who wait start to count: the earliest of them (a start that could not be read has no date). null = no date. */
function firstCountsFrom(rows: readonly Row[], pending: ReadonlySet<string>, days: number): number | null {
  const waiting = rows.filter((r) => pending.has(r.wallet.toLowerCase()) && r.since !== null).map((r) => (r.since as number) + days * DAY_MS)
  return waiting.length > 0 ? Math.min(...waiting) : null
}

/**
 * One plain sentence or two about what people have said — "2 people trust it for AI / Coding;
 * 1 more counts from Dec 14. 1 person is against it." It never states the decision, a tier or an
 * amount. The people against are always in it when there are any.
 */
function summaryOf(all: Sides, scoped: Sides, area: string | undefined, days: number, now: number, circle: { trust: number; against: number } | null): string {
  if (all.trust.length === 0 && all.against.length === 0) return GATE_NOBODY
  const { counted, pending } = tally(scoped.trust, days, now)
  const against = tally(scoped.against, days, now)
  const againstN = against.counted.size + against.pending.size
  const contexts = [...new Set(scoped.trust.map((r) => r.area))]
  const scope = area ? ` for ${area}` : contexts.length === 1 ? ` for ${contexts[0]}` : contexts.length > 1 ? ` for ${contexts.length} trust contexts` : ''
  const notCounted = against.pending.size === 0 ? '' : against.pending.size === againstN ? ` (not counted yet)` : ` (${against.pending.size} not counted yet)`
  const againstNote = againstN === 0 ? '' : ` ${peopleAgainstIt(againstN)}${area ? ` for ${area}` : ''}${notCounted}.`
  const circleNote = circle === null ? ''
    : (circle.trust === 0 && circle.against === 0 ? ' None of the people you trust is among them.' : '')
      + (circle.trust > 0 ? ` ${circle.trust} of the people you trust ${circle.trust === 1 ? 'is' : 'are'} among them.` : '')
      + (circle.against > 0 ? ` ${circle.against} of the people you trust ${circle.against === 1 ? 'says' : 'say'} it didn’t work.` : '')
  if (counted.size === 0 && pending.size === 0) {
    // Somebody is against it here and nobody trusts it here: both facts.
    if (againstN > 0) return `Nobody trusts it${area ? ` for ${area}` : ''}.${againstNote}${circleNote}`
    const others = distinct(all.trust).size
    if (others > 0) return `Nobody trusts it for ${area} yet; ${peopleTrust(others)} it for another trust context.`
    return `Nobody has said anything about it for ${area} yet; ${peopleAgainstIt(distinct(all.against).size)} for another trust context.`
  }
  const first = firstCountsFrom(scoped.trust, pending, days)
  const from = first === null ? '' : ` from ${dayOf(first)}`
  if (counted.size === 0) {
    const n = pending.size
    return `${peopleTrust(n)} it${scope} and ${n === 1 ? 'does' : 'do'} not count yet${from ? `: ${n === 1 ? 'they count' : 'the first counts'}${from}` : ''}.${againstNote}${circleNote}`
  }
  const more = pending.size === 0 ? '' : from
    ? `; ${pending.size} more ${pending.size === 1 ? 'counts' : 'count'}${from}`
    : `; ${pending.size} more ${pending.size === 1 ? 'does' : 'do'} not count yet`
  return `${peopleTrust(counted.size)} it${scope}${more}.${againstNote}${circleNote}`
}

/**
 * Nobody counts and somebody waits (Etap 11 wording): "No one counts yet: 1 person trusts it and
 * counts from Dec 14." Before, this case read "No one trusts it … 1 more person trusts it".
 */
function noOneCountsYet(rows: readonly Row[], pending: ReadonlySet<string>, area: string | undefined, days: number): string {
  const n = pending.size
  const who = `${peopleTrust(n)} it${area ? ` for ${area}` : ''}`
  const first = firstCountsFrom(rows, pending, days)
  if (first === null) return `No one counts yet: ${who}, and when ${n === 1 ? 'they' : 'any of them'} started could not be read.`
  return `No one counts yet: ${who} and ${n === 1 ? 'counts' : 'the first counts'} from ${dayOf(first)}.`
}

/**
 * "1 person trusts this agent for Social" — `midSentence` after a colon ("Unverified: no one
 * trusts …"). Its own words, not the UI copy module: a machine answer never changes because a
 * screen's wording did. Etap 8a: Intuition's words — trust, for a trust context (`area`).
 */
const trustPhrase = (n: number, noun: string, area?: string, midSentence = false) =>
  `${n === 0 ? (midSentence ? 'no one trusts' : 'No one trusts') : n === 1 ? '1 person trusts' : `${n} people trust`} ${noun}${area ? ` for ${area}` : ''}`

/**
 * A tier in a reason: the name people read, and the API value where they differ (Etap 8a). The
 * gate's own words, like trustPhrase — not the UI copy module's labels.
 */
const TIER_NAME: Record<AgentTier, string> = { unverified: 'Unverified', trusted: 'Established (`trusted`)', verified: 'Verified' }
const tierName = (tier: AgentTier) => TIER_NAME[tier]

/** The age rule, as every reason states it. */
const TIER_AGE_RULE = `A person counts toward the tier once they have trusted it for ${COUNTS_AFTER_DAYS} days.`
function peopleAgeRule(days: number, youngerThanTierRule: number): string {
  if (days === 0) {
    const also = youngerThanTierRule > 0
      ? `, including ${youngerThanTierRule} who ${youngerThanTierRule === 1 ? 'has' : 'have'} trusted it for less than ${COUNTS_AFTER_DAYS} days`
      : ''
    return `Everyone counts from their first minute (minAgeDays 0)${also}.`
  }
  return `A person counts once they have trusted it for ${days} ${days === 1 ? 'day' : 'days'}${days === COUNTS_AFTER_DAYS ? '' : ` (minAgeDays ${days})`}.`
}
const notYet = (n: number) => (n > 0 ? ` ${n === 1 ? '1 more person trusts it and does' : `${n} more people trust it and do`} not count yet.` : '')

/** Where a human says it under their own name: the item's or the agent's card, on the policy's trust context when it names one. */
function sayUrlOf(about: GateAbout | null, id: string | null, area: string | undefined): string | null {
  if (!about) return null
  const slug = area ? contextSlug(area) : null
  // The address as the app's own trust link carries it: slashes stay readable, everything else is escaped.
  if (about.kind === 'item' && about.address) return `${SITE_URL}/check?q=${encodeURIComponent(about.address).replace(/%2F/gi, '/')}${slug ? `&for=${slug}` : ''}`
  return id ? `${SITE_URL}/check/${id}${slug ? `?for=${slug}` : ''}` : null
}

/** What the lookup knows beside the attestations. All optional: without it the answer is about "this agent". */
export interface GateContext {
  about?: GateAbout | null
  /** The term id the answer is about (for `sayUrl`); null = none. */
  id?: string | null
  /** The caller's circle, lowercased; null = none named. */
  trustedWallets?: readonly string[] | null
  /** ENS names by lowercased wallet (lib/person-names-server.ts); a wallet not in it has no name here. */
  names?: Readonly<Record<string, string | null>>
}

/** One key order for every answer: the fields from before Etap 13 as they were, then the additions. */
function laidOut(d: GateDecision): GateDecision {
  return {
    decision: d.decision, reason: d.reason, tier: d.tier, peopleVouching: d.peopleVouching, peoplePending: d.peoplePending,
    areas: d.areas, policy: d.policy, meta: d.meta,
    summary: d.summary, signal: d.signal, people: d.people, peopleMore: d.peopleMore, sayUrl: d.sayUrl,
    peopleYouTrust: d.peopleYouTrust, subject: d.subject,
    disputed: d.disputed, peopleAgainst: d.peopleAgainst, peopleAgainstPending: d.peopleAgainstPending, areasAgainst: d.areasAgainst,
  }
}

/** The fields of an answer that has nobody in it. */
function emptyAnswer(policy: GatePolicy, meta: GateDecision['meta'], ctx: GateContext) {
  const circle = ctx.trustedWallets ?? null
  return {
    tier: null, peopleVouching: null, peoplePending: null, areas: null,
    policy: statedPolicy(policy, circle), meta,
    people: [] as GatePerson[], peopleMore: 0, sayUrl: null as string | null,
    peopleYouTrust: null as GateDecision['peopleYouTrust'], subject: ctx.about ?? null,
    disputed: null, peopleAgainst: null, peopleAgainstPending: null, areasAgainst: null,
  }
}

/** An answer for a read that failed: `unknown`, with nobody in it — never the last answer, never a guess. */
export function unknownGateAnswer(reason: string, policy: GatePolicy, meta: GateDecision['meta'], ctx: GateContext = {}): GateDecision {
  return laidOut({ ...emptyAnswer(policy, meta, ctx), decision: 'unknown', reason, summary: SUMMARY_UNREAD, signal: 'unknown' })
}

/** A `deny` because there is nothing to decide on: the id names nothing, or a fixed host says the address does not exist. */
export function nothingGateAnswer(reason: string, policy: GatePolicy, meta: GateDecision['meta'], ctx: GateContext = {}): GateDecision {
  return laidOut({ ...emptyAnswer(policy, meta, ctx), decision: 'deny', reason, summary: reason, signal: 'none' })
}

export function decideTrustGate(
  subject: GateSubject,
  policy: GatePolicy,
  meta: GateDecision['meta'],
  now: number = Date.now(),
  ctx: GateContext = {},
): GateDecision {
  if (subject.status === 'unread') return unknownGateAnswer(GATE_LOOKUP_UNREAD, policy, meta, { ...ctx, about: null })
  if (subject.status === 'not-found') return nothingGateAnswer(GATE_NOT_FOUND, policy, meta, { ...ctx, about: null })
  if (subject.attested === null) return unknownGateAnswer(GATE_VOUCHES_UNREAD, policy, meta, ctx)

  const attested = subject.attested
  const about = ctx.about ?? null
  const circle = ctx.trustedWallets ?? null
  const names = ctx.names ?? {}
  const noun = about?.kind === 'item' ? 'it' : 'this agent'
  const area = 'area' in policy ? policy.area : undefined
  const days = gateAgeDays(policy)

  // The tier and the per-area counts: the one rule (7 days), whatever the policy's own age is.
  const tierResult = agentTierOf(attested, now)
  const tier = tierResult.tier
  const disputed = tierResult.disputed
  const areas = areasOf(attested, now)

  // Both sides, read the same way (Etap 11): a person is a wallet past the dust floor, on one side.
  const all: Sides = { trust: rowsOf(attested, 'trust'), against: rowsOf(attested, 'against') }
  const inScope = (rows: readonly Row[]) => (area === undefined ? [...rows] : rows.filter((r) => r.area === area))
  const scoped: Sides = { trust: inScope(all.trust), against: inScope(all.against) }
  const { counted, pending } = tally(scoped.trust, days, now)
  const against = tally(scoped.against, days, now)
  const ofCircle = (rows: readonly Row[]) => rows.filter((r) => circle!.includes(r.wallet.toLowerCase()))
  const inCircle: Sides | null = circle === null ? null : { trust: ofCircle(scoped.trust), against: ofCircle(scoped.against) }
  const circleTally = inCircle === null ? null : tally(inCircle.trust, days, now)
  const circleAgainst = inCircle === null ? null : tally(inCircle.against, days, now)

  // What people have said, in one word, over every trust context — never the decision.
  const anyCounts = tally(all.trust, days, now).counted.size + tally(all.against, days, now).counted.size > 0
  const signal: GateSignal = disputed ? 'disputed'
    : all.trust.length === 0 && all.against.length === 0 ? 'none'
      : !anyCounts ? 'pending'
        : all.trust.length > 0 && all.against.length > 0 ? 'mixed'
          : all.against.length > 0 ? 'against' : 'trusted'

  const everyone = scoped.trust.length + scoped.against.length
  const shared = {
    tier, areas, meta,
    policy: statedPolicy(policy, circle),
    peopleVouching: counted.size,
    peoplePending: pending.size,
    summary: summaryOf(all, scoped, area, days, now, inCircle ? { trust: distinct(inCircle.trust).size, against: distinct(inCircle.against).size } : null),
    signal,
    people: listedBothSides(scoped.trust, scoped.against, days, now, GATE_PEOPLE_MAX).map((r) => personOf(r, days, now, names)),
    peopleMore: Math.max(0, everyone - GATE_PEOPLE_MAX),
    sayUrl: sayUrlOf(about, ctx.id ?? null, area),
    peopleYouTrust: inCircle === null || circleTally === null || circleAgainst === null ? null : {
      count: circleTally.counted.size,
      people: listedBothSides(inCircle.trust, inCircle.against, days, now, GATE_PEOPLE_MAX).map((r) => personOf(r, days, now, names)),
      against: circleAgainst.counted.size,
    },
    subject: about,
    disputed,
    peopleAgainst: against.counted.size,
    peopleAgainstPending: against.pending.size,
    areasAgainst: areasAgainstOf(attested, now),
  }

  // Etap 19 A, `policy=warnings`: people decide one thing only, how many are against it.
  if (isWarningsPolicy(policy)) {
    const limit = policy.maxPeopleAgainst
    const tooManyAgainst = limit !== undefined && against.counted.size > limit
    if (tooManyAgainst || (disputed && limit === undefined)) {
      const reason = tooManyAgainst
        ? `${peopleAgainstIt(against.counted.size)}; your policy allows at most ${limit}. ${peopleAgeRule(days, 0)}`
        : `Disputed: ${peopleTrust(tierResult.attesters)} it and ${tierResult.against} ${tierResult.against === 1 ? 'is' : 'are'} against it. ` +
          `Your policy (policy=warnings) denies a Disputed item unless it says how many people against it are accepted (maxPeopleAgainst). ${peopleAgeRule(days, 0)}`
      return laidOut({ ...shared, decision: 'deny', reason })
    }
    return laidOut({ ...shared, decision: 'unknown', reason: GATE_FACTS_NOT_READ })
  }

  // An item nobody has said anything about (its atom may not exist yet): a plain no under any policy that asks for people, never a warning.
  if (about?.kind === 'item' && all.trust.length === 0 && all.against.length === 0) return laidOut({ ...shared, decision: 'deny', reason: GATE_NOBODY })

  /** People against who wait: said, never counted. */
  const againstWaiting = against.pending.size === 0 ? ''
    : ` ${against.pending.size === 1 ? '1 more person is against it and does' : `${against.pending.size} more people are against it and do`} not count yet.`

  if ('minTier' in policy) {
    const label = tierName(tier)
    const min = tierName(policy.minTier)
    const rung = AGENT_TIER_LADDER[policy.minTier]
    // A Disputed item is never Established or Verified (thesis §6 P3): its tier is `unverified`, so the tier rule refuses it.
    if (disputed) {
      const reason = `Disputed: ${peopleTrust(tierResult.attesters)} it and ${tierResult.against} ${tierResult.against === 1 ? 'is' : 'are'} against it. ` +
        `A Disputed item is never Established or Verified, so it does not meet your minimum of ${min}. ${TIER_AGE_RULE}`
      return laidOut({ ...shared, decision: 'deny', reason })
    }
    const allow = TIER_RANK[tier] >= TIER_RANK[policy.minTier]
    // The other side, whenever anybody who counts is on it: said in every answer, allow or deny.
    const otherSide = `${against.counted.size > 0 ? ` ${peopleAgainstIt(against.counted.size)}.` : ''}${againstWaiting}`
    const need = `your minimum is ${min} (at least ${rung.minAttesters} people and ${tTrustString(rung.minAttestedWei)} tTRUST behind their trust)`
    const reason = allow
      ? `${label}: ${trustPhrase(counted.size, noun, undefined, true)}, which meets your minimum of ${min}.${otherSide} ${TIER_AGE_RULE}`
      : counted.size === 0 && pending.size > 0
        ? `${noOneCountsYet(scoped.trust, pending, undefined, days)} ${label}; ${need}.${otherSide} ${TIER_AGE_RULE}`
        : `${label}: ${trustPhrase(counted.size, noun, undefined, true)}; ${need}.${notYet(pending.size)}${otherSide} ${TIER_AGE_RULE}`
    return laidOut({ ...shared, decision: allow ? 'allow' : 'deny', reason })
  }

  // With minAgeDays 0: how many of the counted would still be waiting under the tier's own rule — said, never hidden.
  const youngOf = (rows: readonly Row[]) => (days === 0 ? tally(rows, COUNTS_AFTER_DAYS, now).pending.size : 0)

  // The other side under a people policy (Etap 11): the caller's own limit, or none. Said whenever there is anything to say.
  const max = policy.maxPeopleAgainst
  const tooMany = max !== undefined && against.counted.size > max
  const scopeWords = area ? ` for ${area}` : ''
  const otherSide =
    (max !== undefined ? ` ${peopleAgainstIt(against.counted.size)}${scopeWords}; your policy allows at most ${max}.`
      : against.counted.size > 0 ? ` ${peopleAgainstIt(against.counted.size)}${scopeWords}; your policy sets no limit on that (maxPeopleAgainst).` : '')
    + againstWaiting
    + (disputed && max !== undefined ? ' It is Disputed by the tier rule (`disputed: true`); your limit decides.' : '')
  // A Disputed item under a people policy with no limit of the caller's own is a deny (plan §9, Etap 11, point 7):
  // a caller who wants it through says so with maxPeopleAgainst, and then gets exactly that limit.
  const disputedDeny = disputed === true && max === undefined
  const disputedLead = disputedDeny
    ? `Disputed: ${peopleTrust(tierResult.attesters)} it and ${tierResult.against} ${tierResult.against === 1 ? 'is' : 'are'} against it, ` +
      'so it is denied: your policy sets no limit of its own on people against it (maxPeopleAgainst). '
    : ''

  if ('minPeopleITrust' in policy) {
    const mine = circleTally ?? { counted: new Set<string>(), pending: new Set<string>() }
    const n = mine.counted.size
    const allow = n >= policy.minPeopleITrust && !tooMany && !disputedDeny
    const said = n === 0
      ? `None of the people you trust has said it worked${area ? ` for ${area}` : ''}`
      : `${n} of the people you trust ${n === 1 ? 'says' : 'say'} it worked${area ? ` for ${area}` : ''}`
    const waiting = mine.pending.size > 0 ? ` ${mine.pending.size} more of them ${mine.pending.size === 1 ? 'does' : 'do'} not count yet.` : ''
    const mineAgainst = circleAgainst?.counted.size ?? 0
    const didnt = mineAgainst > 0 ? ` ${mineAgainst} of the people you trust ${mineAgainst === 1 ? 'says' : 'say'} it didn’t work.` : ''
    const reason = `${disputedLead}${said}; your policy needs at least ${policy.minPeopleITrust}.${n >= policy.minPeopleITrust ? '' : waiting}${didnt}${otherSide} ${peopleAgeRule(days, youngOf(inCircle?.trust ?? []))}`
    return laidOut({ ...shared, decision: allow ? 'allow' : 'deny', reason })
  }

  const enough = counted.size >= policy.minPeople
  const allow = enough && !tooMany && !disputedDeny
  const reason = disputedLead + (counted.size === 0 && pending.size > 0
    ? `${noOneCountsYet(scoped.trust, pending, area, days)} Your policy needs at least ${policy.minPeople}.${otherSide} ${peopleAgeRule(days, youngOf(scoped.trust))}`
    : `${trustPhrase(counted.size, noun, area)}; your policy needs at least ${policy.minPeople}.${enough ? '' : notYet(pending.size)}${otherSide} ${peopleAgeRule(days, youngOf(scoped.trust))}`)
  return laidOut({ ...shared, decision: allow ? 'allow' : 'deny', reason })
}
