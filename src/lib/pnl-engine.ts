/**
 * PNL Engine
 *
 * Unrealized and realized P&L for evaluator positions.
 *
 *   cost basis      positions.total_deposit_assets_after_total_fees  (the indexer, all-time deposits)
 *   realized        positions.total_redeem_assets_for_receiver       (the indexer, all-time redemptions)
 *   current value   MultiVault.previewRedeem(termId, curveId, shares) — what the contract pays for
 *                   these shares now, on the position's own curve, after its fees
 *
 * The value is never `shares × share price` (Etap 10a). A share price is the price of the NEXT
 * share; on the Offset Progressive Curve (curve 2) every share already held was priced lower, so
 * shares × price overstates a position — and it ignores the exit fees on every curve. Simulated on
 * testnet 13579 (2026-12-06, scripts/simulate-early-trust.ts), the first of three people who
 * each trusted with 0.04 tTRUST: shares × price 0.046330, previewRedeem 0.044426.
 *
 * A value that could not be read is no value: that position has no PNL (scoring falls back to the
 * trust score, as it does for any position without one). It is never filled in from a price.
 *
 * Formula:
 *   currentValue  = previewRedeem(shares)
 *   unrealizedPNL = currentValue - costBasis
 *   realizedPNL   = realizedValue
 *   totalPNL      = unrealizedPNL + realizedPNL
 *   pnlPercent    = (totalPNL / costBasis) × 100
 */

import { createPublicClient, http, type PublicClient } from 'viem'
import { intuitionTestnet } from '@0xintuition/protocol'
import { APP_CONFIG } from './app-config'
import { getMultiVaultAddress } from './intuition'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PositionPNL {
  termId: string
  /** The curve of the vault the shares are on ("1", "2"); "" for a position summed across curves. Additive (Etap 10a). */
  curveId: string
  shares: number
  /** What one share of this position pays now: currentValue / shares. Not the vault's marginal price. */
  currentSharePrice: number
  /** What the contract pays for these shares now (previewRedeem, after its fees), tTRUST. */
  currentValue: number
  costBasis: number
  realizedValue: number
  unrealizedPNL: number
  realizedPNL: number
  totalPNL: number
  pnlPercent: number
  isProfit: boolean
}

export interface WalletPNL {
  totalUnrealized: number
  totalRealized: number
  totalPNL: number
  totalCostBasis: number
  pnlPercent: number
  positions: PositionPNL[]
  profitablePositions: number
  totalPositions: number
  winRate: number
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function weiToFloat(wei: bigint): number {
  return Number(wei) / 1e18
}

function safeBigInt(s: string | null | undefined): bigint {
  try { return BigInt(s ?? '0') } catch { return 0n }
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(APP_CONFIG.GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  const json = await res.json()
  if (json.errors) throw new Error(json.errors[0]?.message || 'GraphQL error')
  return json.data as T
}

// ─── GraphQL query ────────────────────────────────────────────────────────────

const GET_WALLET_POSITIONS_WITH_PNL = `
  query GetWalletPositionsWithPNL($wallet: String!, $termIds: [String!]!) {
    positions(
      where: {
        account_id: { _ilike: $wallet }
        term_id: { _in: $termIds }
        shares: { _gt: "0" }
      }
    ) {
      term_id
      curve_id
      shares
      total_deposit_assets_after_total_fees
      total_redeem_assets_for_receiver
    }
  }
`

type PosWithPNLRow = {
  term_id: string
  curve_id: string
  shares: string
  total_deposit_assets_after_total_fees: string
  total_redeem_assets_for_receiver: string
}

// ─── The value, from the contract ─────────────────────────────────────────────

/** A position as the contract knows it: shares on one term's vault on one curve. */
export interface PositionRef {
  termId: string
  curveId: string | bigint
  shares: bigint
}

/** MultiVault.previewRedeem — the one function this engine calls (the same signature as in MultiVaultAbi; a test compares them). */
export const PREVIEW_REDEEM_ABI = [{
  type: 'function',
  name: 'previewRedeem',
  stateMutability: 'view',
  inputs: [{ name: 'termId', type: 'bytes32' }, { name: 'curveId', type: 'uint256' }, { name: 'shares', type: 'uint256' }],
  outputs: [{ name: 'assetsAfterFees', type: 'uint256' }, { name: 'sharesUsed', type: 'uint256' }],
}] as const

/** previewRedeem calls per multicall request. */
const VALUE_READ_CHUNK = 200

let readClient: PublicClient | null = null
/** A read-only client for the app's RPC (no wallet). Works in the browser and on the server. */
function defaultReadClient(): PublicClient {
  readClient ??= createPublicClient({
    chain: intuitionTestnet,
    transport: http(process.env.NEXT_PUBLIC_INTUITION_RPC_URL || 'https://testnet.rpc.intuition.systems/http'),
  }) as PublicClient
  return readClient
}

/**
 * What the contract pays for each position now: `previewRedeem(termId, curveId, shares)` on
 * MultiVault, after its fees, wei. One entry per position, in order; null = that read failed (or
 * the position holds nothing). Never throws, never estimates.
 */
export async function readPositionValues(
  refs: readonly PositionRef[],
  publicClient: PublicClient = defaultReadClient(),
): Promise<Array<bigint | null>> {
  const out: Array<bigint | null> = refs.map(() => null)
  const address = getMultiVaultAddress(publicClient.chain?.id)
  const live = refs.map((r, i) => ({ r, i })).filter(({ r }) => r.shares > 0n && /^0x[0-9a-fA-F]{64}$/.test(r.termId))
  for (let at = 0; at < live.length; at += VALUE_READ_CHUNK) {
    const chunk = live.slice(at, at + VALUE_READ_CHUNK)
    try {
      const results = await publicClient.multicall({
        allowFailure: true,
        contracts: chunk.map(({ r }) => ({
          address,
          abi: PREVIEW_REDEEM_ABI,
          functionName: 'previewRedeem' as const,
          args: [r.termId as `0x${string}`, BigInt(r.curveId), r.shares],
        })),
      })
      results.forEach((res, k) => {
        const assetsAfterFees = res.status === 'success' ? (res.result as readonly [bigint, bigint])?.[0] : null
        if (typeof assetsAfterFees === 'bigint') out[chunk[k].i] = assetsAfterFees
      })
    } catch (e) {
      console.warn('[readPositionValues] previewRedeem not read — those positions have no PNL:', e)
    }
  }
  return out
}

// ─── Core math (pure) ─────────────────────────────────────────────────────────

/**
 * One position's PNL. `valueWei` is the contract's previewRedeem for these shares
 * (readPositionValues) — there is no way to pass a share price.
 */
export function computePositionPNL(raw: {
  termId: string
  curveId?: string
  sharesStr: string
  costBasisStr: string
  realizedValueStr: string
  valueWei: bigint
}): PositionPNL {
  const shares = weiToFloat(safeBigInt(raw.sharesStr))
  const costBasis = weiToFloat(safeBigInt(raw.costBasisStr))
  const realizedValue = weiToFloat(safeBigInt(raw.realizedValueStr))

  const currentValue = weiToFloat(raw.valueWei)
  const currentSharePrice = shares > 0 ? currentValue / shares : 0
  const unrealizedPNL = currentValue - costBasis
  const realizedPNL = realizedValue
  const totalPNL = unrealizedPNL + realizedPNL
  const pnlPercent = costBasis > 0 ? (totalPNL / costBasis) * 100 : 0

  return {
    termId: raw.termId,
    curveId: raw.curveId ?? '',
    shares,
    currentSharePrice,
    currentValue,
    costBasis,
    realizedValue,
    unrealizedPNL,
    realizedPNL,
    totalPNL,
    pnlPercent,
    isProfit: totalPNL > 0,
  }
}

/**
 * One wallet's positions on one term, summed across its curves (a person holds one position per
 * curve): shares, value, cost and realized add up; the rest follows. One row comes back as it is.
 */
export function sumPositionPNL(rows: readonly PositionPNL[]): PositionPNL | undefined {
  if (rows.length === 0) return undefined
  if (rows.length === 1) return rows[0]
  const sum = (pick: (p: PositionPNL) => number) => rows.reduce((s, p) => s + pick(p), 0)
  const shares = sum((p) => p.shares)
  const currentValue = sum((p) => p.currentValue)
  const costBasis = sum((p) => p.costBasis)
  const realizedValue = sum((p) => p.realizedValue)
  const unrealizedPNL = currentValue - costBasis
  const totalPNL = unrealizedPNL + realizedValue
  return {
    termId: rows[0].termId,
    curveId: '',
    shares,
    currentSharePrice: shares > 0 ? currentValue / shares : 0,
    currentValue,
    costBasis,
    realizedValue,
    unrealizedPNL,
    realizedPNL: realizedValue,
    totalPNL,
    pnlPercent: costBasis > 0 ? (totalPNL / costBasis) * 100 : 0,
    isProfit: totalPNL > 0,
  }
}

/**
 * A portfolio row (the profile's P&L tab): the value is the contract's previewRedeem for the
 * position (null = not read: no value and no P&L are shown), the cost is the tTRUST put in and
 * not taken out — the indexer's deposits and redemptions, never a curve model.
 */
export function portfolioRow(putInWei: bigint, valueWei: bigint | null): { value: number | null; cost: number; pnl: number | null; pnlPercent: number | null } {
  const cost = weiToFloat(putInWei)
  if (valueWei === null) return { value: null, cost, pnl: null, pnlPercent: null }
  const value = weiToFloat(valueWei)
  const pnl = value - cost
  return { value, cost, pnl, pnlPercent: cost > 0 ? (pnl / cost) * 100 : null }
}

export function calculateWalletPNL(positions: PositionPNL[]): WalletPNL {
  const totalPositions = positions.length
  const profitablePositions = positions.filter(p => p.isProfit).length
  const totalUnrealized = positions.reduce((s, p) => s + p.unrealizedPNL, 0)
  const totalRealized = positions.reduce((s, p) => s + p.realizedPNL, 0)
  const totalPNL = totalUnrealized + totalRealized
  const totalCostBasis = positions.reduce((s, p) => s + p.costBasis, 0)
  const pnlPercent = totalCostBasis > 0 ? (totalPNL / totalCostBasis) * 100 : 0
  const winRate = totalPositions > 0 ? profitablePositions / totalPositions : 0

  return {
    totalUnrealized,
    totalRealized,
    totalPNL,
    totalCostBasis,
    pnlPercent,
    positions,
    profitablePositions,
    totalPositions,
    winRate,
  }
}

export function isProfitablePick(position: PositionPNL): boolean {
  return position.totalPNL > 0
}

// ─── Async fetch ──────────────────────────────────────────────────────────────

/**
 * PNL for a wallet's positions on these terms: one entry per term (its curves summed). A term
 * with a value that could not be read is left out — no PNL, never a guessed one.
 */
export async function fetchPositionPNL(
  wallet: string,
  termIds: string[],
  publicClient?: PublicClient,
): Promise<PositionPNL[]> {
  if (!wallet || termIds.length === 0) return []
  try {
    const data = await gql<{ positions: PosWithPNLRow[] }>(
      GET_WALLET_POSITIONS_WITH_PNL,
      { wallet: wallet.toLowerCase(), termIds },
    )
    const rows = data?.positions ?? []
    const values = await readPositionValues(
      rows.map((p) => ({ termId: p.term_id, curveId: p.curve_id, shares: safeBigInt(p.shares) })),
      publicClient,
    )
    const byTerm = new Map<string, Array<PositionPNL | null>>()
    rows.forEach((p, i) => {
      const valueWei = values[i]
      const pnl = valueWei === null ? null : computePositionPNL({
        termId: p.term_id,
        curveId: String(p.curve_id),
        sharesStr: p.shares,
        costBasisStr: p.total_deposit_assets_after_total_fees,
        realizedValueStr: p.total_redeem_assets_for_receiver,
        valueWei,
      })
      byTerm.set(p.term_id, [...(byTerm.get(p.term_id) ?? []), pnl])
    })
    const out: PositionPNL[] = []
    for (const list of byTerm.values()) {
      // One curve unread → the term's value is unknown as a whole.
      if (list.some((p) => p === null)) continue
      const summed = sumPositionPNL(list as PositionPNL[])
      if (summed) out.push(summed)
    }
    return out
  } catch (e) {
    console.warn('[fetchPositionPNL] Failed — PNL unavailable, scoring falls back to trust score:', e)
    return []
  }
}
