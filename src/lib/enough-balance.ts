/**
 * Etap 14j — is the wallet's balance enough for what it is about to sign? Asked before every
 * signature that carries value (Trust, Against, the seed atoms on /admin/setup; a redeem carries
 * none and is exempt). Seen on production: the dialog offered the signature to a wallet holding
 * 0.080 tTRUST for a total of 0.241001; the transaction would have failed and could have cost gas.
 *
 * What is needed = the total the contract asks (the FeeProxy's own answers, lib/attest-service.ts)
 * + a gas margin: the gas the signatures are sent with (the explicit budgets of lib/intuition.ts)
 * times the gas price THE CHAIN answers now. No amount of tTRUST is typed here.
 *
 * Fail closed: a balance or a gas price that was not read is `unread`, and nothing is offered to
 * sign. Pure, apart from `readGasPrice` and `readCheapestTrust`.
 */

import type { PublicClient } from 'viem'
import type { BalanceRead } from './attest-gate'
import { DEPOSIT_GAS, feeProxyDepositQuote, getContractMinimums } from './intuition'

/** The chain's gas price as read: in flight, failed, or read (wei per gas). */
export type GasPriceRead =
  | { status: 'loading' }
  | { status: 'unread' }
  | { status: 'read'; wei: bigint }

export type Enough =
  /** A read is still in flight, or there is no cost yet: nothing to say, nothing to sign. */
  | { status: 'waiting' }
  /** The balance or the gas price could not be read: nothing to sign. */
  | { status: 'unread' }
  | { status: 'enough'; haveWei: bigint; needWei: bigint }
  | { status: 'short'; haveWei: bigint; needWei: bigint }

/** The margin for gas: what the signatures may burn at the chain's price. */
export const gasMarginWei = (gasLimit: bigint, gasPriceWei: bigint): bigint => gasLimit * gasPriceWei

/**
 * The verdict. `cost` is null while the cost itself is not read (the dialog then has no button
 * to offer anyway). A failed read wins over one still in flight: the person is told at once.
 */
export function enoughFor(
  balance: BalanceRead,
  cost: { totalWei: bigint; gasLimit: bigint } | null,
  gasPrice: GasPriceRead,
): Enough {
  if (balance.status === 'unread' || gasPrice.status === 'unread') return { status: 'unread' }
  if (!cost || balance.status === 'loading' || gasPrice.status === 'loading') return { status: 'waiting' }
  const needWei = cost.totalWei + gasMarginWei(cost.gasLimit, gasPrice.wei)
  return { status: balance.wei < needWei ? 'short' : 'enough', haveWei: balance.wei, needWei }
}

/**
 * The gas price a wallet would be asked to cover: the chain's own fee estimate (`maxFeePerGas` on
 * an EIP-1559 chain, the gas price otherwise). Throws when the chain does not answer.
 */
export async function readGasPrice(publicClient: PublicClient): Promise<bigint> {
  try {
    const fees = await publicClient.estimateFeesPerGas()
    const price = fees.maxFeePerGas ?? fees.gasPrice
    if (typeof price === 'bigint') return price
  } catch {
    // a chain without EIP-1559 fees: its plain gas price below
  }
  return await publicClient.getGasPrice()
}

/**
 * The cheapest Trust there is: the contract's minimum deposit with the FeeProxy's fee on it (the
 * FeeProxy's own answer) plus the gas of one deposit at the chain's price. Under it a wallet can
 * say nothing: the You page and the wallet menu then say "Low on tTRUST". Throws on a failed read.
 */
export async function readCheapestTrust(publicClient: PublicClient): Promise<bigint> {
  const [{ minDepositWei }, gasPrice] = await Promise.all([getContractMinimums(publicClient), readGasPrice(publicClient)])
  const quote = await feeProxyDepositQuote(publicClient, minDepositWei)
  return quote.valueWei + gasMarginWei(DEPOSIT_GAS, gasPrice)
}

/** How long the cheapest Trust is kept (the fee and the minimums behind it are kept about as long). */
export const CHEAPEST_TRUST_TTL_MS = 60_000
const cheapestKept = new Map<number, { at: number; read: Promise<bigint> }>()

/** `readCheapestTrust`, one read per chain for a minute (the wallet menu and the You page ask together). A failed read is not kept. */
export function cheapestTrust(publicClient: PublicClient, now: number = Date.now()): Promise<bigint> {
  const chain = publicClient.chain?.id ?? 0
  const kept = cheapestKept.get(chain)
  if (kept && now - kept.at < CHEAPEST_TRUST_TTL_MS) return kept.read
  const read = readCheapestTrust(publicClient)
  cheapestKept.set(chain, { at: now, read })
  read.catch(() => { if (cheapestKept.get(chain)?.read === read) cheapestKept.delete(chain) })
  return read
}

/** Tests only. */
export const forgetCheapestTrust = () => cheapestKept.clear()
