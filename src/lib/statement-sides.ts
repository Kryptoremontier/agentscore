/**
 * Which side of a statement a wallet holds, read from the chain (Etap 11, thesis §4: one wallet,
 * one side).
 *
 * A statement `<subject> — is skilled in — <context>` is a triple; Trust is shares on it, Against is
 * shares on its counter-triple. The contract refuses a wallet on both sides of ONE curve
 * (`MultiVault_HasCounterStake`) and says nothing across curves, so before the app opens a side it
 * reads every curve a Trust position can be on (lib/curves.ts) and refuses itself.
 *
 * Pure reads: `getCounterIdFromTripleId`, then `getShares` for each side and curve. Any failed read
 * throws: "holds nothing" is never the answer to a read that did not happen.
 */

import type { PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import { getMultiVaultAddress } from './intuition'
import { TRUST_CURVES } from './curves'

export interface WalletSides {
  tripleId: `0x${string}`
  /** The statement's counter-triple: the vault an Against is held in. */
  counterId: `0x${string}`
  /** Shares this wallet holds on the statement itself, over every curve (wei). > 0 = it trusts it. */
  trustShares: bigint
  /** Shares this wallet holds on the counter-triple, over every curve (wei). > 0 = it is against it. */
  againstShares: bigint
}

/** The statement's counter-triple id: a pure function of the triple id, asked of the contract. */
export async function counterIdOf(publicClient: PublicClient, tripleId: `0x${string}`): Promise<`0x${string}`> {
  return await publicClient.readContract({
    address: getMultiVaultAddress(publicClient.chain?.id),
    abi: MultiVaultAbi,
    functionName: 'getCounterIdFromTripleId',
    args: [tripleId],
  }) as `0x${string}`
}

/** What this wallet holds on each side of the statement, on every curve. Throws on a failed read. */
export async function readWalletSides(publicClient: PublicClient, account: `0x${string}`, tripleId: `0x${string}`): Promise<WalletSides> {
  const multiVault = getMultiVaultAddress(publicClient.chain?.id)
  const counterId = await counterIdOf(publicClient, tripleId)
  const shares = (termId: `0x${string}`, curveId: bigint) => publicClient.readContract({
    address: multiVault,
    abi: MultiVaultAbi,
    functionName: 'getShares',
    args: [account, termId, curveId],
  }) as Promise<bigint>
  const [trust, against] = await Promise.all([
    Promise.all(TRUST_CURVES.map((c) => shares(tripleId, c))),
    Promise.all(TRUST_CURVES.map((c) => shares(counterId, c))),
  ])
  const sum = (list: bigint[]) => list.reduce((a, b) => {
    if (typeof b !== 'bigint') throw new Error('statement sides: shares not read')
    return a + b
  }, 0n)
  return { tripleId, counterId, trustShares: sum(trust), againstShares: sum(against) }
}
