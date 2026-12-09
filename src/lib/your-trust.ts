/**
 * "Your early Trust" (Etap 9c "Your trust"; Etap 10a): the connected wallet's trust in one agent,
 * what the contract pays for it now, the wallet's place among the people who trust it, and
 * redeeming it.
 *
 * Trust in an agent for a trust context = this wallet's shares on the triple
 * `<agent> — is skilled in — <context>` (the attestation; lib/attestation-reader.ts). The rows come
 * from the indexer (which triples, which curve) and their amounts from the chain (`getShares`), so
 * what the block shows is what the wallet holds when it was read. The preview of what comes back is
 * the contract's own `previewRedeem`. No amount is ever estimated: a read that fails is an error.
 *
 * Redeeming = `redeem` on the triple's vault, sent DIRECTLY to MultiVault (CLAUDE.md: redeem
 * goes direct, no FeeProxy, no fee) through `redeemFromVault` in lib/intuition.ts.
 *
 * Etap 10a: every row also carries what a redeem pays now (`previewRedeem`, per row, read with the
 * rows; null when that read failed — the block then says so and prints no number), since when the
 * wallet has trusted it for that context, and its place among the people who do ("1st of 3").
 *
 * After the transaction, who trusts it and the tier are read again (the same reader and rule as
 * every agent surface: fetchAgentAttestations → summarizeAttesters → calculateAgentTier), with the
 * time of that read.
 *
 * Etap 11: a statement has two sides, and the block lists both. Against = this wallet's shares on
 * the statement's COUNTER-TRIPLE; its row is read, previewed and redeemed exactly like a Trust row
 * (`vaultId` is the vault the shares are in: the triple for Trust, the counter-triple for Against).
 */

import { getAddress, type PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import { gqlRequest } from './gql-pager'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN, type CanonicalDomainDef } from './canonical-domains'
import { getMultiVaultAddress, redeemFromVault, type WriteConfig } from './intuition'
import { fetchAgentAttestations, summarizeAttesters, summarizeAgainst, agentTierOf } from './agent-profile'
import type { AgentTierResult } from './agent-tier'
import { isLivePosition } from './live-position'
import type { AttestedEntry } from './attestation-reader'

export type YourSide = 'trust' | 'against'

export interface YourTrustRow {
  /** Which side of the statement this row is: Trust (the triple) or Against (its counter-triple). */
  side: YourSide
  /** The statement: the attestation triple. */
  tripleId: `0x${string}`
  /** The vault the wallet holds shares in: the triple for Trust, its counter-triple for Against. */
  vaultId: `0x${string}`
  curveId: bigint
  context: CanonicalDomainDef
  /** Shares this wallet holds on this curve, read from the chain (wei). What a redeem takes out; never shown as an amount. */
  shares: bigint
  /**
   * tTRUST this row put in and has not taken out (wei, never below zero): the indexer's deposits
   * after fees minus redemptions — the amount the tier counts (lib/attestation-reader.ts).
   */
  putInWei: bigint
  /** What the contract pays if this row is redeemed now, after its fees (wei). null = that read failed. */
  redeemNowWei: bigint | null
  /** The wallet's place among the people who trust the agent for this context. null = not established. */
  place: TrustPlace | null
  /** Since when the wallet has trusted it for this context (epoch ms, lib/trust-age.ts). null = not established. */
  since: number | null
}

export interface TrustPlace { place: number; of: number }

/**
 * A wallet's place among the people who trust an agent for one context: people in the order their
 * current positions started. Pure. null when the wallet is not among them, or when any start is
 * unknown — a place is never guessed.
 */
export function placeOf(entry: Partial<Pick<AttestedEntry, 'attesterStakes' | 'againstStakes'>> | undefined, wallet: string, side: YourSide = 'trust'): TrustPlace | null {
  const people = ((side === 'against' ? entry?.againstStakes : entry?.attesterStakes) ?? []).filter((a) => isLivePosition({ shares: a.shares }))
  const lower = wallet.toLowerCase()
  const me = people.find((a) => a.wallet.toLowerCase() === lower)
  if (!me || people.some((a) => typeof a.since !== 'number')) return null
  const earlier = people.filter((a) => (a.since as number) < (me.since as number)).length
  return { place: earlier + 1, of: people.length }
}

export interface IndexedTriple { term_id: string; object_id: string; counter_term_id?: string | null }
export interface IndexedPosition {
  term_id: string
  curve_id: string | number
  shares: string
  total_deposit_assets_after_total_fees: string
  total_redeem_assets_for_receiver: string
}

const CONTEXT_BY_ID: ReadonlyMap<string, CanonicalDomainDef> = new Map(CANONICAL_DOMAINS_REGISTRY.map((d) => [d.termId, d]))
const CONTEXT_ORDER: ReadonlyMap<string, number> = new Map(CANONICAL_DOMAINS_REGISTRY.map((d, i) => [d.termId, i]))

function toBigInt(v: string | number | bigint): bigint | null {
  try { return BigInt(v) } catch { return null }
}

/**
 * The rows the indexer says this wallet has: one per (trust context, side, curve) with live shares, in the
 * registry's order, Trust before Against — a position made before Etap 10a is on curve 1, a new one on curve 2, and a
 * wallet with both has two rows for that context. Pure. `shares` here is the indexer's;
 * readYourTrust replaces it with the chain's and fills `redeemNowWei`, `place` and `since`.
 * Throws when a live row's amounts can't be read.
 */
export function rowsFromIndex(triples: readonly IndexedTriple[], positions: readonly IndexedPosition[]): YourTrustRow[] {
  const vaultOf = new Map<string, { ctx: CanonicalDomainDef; side: YourSide; tripleId: `0x${string}` }>()
  for (const t of triples ?? []) {
    const ctx = CONTEXT_BY_ID.get(t?.object_id)
    if (!t?.term_id || !ctx) continue
    const tripleId = t.term_id as `0x${string}`
    vaultOf.set(t.term_id.toLowerCase(), { ctx, side: 'trust', tripleId })
    if (t.counter_term_id) vaultOf.set(t.counter_term_id.toLowerCase(), { ctx, side: 'against', tripleId })
  }
  const rows = new Map<string, YourTrustRow>()
  for (const p of positions ?? []) {
    const vault = p?.term_id ? vaultOf.get(p.term_id.toLowerCase()) : undefined
    const ctx = vault?.ctx
    const shares = toBigInt(p?.shares ?? '0')
    const curveId = toBigInt(p?.curve_id ?? 1)
    if (!vault || !ctx || shares === null || curveId === null || !isLivePosition({ shares })) continue
    // The amount is never guessed: a live row whose deposits or redemptions can't be read is a failed read.
    const deposited = p.total_deposit_assets_after_total_fees == null ? null : toBigInt(p.total_deposit_assets_after_total_fees)
    const redeemed = p.total_redeem_assets_for_receiver == null ? null : toBigInt(p.total_redeem_assets_for_receiver)
    if (deposited === null || redeemed === null) throw new Error(`your trust ${p.term_id}: amounts not read`)
    const putIn = deposited > redeemed ? deposited - redeemed : 0n
    const key = `${p.term_id.toLowerCase()}:${curveId}`
    const prev = rows.get(key)
    rows.set(key, { side: vault.side, tripleId: vault.tripleId, vaultId: p.term_id as `0x${string}`, curveId, context: ctx, shares: (prev?.shares ?? 0n) + shares, putInWei: (prev?.putInWei ?? 0n) + putIn, redeemNowWei: null, place: null, since: null })
  }
  const sideOrder = (r: YourTrustRow) => (r.side === 'trust' ? 0 : 1)
  return [...rows.values()].sort((a, b) => (CONTEXT_ORDER.get(a.context.termId) ?? 0) - (CONTEXT_ORDER.get(b.context.termId) ?? 0) || sideOrder(a) - sideOrder(b) || Number(a.curveId - b.curveId))
}

const TRIPLES_QUERY = `
  query YourTrustTriples($subject: String!, $pred: String!, $contexts: [String!]!) {
    triples(where: { subject_id: { _eq: $subject }, predicate_id: { _eq: $pred }, object_id: { _in: $contexts } }, limit: 100) {
      term_id
      object_id
      counter_term_id
    }
  }
`
const POSITIONS_QUERY = `
  query YourTrustPositions($vaults: [String!]!, $wallet: String!) {
    positions(where: { term_id: { _in: $vaults }, account_id: { _eq: $wallet } }, limit: 100) {
      term_id
      curve_id
      shares
      total_deposit_assets_after_total_fees
      total_redeem_assets_for_receiver
    }
  }
`

/**
 * This wallet's trust in this agent, one row per trust context. Two indexer reads (the agent's
 * attestation triples, then this wallet's positions on them — never a deep join), then the chain's
 * `getShares` for every row; rows the chain says are empty are dropped (the indexer may lag a
 * withdrawal). Throws when any read fails: `[]` means "no trust", never "couldn't read".
 */
export async function readYourTrust(publicClient: PublicClient, agentId: string, wallet: string): Promise<YourTrustRow[]> {
  const account = getAddress(wallet) // Hasura stores addresses checksummed
  const { triples } = await gqlRequest<{ triples: IndexedTriple[] }>(TRIPLES_QUERY, {
    subject: agentId,
    pred: IS_SKILLED_IN.termId,
    contexts: CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId),
  })
  if (triples.length === 0) return []
  const { positions } = await gqlRequest<{ positions: IndexedPosition[] }>(POSITIONS_QUERY, {
    vaults: triples.flatMap((t) => (t.counter_term_id ? [t.term_id, t.counter_term_id] : [t.term_id])),
    wallet: account,
  })
  const indexed = rowsFromIndex(triples, positions)
  if (indexed.length === 0) return []
  const multiVault = getMultiVaultAddress(publicClient.chain?.id)
  const onChain = await Promise.all(indexed.map((r) => publicClient.readContract({
    address: multiVault,
    abi: MultiVaultAbi,
    functionName: 'getShares',
    args: [account, r.vaultId, r.curveId],
  }) as Promise<bigint>))
  const held = indexed.map((r, i) => ({ ...r, shares: onChain[i] })).filter((r) => r.shares > 0n)
  if (held.length === 0) return []
  // What each row pays now, and where this wallet stands among the people who trust it. Either
  // read may fail on its own: the row is still the wallet's, and says what it couldn't read.
  const [values, entries] = await Promise.all([
    Promise.all(held.map((r) => previewWithdraw(publicClient, r).catch(() => null))),
    fetchAgentAttestations(agentId).catch(() => null),
  ])
  return held.map((r, i) => {
    const entry = entries?.find((e) => e.domain.termId === r.context.termId)
    const mine = (r.side === 'against' ? entry?.againstStakes : entry?.attesterStakes)?.find((a) => a.wallet.toLowerCase() === account.toLowerCase())
    return { ...r, redeemNowWei: values[i], place: placeOf(entry, account, r.side), since: mine?.since ?? null }
  })
}

/** What comes back if this row is redeemed now: the contract's `previewRedeem` (after its fees), wei. Throws on a failed read. */
export async function previewWithdraw(publicClient: PublicClient, row: Pick<YourTrustRow, 'vaultId' | 'curveId' | 'shares'>): Promise<bigint> {
  const [assetsAfterFees] = await publicClient.readContract({
    address: getMultiVaultAddress(publicClient.chain?.id),
    abi: MultiVaultAbi,
    functionName: 'previewRedeem',
    args: [row.vaultId, row.curveId, row.shares],
  }) as readonly [bigint, bigint]
  return assetsAfterFees
}

/**
 * Take it back, whichever side it is: redeem every share of the row, straight on MultiVault (no
 * FeeProxy, no fee), to the signing wallet.
 */
export function withdrawTrust(cfg: WriteConfig, row: YourTrustRow) {
  const account = cfg.walletClient.account?.address
  if (!account) throw new Error('No account address available')
  return redeemFromVault(cfg, row.vaultId, row.shares, account, row.curveId)
}

export interface TrustNow {
  people: number
  /** Etap 11: the people against it, from the same read. */
  against: number
  tier: AgentTierResult
  /** When the read behind these numbers was made (ms since epoch). */
  readAt: number
  /** The indexer no longer shows this wallet on the redeemed side of that context. */
  caughtUp: boolean
}

/** Who trusts it and the tier, read now — the reader and rule every agent surface uses. Throws on a failed read. */
export async function readTrustNow(agentId: string, wallet: string, contextTermId: string, side: YourSide = 'trust'): Promise<TrustNow> {
  const entries = await fetchAgentAttestations(agentId)
  const readAt = Date.now()
  const attesters = summarizeAttesters(entries)
  const lower = wallet.toLowerCase()
  const entry = entries.find((e) => e.domain.termId === contextTermId)
  const stillThere = !!(side === 'against' ? entry?.againstStakes : entry?.attesterStakes)?.some((s) => s.wallet.toLowerCase() === lower && isLivePosition({ shares: s.shares }))
  return { people: attesters.length, against: summarizeAgainst(entries).length, tier: agentTierOf(entries), readAt, caughtUp: !stillThere }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * After a withdrawal: read until the indexer has caught up with it (or the tries run out), and
 * return the last good read. Throws only if every read failed.
 */
export async function waitForTrustNow(
  agentId: string,
  wallet: string,
  contextTermId: string,
  opts: { tries?: number; delayMs?: number; isCancelled?: () => boolean; side?: YourSide } = {},
): Promise<TrustNow> {
  const tries = opts.tries ?? 8
  const delayMs = opts.delayMs ?? 2_500
  let last: TrustNow | null = null
  let lastError: unknown = null
  for (let i = 0; i < tries; i++) {
    if (opts.isCancelled?.()) break
    try {
      last = await readTrustNow(agentId, wallet, contextTermId, opts.side)
      if (last.caughtUp) return last
    } catch (err) {
      lastError = err
    }
    if (i < tries - 1) await sleep(delayMs)
  }
  if (last) return last
  throw lastError ?? new Error('trust not read')
}
