/**
 * Backing in two plain lines (Etap 12, plan §8 "Panel rynku"): the market panel (Buy / Sell, the
 * curve chart, PnL) is gone from agent surfaces. What stays:
 *
 *   1. "Backing: X tTRUST by N wallets" — capital on the agent's own atom vault. X = tTRUST put in
 *      minus taken out by the wallets live there (the people rule's amount, thesis P3: never
 *      shares, never current value); N = those wallets. Read from the vault's indexed rows.
 *   2. For a wallet with a backing position: its amount and "Redeem backing". Its shares are read
 *      from the contract on every curve (`getShares`), and the amount is the contract's own
 *      `previewRedeem` on the position's curve: what redeeming now pays. A preview that fails is
 *      `null`, and the button is off. Nobody is left with a locked deposit: every side and curve
 *      the wallet holds shares on gets its own Redeem backing.
 *
 * Backing never enters the people count, the tier or the gate (none of them imports this file).
 */

import type { PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import { getMultiVaultAddress } from './intuition'
import { TRUST_CURVES } from './curves'
import type { VaultPosition } from './vault-positions'

export interface BackingTotals {
  /** tTRUST put in minus taken out by the live wallets on the atom vault (wei); null = an amount was not read. */
  putInWei: bigint | null
  /** Distinct wallets with live shares on the atom vault. */
  wallets: number
}

const big = (v: string | bigint | null | undefined): bigint | null => {
  if (typeof v === 'bigint') return v
  if (v == null || v === '') return null
  try { return BigInt(v) } catch { return null }
}

/** The first line's numbers, from the vault's position rows (read with `withAmounts`). */
export function backingTotalsOf(positions: readonly VaultPosition[], atomId: string): BackingTotals {
  const atom = atomId.toLowerCase()
  const wallets = new Set<string>()
  let putIn: bigint | null = 0n
  for (const p of positions) {
    if (!p?.account_id || p.term_id?.toLowerCase() !== atom) continue
    const shares = big(p.shares)
    if (shares == null || shares <= 0n) continue
    wallets.add(p.account_id.toLowerCase())
    const deposited = big(p.total_deposit_assets_after_total_fees)
    const redeemed = big(p.total_redeem_assets_for_receiver)
    if (deposited == null || redeemed == null) { putIn = null; continue }
    if (putIn != null) {
      const net = deposited - redeemed
      putIn += net > 0n ? net : 0n
    }
  }
  return { putInWei: putIn, wallets: wallets.size }
}

export type BackingSide = 'for' | 'against'

export interface BackingHolding {
  side: BackingSide
  /** The vault: the atom (for) or the agent's trust counter-vault (against). */
  termId: `0x${string}`
  curveId: bigint
  shares: bigint
  /** What the contract pays for all of it now (`previewRedeem`, after fees); null = not read. */
  valueWei: bigint | null
}

export interface BackingReadDeps {
  getShares: (account: `0x${string}`, termId: `0x${string}`, curveId: bigint) => Promise<bigint>
  previewRedeem: (termId: `0x${string}`, curveId: bigint, shares: bigint) => Promise<bigint>
}

/** The contract's reads behind the second line. */
export function contractBackingDeps(publicClient: PublicClient): BackingReadDeps {
  const address = getMultiVaultAddress(publicClient.chain?.id)
  return {
    getShares: async (account, termId, curveId) => await publicClient.readContract({
      address, abi: MultiVaultAbi, functionName: 'getShares', args: [account, termId, curveId],
    }) as bigint,
    previewRedeem: async (termId, curveId, shares) => {
      const r = await publicClient.readContract({
        address, abi: MultiVaultAbi, functionName: 'previewRedeem', args: [termId, curveId, shares],
      }) as readonly [bigint, bigint]
      return r[0]
    },
  }
}

const hex = (id: string): `0x${string}` => (id.startsWith('0x') ? id : `0x${id}`) as `0x${string}`

/**
 * Every backing position this wallet holds on the agent: each side, each curve, shares > 0, with
 * its preview. A failed `getShares` throws (holding nothing is never the answer to a read that did
 * not happen); a failed preview is `valueWei: null` for that position only.
 */
export async function readWalletBacking(
  deps: BackingReadDeps,
  account: `0x${string}`,
  atomId: string,
  counterId: string | null,
): Promise<BackingHolding[]> {
  const vaults: Array<{ side: BackingSide; termId: `0x${string}` }> = [{ side: 'for', termId: hex(atomId) }]
  if (counterId) vaults.push({ side: 'against', termId: hex(counterId) })
  const slots = vaults.flatMap((v) => TRUST_CURVES.map((curveId) => ({ ...v, curveId })))
  const shares = await Promise.all(slots.map((s) => deps.getShares(account, s.termId, s.curveId)))
  const held = slots
    .map((s, i) => ({ ...s, shares: shares[i] }))
    .filter((s) => {
      if (typeof s.shares !== 'bigint') throw new Error('backing: shares not read')
      return s.shares > 0n
    })
  return await Promise.all(held.map(async (h) => {
    let valueWei: bigint | null = null
    try { valueWei = await deps.previewRedeem(h.termId, h.curveId, h.shares) } catch { valueWei = null }
    return { side: h.side, termId: h.termId, curveId: h.curveId, shares: h.shares, valueWei }
  }))
}

/** Redeem backing is offered only with a preview read from the contract. */
export const canRedeem = (h: BackingHolding): boolean => h.shares > 0n && h.valueWei != null
