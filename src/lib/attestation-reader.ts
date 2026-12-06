/**
 * Attestation Reader — the read side of the Trust Stack's core data unit:
 *
 *   [agent] — is skilled in — [canonical domain] + staked positions
 *
 * ETAP 2a. Fetches attestation triples (predicate `is skilled in` by term_id,
 * object IN the canonical bucket registry — single source: canonical-domains.ts)
 * together with per-wallet positions on each triple vault and counter-vault,
 * then aggregates per (agent, domain).
 *
 * Aggregation is a PURE function (aggregateAttestations) — unit-testable,
 * no I/O. fetchAttestations() is the thin I/O wrapper around it.
 *
 * Scoring (v1, thesis §6): simple and honest — f(distinctAttesters, totalStake).
 * Shape adapted from lib/domain-score.ts (PoC): independence dominates money.
 * This module does NOT touch the live scoring engines.
 *
 * Etap 10a (thesis P3 + P7, plan §5.5): a person is a wallet with live shares on ANY curve of the
 * triple — positions made before Etap 10a are on curve 1, new ones on curve 2 (lib/curves.ts) —
 * and a person's amount is the tTRUST they put in and have not taken out, summed across curves.
 * Shares are only the liveness test. Who counts toward the tier (the dust floor) is decided in
 * lib/agent-tier.ts, from these amounts.
 */

import { APP_CONFIG } from './app-config'
import { fetchAllRows, SERVER_ROW_CAP } from './gql-pager'
import { fetchVaultPositions } from './vault-positions'
import { isLivePosition } from './live-position'
import {
  CANONICAL_DOMAINS_REGISTRY,
  IS_SKILLED_IN,
  type CanonicalDomainDef,
} from './canonical-domains'

// ─── Types ───────────────────────────────────────────────────────────────────

/**
 * One position row on an attestation vault: one wallet on one curve (Etap 10a). A wallet can hold
 * a row on curve 1 (made before Etap 10a) and one on curve 2 (lib/curves.ts) on the same triple.
 */
export interface AttesterPosition {
  /** Staker wallet address (as returned by the indexer — checksummed). */
  wallet: string
  /** Shares on this row's curve. Used only to ask "does the wallet hold anything": shares on
   *  different curves are different units and are never compared or shown as an amount. */
  shares: bigint
  /**
   * tTRUST this row put in and has not taken out, wei: the indexer's
   * `total_deposit_assets_after_total_fees − total_redeem_assets_for_receiver` (plan §5.5). Can be
   * negative when the row took out more than it put in. Never the position's current value: the
   * price on curve 2 moves when others come and go, and someone else's deposit or redemption must
   * not add or remove a person.
   */
  putInWei: bigint
}

/** One row's tTRUST put in minus taken out (signed; the wallet's sum is floored at zero in aggregateAttestations). */
export function putInOf(depositedWei: bigint, redeemedWei: bigint): bigint {
  return depositedWei - redeemedWei
}

/** One attestation triple with its vault positions, pre-aggregation. */
export interface RawAttestation {
  tripleId: string
  agentId: string
  agentName: string
  /** Canonical bucket atom term_id (the attestation object). */
  domainTermId: string
  supportPositions: AttesterPosition[]
  opposePositions: AttesterPosition[]
}

/** Aggregated attested entry: one (agent, domain) pair. */
export interface AttestedEntry {
  agentId: string
  agentName: string
  domain: CanonicalDomainDef
  /** Distinct wallets with a support position — dedup by wallet (sybil-safe). */
  distinctAttesters: number
  /** Distinct attester wallets (support side), first-seen casing preserved. */
  attesters: string[]
  /**
   * Per-attester support (ETAP 3 profile): one row per distinct live wallet, summed across that
   * wallet's rows on every curve. Same order as `attesters`. Answers "according to WHOM, with how
   * much" on the agent profile.
   *  - `shares`: live shares on any curve (> 0 for every row here; the liveness test, not an amount).
   *  - `putInWei`: tTRUST the wallet put in and has not taken out, across curves, never below zero.
   *    This is the person's amount everywhere: the tier's threshold, the dust floor, the screens.
   */
  attesterStakes: Array<{ wallet: string; shares: bigint; putInWei: bigint }>
  /** tTRUST put in (and not taken out) by the live attesters above, wei. On curve 1 with nothing
   *  redeemed this equals their shares, so every figure from before Etap 10a reads the same. */
  totalStake: bigint
  /** The same amount on the counter-vault: tTRUST put in by wallets with live shares there, wei. */
  opposeStake: bigint
  /** Live support position count (a wallet may hold several) — 0-share rows are not counted. */
  positionCount: number
  /** Attested score v1 — see scoreAttestation. */
  score: number
}

// ─── Scoring v1 ──────────────────────────────────────────────────────────────

/**
 * v1 weights — same principle as domain-score.ts (PoC): each INDEPENDENT
 * attester is worth far more than any amount of extra money.
 *   score = distinctAttesters × DISTINCT_ATTESTER_WEIGHT + stakePoints
 *   stakePoints = min(STAKE_POINTS_CAP, log10(1 + totalStake / STAKE_SCALE))
 * STAKE_POINTS_CAP < DISTINCT_ATTESTER_WEIGHT guarantees N+1 attesters always
 * outrank N attesters regardless of stake size. STAKE_SCALE anchors the log
 * curve at the typical smallest testnet attest stake (0.0001 tTRUST).
 * Placeholder shape, NOT the final formula.
 */
export const DISTINCT_ATTESTER_WEIGHT = 10
export const STAKE_POINTS_CAP = 9
export const STAKE_SCALE_WEI = 100_000_000_000_000n // 0.0001 tTRUST

export function scoreAttestation(distinctAttesters: number, totalStake: bigint): number {
  const stakeUnits = Number(totalStake) / Number(STAKE_SCALE_WEI)
  const stakePoints = Math.min(STAKE_POINTS_CAP, Math.log10(1 + stakeUnits))
  return Math.round((distinctAttesters * DISTINCT_ATTESTER_WEIGHT + stakePoints) * 10) / 10
}

// ─── Pure aggregation ────────────────────────────────────────────────────────

/**
 * THE attester rule (thesis §4 rule 5, §8 mine 6): a position is an
 * attestation only while it holds shares. The indexer keeps a wallet's
 * position row after a full redeem, with shares "0" (477 such rows on testnet,
 * 2026-09-26), so having a position row does not make a wallet an attester.
 * A wallet counts only if it holds shares > 0 when we read. One that redeemed
 * and bought back holds shares again, so it counts.
 *
 * Every attester count and every tTRUST-attested sum goes through this
 * predicate, via aggregateAttestations (raw positions) and summarizeAttesters
 * (agent-profile.ts). Callers pass RAW positions and never filter on their own
 * (REPO_MAP §7 rule 4). It lives in live-position.ts with the vault staker
 * counts derived from the same rule, and is re-exported here.
 */
export { isLivePosition }

const DOMAIN_BY_TERM_ID: ReadonlyMap<string, CanonicalDomainDef> = new Map(
  CANONICAL_DOMAINS_REGISTRY.map((d) => [d.termId, d]),
)

/**
 * Aggregate raw attestations per (agent, domain). Pure: same input → same
 * output. Multiple triples for one pair merge; multiple positions from the
 * same wallet — on one curve or on several — count as ONE attester (dedup by
 * lowercased address). Rows whose domainTermId is not in the canonical
 * registry are skipped.
 *
 * Only live wallets count (isLivePosition on the wallet's shares summed over
 * its rows): a wallet with no shares on any curve adds no attester and no
 * position. The amount is tTRUST put in, never shares. A pair with ZERO live support
 * positions yields NO entry: per the thesis the attestation is triple +
 * staked positions. So a triple that was never staked (live on testnet:
 * 9ytshade.eth → Social, no deposit ever indexed) or whose every position
 * was sold out is not an attestation. Sorted by score desc, then agent name.
 */
export function aggregateAttestations(raw: readonly RawAttestation[]): AttestedEntry[] {
  const acc = new Map<string, {
    agentId: string
    agentName: string
    domain: CanonicalDomainDef
    casing: Map<string, string> // lowercased → first-seen casing
    support: Map<string, { shares: bigint; putInWei: bigint }> // lowercased → summed across curves
    oppose: Map<string, { shares: bigint; putInWei: bigint }>
    positionCount: number
  }>()
  const add = (m: Map<string, { shares: bigint; putInWei: bigint }>, p: AttesterPosition) => {
    const lower = p.wallet.toLowerCase()
    const prev = m.get(lower) ?? { shares: 0n, putInWei: 0n }
    m.set(lower, { shares: prev.shares + p.shares, putInWei: prev.putInWei + p.putInWei })
  }
  const clamp = (v: bigint) => (v > 0n ? v : 0n)

  for (const r of raw ?? []) {
    if (!r?.agentId || !r.domainTermId) continue
    const domain = DOMAIN_BY_TERM_ID.get(r.domainTermId)
    if (!domain) continue

    const key = `${r.agentId}:${r.domainTermId}`
    let e = acc.get(key)
    if (!e) {
      e = {
        agentId: r.agentId,
        agentName: r.agentName || 'Unknown',
        domain,
        casing: new Map(),
        support: new Map(),
        oppose: new Map(),
        positionCount: 0,
      }
      acc.set(key, e)
    }

    // Every row of a wallet is summed, on every curve and the emptied ones too: the amount is what
    // the wallet put in minus what it took out, wherever it did either (plan §5.5).
    for (const p of r.supportPositions ?? []) {
      if (!p?.wallet) continue
      const lower = p.wallet.toLowerCase()
      if (!e.casing.has(lower) && isLivePosition(p)) e.casing.set(lower, p.wallet)
      add(e.support, p)
      if (isLivePosition(p)) e.positionCount++
    }
    for (const p of r.opposePositions ?? []) {
      if (!p?.wallet) continue
      add(e.oppose, p)
    }
  }

  const entries: AttestedEntry[] = []
  for (const e of acc.values()) {
    // A person = a wallet with live shares on ANY curve of this triple (the live rule, on the sum).
    const live = [...e.casing.entries()].filter(([lower]) => isLivePosition({ shares: e.support.get(lower)?.shares ?? 0n }))
    const distinctAttesters = live.length
    if (distinctAttesters === 0) continue
    const attesterStakes = live.map(([lower, wallet]) => {
      const sum = e.support.get(lower)!
      return { wallet, shares: sum.shares, putInWei: clamp(sum.putInWei) }
    })
    const totalStake = attesterStakes.reduce((sum, a) => sum + a.putInWei, 0n)
    const opposeStake = [...e.oppose.values()].reduce((sum, o) => (isLivePosition(o) ? sum + clamp(o.putInWei) : sum), 0n)
    entries.push({
      agentId: e.agentId,
      agentName: e.agentName,
      domain: e.domain,
      distinctAttesters,
      attesters: live.map(([, wallet]) => wallet),
      attesterStakes,
      totalStake,
      opposeStake,
      positionCount: e.positionCount,
      score: scoreAttestation(distinctAttesters, totalStake),
    })
  }

  entries.sort((a, b) => b.score - a.score || a.agentName.localeCompare(b.agentName))
  return entries
}

// ─── Fetch ───────────────────────────────────────────────────────────────────

interface TripleRow {
  term_id: string
  counter_term_id: string | null
  subject: { term_id: string | null; label: string | null } | null
  object: { term_id: string | null } | null
}

export interface AttestationPositionRow {
  term_id: string
  shares: string
  account_id: string | null
  curve_id?: string | number | null
  total_deposit_assets_after_total_fees?: string | null
  total_redeem_assets_for_receiver?: string | null
}

/** A decimal string from the indexer as wei; null when it is missing or not a number. */
function wei(v: string | number | null | undefined): bigint | null {
  if (v === null || v === undefined || v === '') return null
  try { return BigInt(v) } catch { return null }
}

/**
 * An indexer position row as the aggregation reads it. THROWS when the row has no readable shares
 * or amounts: a person's amount is never guessed (REPO_MAP §7 rule 5).
 */
export function attesterPositionOf(p: AttestationPositionRow): AttesterPosition | null {
  if (!p?.account_id) return null
  const shares = wei(p.shares)
  const deposited = wei(p.total_deposit_assets_after_total_fees)
  const redeemed = wei(p.total_redeem_assets_for_receiver)
  if (shares === null || deposited === null || redeemed === null) {
    throw new Error(`attestation position ${p.term_id}/${p.account_id}: amounts not read`)
  }
  return { wallet: p.account_id, shares, putInWei: putInOf(deposited, redeemed) }
}

export interface FetchAttestationsOptions {
  /**
   * Restrict to attestations whose SUBJECT is this atom (ETAP 3 agent
   * profile). Omit for the corpus-wide read used by /domains.
   */
  subjectId?: string
}

// Ceiling for the paged triple read below (our cap, reported by the pager — the endpoint's own
// 250-triple cap never truncates silently). Live 2026-09-26: 3 triples, 2 positions.
const ATTESTATION_TRIPLES_MAX = 5_000

/** Subject ids per request pair (triples, then their positions) in the bulk read. */
export const ATTESTATION_SUBJECT_CHUNK = 200

/**
 * The ONE raw attestation read: `is skilled in` × canonical-bucket triples
 * (optionally for a set of subjects), and every position on their vaults +
 * counter-vaults — both paged to their aggregate counts (lib/gql-pager.ts).
 * Rows are RAW (0-share positions included): aggregateAttestations applies
 * the live rule (REPO_MAP §7 rule 4). Throws on any failure or a read that
 * didn't reach the end.
 */
async function readRawAttestations(subjectIds?: readonly string[]): Promise<RawAttestation[]> {
  const bucketIds = CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId)
  const subjectFilter = subjectIds ? ', subject_id: { _in: $subjects }' : ''
  const subjectVar = subjectIds ? ', $subjects: [String!]!' : ''
  const tripleWhere = `{ predicate_id: { _eq: $pred }, object_id: { _in: $buckets }${subjectFilter} }`
  const tripleVars = {
    pred: IS_SKILLED_IN.termId,
    buckets: bucketIds,
    ...(subjectIds ? { subjects: [...subjectIds] } : {}),
  }
  const triplePage = await fetchAllRows<TripleRow>({
    query: `
      query GetAttestationTriples($pred: String!, $buckets: [String!]!${subjectVar}, $limit: Int!, $offset: Int!) {
        triples(where: ${tripleWhere}, order_by: { term_id: asc }, limit: $limit, offset: $offset) {
          term_id
          counter_term_id
          subject { term_id label }
          object { term_id }
        }
      }
    `,
    field: 'triples',
    countQuery: `
      query GetAttestationTripleCount($pred: String!, $buckets: [String!]!${subjectVar}) {
        triples_aggregate(where: ${tripleWhere}) { aggregate { count } }
      }
    `,
    countField: 'triples_aggregate',
    variables: tripleVars,
    pageSize: SERVER_ROW_CAP.triples,
    maxRows: ATTESTATION_TRIPLES_MAX,
  })
  if (triplePage.truncated !== false) throw new Error('attestation triples not read to the end')
  const triples = triplePage.rows
  if (triples.length === 0) return []

  const vaultIds: string[] = []
  for (const t of triples) {
    vaultIds.push(t.term_id)
    if (t.counter_term_id) vaultIds.push(t.counter_term_id)
  }

  // Every row on every curve: `term_id` names the term, and a term has one vault per curve.
  const positions: AttestationPositionRow[] = await fetchVaultPositions(vaultIds, { withAmounts: true })

  const byVault = new Map<string, AttesterPosition[]>()
  for (const p of positions) {
    const row = attesterPositionOf(p)
    if (!row) continue
    const arr = byVault.get(p.term_id) ?? []
    arr.push(row)
    byVault.set(p.term_id, arr)
  }

  return triples.map((t) => ({
    tripleId: t.term_id,
    agentId: t.subject?.term_id ?? '',
    agentName: t.subject?.label ?? 'Unknown',
    domainTermId: t.object?.term_id ?? '',
    supportPositions: byVault.get(t.term_id) ?? [],
    opposePositions: t.counter_term_id ? (byVault.get(t.counter_term_id) ?? []) : [],
  }))
}

/**
 * Fetch attestations from the app's GraphQL endpoint and aggregate them —
 * corpus-wide by default, or for one subject atom via `options.subjectId`.
 * Triples and positions are paged to their aggregate counts (lib/gql-pager.ts).
 * THROWS on any transport/GraphQL error or a read that didn't reach the end
 * (REPO_MAP §7 rule 5): `[]` means "no attestations", never "couldn't read
 * them". Callers render their own unavailable state (fetchAgentProfileVector
 * → null, /domains → Attested tier unavailable).
 */
export async function fetchAttestations(options: FetchAttestationsOptions = {}): Promise<AttestedEntry[]> {
  if (!APP_CONFIG.GRAPHQL_URL) return []
  return aggregateAttestations(await readRawAttestations(options.subjectId ? [options.subjectId] : undefined))
}

/**
 * Attestations for many subjects at once (the /agents list, REST/MCP corpus):
 * two paged reads — triples, then their positions — per ATTESTATION_SUBJECT_CHUNK
 * ids, never one request per row. Same raw read and the same aggregateAttestations
 * as fetchAttestations({ subjectId }), so the list and the modal count an agent's
 * attesters identically. Every requested id is in the map ([] = no attestations).
 * Throws if any chunk fails: a partial map is never returned as complete.
 */
export async function fetchAttestationsForSubjects(subjectIds: readonly string[]): Promise<Map<string, AttestedEntry[]>> {
  const ids = [...new Set(subjectIds.filter(Boolean))]
  const out = new Map<string, AttestedEntry[]>(ids.map((id) => [id, []]))
  if (ids.length === 0 || !APP_CONFIG.GRAPHQL_URL) return out
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += ATTESTATION_SUBJECT_CHUNK) chunks.push(ids.slice(i, i + ATTESTATION_SUBJECT_CHUNK))
  const raw = (await Promise.all(chunks.map((c) => readRawAttestations(c)))).flat()
  for (const entry of aggregateAttestations(raw)) {
    const list = out.get(entry.agentId)
    if (list) list.push(entry)
  }
  return out
}

/** Truncated wallet form for the "attested by" UI: 0x1392...0006. */
export function truncateWallet(address: string): string {
  if (!address || address.length < 12) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}
