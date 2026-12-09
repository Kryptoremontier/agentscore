/**
 * Being early, read from the contract before a person signs (Etap 10a, thesis P7).
 *
 * New Trust sits on the Offset Progressive Curve (TRUST_CURVE_ID): a gain is paid from the
 * deposits of people who came later, and when early people redeem, later positions are worth less.
 * So the trust dialog shows two amounts next to the cost, both read from the chain:
 *
 *   "If you redeem right away"                — what the vault pays for these shares right after
 *                                               the deposit (`previewRedeem`, after its fees);
 *   "If everyone before you redeems first"    — the same shares at the bottom of the curve: the
 *                                               curve contract's own `previewRedeem(shares, shares,
 *                                               0, curveId)`, less the same fees.
 *
 * How: `eth_simulateV1` runs the deposit on top of the latest block, from the person's own address,
 * and asks the contract in that state. Nothing is signed, nothing is sent, nothing is estimated in
 * this file: every number is a contract's return value. Any failed read throws; the dialog then
 * shows no number and cannot sign.
 *
 * The simulated deposit goes straight to MultiVault. The app's real one goes through FeeProxy,
 * which forwards exactly the amount the person typed and takes its fee on top; both give the same
 * shares (measured on testnet 13579, block 9,585,461: 0.04 tTRUST → 0.038144961881037875 shares
 * either way). The straight call needs no approval inside the simulation.
 */

import { encodeFunctionData, decodeFunctionResult, decodeErrorResult, stringToHex, toHex, type Abi, type PublicClient } from 'viem'
import { MultiVaultAbi, BondingCurveRegistryAbi } from '@0xintuition/protocol'
import { getMultiVaultAddress } from './intuition'
import { IS_SKILLED_IN, type CanonicalDomainDef } from './canonical-domains'
import { TRUST_CURVE_ID } from './curves'
import type { AttestPlan } from './attest-service'

export interface EarlyTrustPreview {
  /** Shares the deposit gives on the trust curve (wei). Never shown as an amount. */
  shares: bigint
  /** tTRUST back if redeemed right after the deposit, after the vault's fees (wei). */
  redeemRightAwayWei: bigint
  /** tTRUST back if everyone who came before redeems first, after the same fees (wei). */
  redeemAfterOthersWei: bigint
  /** The block the reads were made on top of. */
  blockNumber: bigint
}

const MV = MultiVaultAbi as Abi
const REGISTRY = BondingCurveRegistryAbi as Abi

export interface SimCall { to: `0x${string}`; abi: Abi; fn: string; args: readonly unknown[]; value: bigint }
type Call = SimCall
type SimulatedCall = { status: `0x${string}`; returnData: `0x${string}`; error?: { message?: string; data?: `0x${string}` } }

/** One simulated call's answer: what it returned, or the name of the contract error it reverted with. */
export type SimResult = { ok: true; out: unknown } | { ok: false; error: string }

/** A balance that exists only inside the simulation, so a wallet short of tTRUST still sees the amounts. */
const SIMULATED_BALANCE = 10n ** 24n

/**
 * Run calls in one simulated block on top of `blockNumber`, from the person's own address. Nothing
 * is signed and nothing is sent. A call that reverts is an answer (`ok: false` with MultiVault's
 * error name when it is one of its own); a simulation that could not be read throws.
 */
export async function simulateCalls(publicClient: PublicClient, account: `0x${string}`, calls: readonly SimCall[], blockNumber: bigint): Promise<SimResult[]> {
  const result = await publicClient.request({
    method: 'eth_simulateV1' as never,
    params: [{
      blockStateCalls: [{
        stateOverrides: { [account]: { balance: toHex(SIMULATED_BALANCE) } },
        calls: calls.map((c) => ({ from: account, to: c.to, value: toHex(c.value), data: encodeFunctionData({ abi: c.abi, functionName: c.fn, args: c.args as unknown[] }) })),
      }],
      validation: false,
    }, toHex(blockNumber)] as never,
  }) as unknown as Array<{ calls?: SimulatedCall[] }> | null
  const out = result?.[0]?.calls
  if (!Array.isArray(out) || out.length !== calls.length) throw new Error('early trust: simulation not read')
  return out.map((c, i) => {
    if (c?.status === '0x1') return { ok: true, out: decodeFunctionResult({ abi: calls[i].abi, functionName: calls[i].fn, data: c.returnData }) }
    let error = 'reverted'
    try { error = decodeErrorResult({ abi: MV, data: (c?.error?.data ?? c?.returnData) as `0x${string}` }).errorName } catch { /* not one of MultiVault's errors */ }
    return { ok: false, error }
  })
}

/** Run calls in one simulated block on top of `blockNumber`; throws when any of them reverts. */
async function simulate(publicClient: PublicClient, account: `0x${string}`, calls: readonly Call[], blockNumber: bigint): Promise<unknown[]> {
  const out = await simulateCalls(publicClient, account, calls, blockNumber)
  return out.map((c, i) => {
    if (!c.ok) throw new Error(`early trust: simulated ${calls[i].fn} reverted`)
    return c.out
  })
}

/**
 * The two amounts for a Trust of `stakeWei` under this plan. Throws on any failed read or a
 * simulated call that reverts — never a number that was not read.
 */
export async function previewEarlyTrust(
  publicClient: PublicClient,
  account: `0x${string}`,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  plan: AttestPlan,
  stakeWei: bigint,
): Promise<EarlyTrustPreview> {
  if (stakeWei <= 0n) throw new Error('early trust: no amount')
  const [at, before] = await Promise.all([
    readCurveRegistry(publicClient),
    creationCalls(publicClient, agentTermId, domain, plan),
  ])
  return previewEarlyPosition(publicClient, account, before, plan.tripleId, stakeWei, at)
}

/**
 * What has to exist before a deposit on the statement, as calls straight to MultiVault, in the
 * order the app creates it (lib/attest-service.ts): a new item's atom, a missing registry atom,
 * the statement itself with nothing deposited. Empty when the statement exists.
 */
export async function creationCalls(
  publicClient: PublicClient,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  plan: Pick<AttestPlan, 'path' | 'missingAtoms' | 'newItem'>,
): Promise<SimCall[]> {
  const multiVault = getMultiVaultAddress(publicClient.chain?.id)
  const read = <T,>(functionName: string) => publicClient.readContract({ address: multiVault, abi: MV, functionName }) as Promise<T>
  const [tripleCost, atomCost] = await Promise.all([
    plan.path === 'deposit' ? Promise.resolve(0n) : read<bigint>('getTripleCost'),
    plan.missingAtoms.length > 0 || plan.newItem ? read<bigint>('getAtomCost') : Promise.resolve(0n),
  ])
  const before: Call[] = []
  // A new item (Etap 10b): its atom first — the same data the app's write creates it with.
  if (plan.newItem) {
    before.push({ to: multiVault, abi: MV, fn: 'createAtoms', args: [[stringToHex(plan.newItem.atomUri)], [atomCost]], value: atomCost })
  }
  for (const atom of plan.missingAtoms) {
    before.push({ to: multiVault, abi: MV, fn: 'createAtoms', args: [[stringToHex(atom.payload)], [atomCost]], value: atomCost })
  }
  if (plan.path !== 'deposit') {
    before.push({ to: multiVault, abi: MV, fn: 'createTriples', args: [[agentTermId], [IS_SKILLED_IN.termId], [domain.termId], [tripleCost]], value: tripleCost })
  }
  return before
}

/**
 * The two amounts for a deposit of `stakeWei` on `termId` (a statement or its counter-triple) on
 * the trust curve, after `before` has run in the same simulated block. Throws on any failed read
 * or a simulated call that reverts.
 */
export async function previewEarlyPosition(
  publicClient: PublicClient,
  account: `0x${string}`,
  before: readonly SimCall[],
  termId: `0x${string}`,
  stakeWei: bigint,
  at?: { blockNumber: bigint; registry: `0x${string}` },
): Promise<EarlyTrustPreview> {
  if (stakeWei <= 0n) throw new Error('early trust: no amount')
  const multiVault = getMultiVaultAddress(publicClient.chain?.id)
  const { blockNumber, registry } = at ?? await readCurveRegistry(publicClient)
  const deposit: Call = { to: multiVault, abi: MV, fn: 'deposit', args: [account, termId, TRUST_CURVE_ID, 0n], value: stakeWei }

  // 1. The deposit, for the shares it gives.
  const first = await simulate(publicClient, account, [...before, deposit], blockNumber)
  const shares = first[first.length - 1] as bigint
  if (typeof shares !== 'bigint' || shares <= 0n) throw new Error('early trust: shares not read')

  // 2. The same deposit, then the contract's answers in that state.
  const [second, bottomGross] = await Promise.all([
    simulate(publicClient, account, [
      ...before,
      deposit,
      { to: multiVault, abi: MV, fn: 'previewRedeem', args: [termId, TRUST_CURVE_ID, shares], value: 0n },
      { to: multiVault, abi: MV, fn: 'convertToAssets', args: [termId, TRUST_CURVE_ID, shares], value: 0n },
    ], blockNumber),
    // The curve itself: these shares when they are the only ones left (nobody before, nothing in the vault).
    publicClient.readContract({ address: registry, abi: REGISTRY, functionName: 'previewRedeem', args: [shares, shares, 0n, TRUST_CURVE_ID], blockNumber }) as Promise<bigint>,
  ])
  const [redeemRightAwayWei] = second[second.length - 2] as readonly [bigint, bigint]
  const grossNow = second[second.length - 1] as bigint
  if (typeof redeemRightAwayWei !== 'bigint' || typeof grossNow !== 'bigint' || typeof bottomGross !== 'bigint' || grossNow <= 0n) {
    throw new Error('early trust: redeem not read')
  }
  // The vault's fees on a redemption are a share of the gross amount; the share is the one the
  // contract just applied (net / gross of the same shares, in the same state).
  const redeemAfterOthersWei = (bottomGross * redeemRightAwayWei) / grossNow
  return { shares, redeemRightAwayWei, redeemAfterOthersWei, blockNumber }
}

/** The latest block and the curve registry's address, read together. */
export async function readCurveRegistry(publicClient: PublicClient): Promise<{ blockNumber: bigint; registry: `0x${string}` }> {
  const multiVault = getMultiVaultAddress(publicClient.chain?.id)
  const [blockNumber, curveConfig] = await Promise.all([
    publicClient.getBlockNumber(),
    publicClient.readContract({ address: multiVault, abi: MV, functionName: 'getBondingCurveConfig' }) as Promise<{ registry: `0x${string}` } | readonly [`0x${string}`, bigint]>,
  ])
  const registry = Array.isArray(curveConfig) ? curveConfig[0] : (curveConfig as { registry: `0x${string}` }).registry
  if (!registry) throw new Error('early trust: curve registry not read')
  return { blockNumber, registry }
}
