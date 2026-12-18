/**
 * Intuition Protocol SDK Integration
 *
 * Real implementation using @0xintuition/sdk
 */

import {
  getAtomDetails,
  getTripleDetails,
  getMultiVaultAddressFromChainId,
  calculateAtomId as sdkCalculateAtomId,
} from '@0xintuition/sdk'
import { calculateBuy } from './bonding-curve'
import { type Abi, type PublicClient, type WalletClient, parseEther, stringToHex, type Hex } from 'viem'
import { intuitionTestnet, MultiVaultAbi } from '@0xintuition/protocol'
import { APP_CONFIG } from './app-config'
import { fetchAllRows, SERVER_ROW_CAP } from './gql-pager'
import { fetchVaultPositions, vaultStakeStats } from './vault-positions'
import { saveRegistration } from './registrant-store'
import {
  TRIPLE_SUBJECT_OR_STR,
  TRIPLE_OBJECT_OR_STR,
} from './gql-filters'
import { type AgentCardData, serializeAgentCard } from './agent-card'
import { INTUITION_HUB_URL } from './intuition-links'
import { DEFAULT_CURVE_ID } from './curves'

/**
 * Gas budgets for the two FeeProxy writes a Trust position uses, from measured use on testnet
 * 13579 (Etap 10a; simulated at block 9,585,461 and checked against real receipts):
 *   deposit       — curve 1: 252,944–289,741 used (real); curve 2: 452,128 for a wallet's first
 *                   deposit into a term's empty curve-2 vault, 291,484 for a later one.
 *   createTriples — curve 1: 667,383–740,038 used (real); curve 2: 857,602.
 * One budget per operation, about 1.5× the largest measurement. The earlier budgets (200,000 and
 * 300,000) were below what these calls use; they went through only because the wallets that sent
 * them estimated gas themselves.
 */
export const DEPOSIT_GAS = 700_000n
export const CREATE_TRIPLE_GAS = 1_300_000n
/** Gas for one `createAtoms` of a registry or agent atom (the budget every such call has used). */
export const CREATE_ATOM_GAS = 300_000n
/**
 * Gas for creating an item's atom (Etap 10b): a Thing named by its `ipfs://` URI, no deposit.
 * 410,952 used in simulation on testnet 13579, block 9,593,273 (scripts/simulate-first-statement.ts).
 */
export const ITEM_ATOM_GAS = 700_000n
/** Gas for the one-time `approve` of the FeeProxy on the MultiVault. */
export const FEE_PROXY_APPROVAL_GAS = 100_000n

// ============================================================================
// Fee Proxy
// ============================================================================

/**
 * IntuitionFeeProxy deployed on Intuition Testnet.
 * Routes deposits through the proxy which collects platform fees atomically.
 */
export const FEE_PROXY_ADDRESS = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41' as const

const debugLog = (...args: unknown[]) => {
  if (process.env.NODE_ENV === 'development') console.log(...args)
}

// "related to" predicate — canonical Intuition ontology atom (testnet).
// Used to link a forge project's public name atom → private metadata atom.
// Queried from testnet: atoms(where:{label:{_eq:"related to"}}){term_id}
const RELATED_TO_TERM_ID = '0xb76e0b67f4a7477cbdada8179bcdb8444f27684a4cdaf95e34a3109af305d157' as `0x${string}`

// ============================================================================
// MultiVault Approval for FeeProxy
// ============================================================================

/**
 * MultiVault requires users to approve FeeProxy for DEPOSIT operations before
 * any FeeProxy-routed deposit/createAtoms/createTriples call.
 *
 * ApprovalTypes enum: NONE=0, DEPOSIT=1, REDEMPTION=2, BOTH=3
 *
 * We cache the approval in localStorage per wallet address so the user only
 * needs to sign once per browser/device.
 */
const LS_KEY_FEE_PROXY_APPROVED = 'agentscore_feeproxy_approved'

/** Read-only: has this wallet already cached a FeeProxy DEPOSIT approval? */
export function isFeeProxyApproved(userAddress: string): boolean {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(`${LS_KEY_FEE_PROXY_APPROVED}_${userAddress.toLowerCase()}`) === '1'
}

function cacheFeeProxyApproved(userAddress: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(`${LS_KEY_FEE_PROXY_APPROVED}_${userAddress.toLowerCase()}`, '1')
  }
}

/**
 * Ensure user has approved FeeProxy for DEPOSIT on MultiVault.
 * Idempotent: no-op if already approved (cached in localStorage).
 * Must be called before any FeeProxy operation that involves deposits.
 */
export async function ensureFeeProxyApproved(
  config: WriteConfig,
  onProgress?: (msg: string) => void,
): Promise<void> {
  const account = config.walletClient.account
  if (!account) throw new Error('Wallet account not available. Please reconnect your wallet.')

  const address = account.address
  if (isFeeProxyApproved(address)) return

  onProgress?.('Approving FeeProxy (one-time setup)…')
  const hash = await config.walletClient.writeContract({
    address: config.address, // MultiVault
    abi: MultiVaultAbi,
    functionName: 'approve',
    args: [FEE_PROXY_ADDRESS, 1], // 1 = DEPOSIT approval
    account,
    chain: config.walletClient.chain ?? intuitionTestnet,
    gas: FEE_PROXY_APPROVAL_GAS, // explicit gas limit — testnet eth_estimateGas sometimes fails
  })

  onProgress?.('Waiting for approval confirmation…')
  await config.publicClient.waitForTransactionReceipt({ hash })
  cacheFeeProxyApproved(address)
}

/**
 * The FeeProxy's fee could not be read. There is no fallback (Etap 9b, REPO_MAP §7 rule 5): a
 * deposit is never computed from a guessed fee, and a screen never shows one.
 */
export class FeeReadError extends Error {
  constructor(public readonly reason: unknown) {
    super('Could not read the FeeProxy fee from the contract.')
    this.name = 'FeeReadError'
  }
}

/**
 * A complete read is kept for a minute, so the fee the dialog shows is the fee the write sends,
 * and a change the fee admin makes on-chain shows within a minute — no code change. A failed read
 * is never kept.
 */
export const FEE_CONFIG_TTL_MS = 60_000
let _feeConfigCache: { value: { fixedFee: bigint; bps: bigint }; readAt: number } | null = null

/** Tests only: forget the last read. */
export function resetFeeConfigCacheForTests(): void {
  _feeConfigCache = null
}

/**
 * Read the fee from the FeeProxy contract: { fixedFee (wei), bps } where bps is base 10000
 * (250 = 2.5%). Throws FeeReadError when the contract can't be read — never a guessed value.
 */
export async function getFeeConfig(publicClient: PublicClient): Promise<{ fixedFee: bigint; bps: bigint }> {
  if (_feeConfigCache && Date.now() - _feeConfigCache.readAt < FEE_CONFIG_TTL_MS) return _feeConfigCache.value
  try {
    const [fixedFee, bps] = await Promise.all([
      publicClient.readContract({ address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'depositFixedFee' }) as Promise<bigint>,
      publicClient.readContract({ address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'depositPercentageFee' }) as Promise<bigint>,
    ])
    if (typeof fixedFee !== 'bigint' || typeof bps !== 'bigint') throw new Error('unexpected fee values')
    _feeConfigCache = { value: { fixedFee, bps }, readAt: Date.now() }
    return _feeConfigCache.value
  } catch (err) {
    console.warn('[getFeeConfig] the fee could not be read:', err)
    throw new FeeReadError(err)
  }
}

/**
 * What the MultiVault asks for today (Etap 14g): the smallest deposit it takes, and what creating an
 * atom and a triple cost. Settings of the contract, changed by its admin with no notice (testnet,
 * 2026-12-15 23:42 UTC: 0.001 -> 0.01, and 0.001 -> 0.1 for each creation). They are READ, at the
 * time of use, and never written in this repository as a number.
 */
export interface ContractMinimums {
  /** `generalConfig().minDeposit`: a deposit under it is refused (MultiVault_DepositBelowMinimumDeposit). */
  minDepositWei: bigint
  /** `getAtomCost()`: what creating one atom costs, before the FeeProxy's fee. */
  atomCostWei: bigint
  /** `getTripleCost()`: what creating one triple (a statement) costs, before the FeeProxy's fee. */
  tripleCostWei: bigint
  /** When this was read (ms since epoch). */
  readAt: number
}

/** The contract's minimums could not be read. There is no fallback: no number, no signature. */
export class MinimumsReadError extends Error {
  constructor(public readonly reason: unknown) {
    super('Could not read the minimum deposit and the creation costs from the contract.')
    this.name = 'MinimumsReadError'
  }
}

/** Kept as long as the fee is, for the same reason: what the dialog shows is what the write sends. */
export const MINIMUMS_TTL_MS = FEE_CONFIG_TTL_MS
const _minimumsCache = new Map<number, ContractMinimums>()

/** Tests only: forget the last read. */
export function resetContractMinimumsCacheForTests(): void {
  _minimumsCache.clear()
}

const GeneralConfigAbi = [{
  name: 'generalConfig', type: 'function', stateMutability: 'view', inputs: [],
  outputs: [
    { name: 'admin', type: 'address' }, { name: 'protocolMultisig', type: 'address' },
    { name: 'feeDenominator', type: 'uint256' }, { name: 'trustBonding', type: 'address' },
    { name: 'minDeposit', type: 'uint256' }, { name: 'minShare', type: 'uint256' },
    { name: 'atomDataMaxLength', type: 'uint256' }, { name: 'feeThreshold', type: 'uint256' },
  ],
}] as const

/**
 * Read the minimum deposit (MultiVault) and both creation costs (through the FeeProxy, as every
 * write reads them). A complete read is kept for a minute per chain; a failed read is never kept
 * and throws MinimumsReadError: never a guessed value.
 */
export async function getContractMinimums(publicClient: PublicClient): Promise<ContractMinimums> {
  const chainId = publicClient.chain?.id ?? 0
  const kept = _minimumsCache.get(chainId)
  if (kept && Date.now() - kept.readAt < MINIMUMS_TTL_MS) return kept
  try {
    const [general, atomCostWei, tripleCostWei] = await Promise.all([
      publicClient.readContract({ address: getMultiVaultAddress(publicClient.chain?.id), abi: GeneralConfigAbi, functionName: 'generalConfig' }) as Promise<readonly unknown[]>,
      publicClient.readContract({ address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getAtomCost' }) as Promise<bigint>,
      publicClient.readContract({ address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getTripleCost' }) as Promise<bigint>,
    ])
    const minDepositWei = general?.[4]
    if (typeof minDepositWei !== 'bigint' || typeof atomCostWei !== 'bigint' || typeof tripleCostWei !== 'bigint') throw new Error('unexpected values')
    if (minDepositWei <= 0n) throw new Error('unexpected minimum deposit')
    const value: ContractMinimums = { minDepositWei, atomCostWei, tripleCostWei, readAt: Date.now() }
    _minimumsCache.set(chainId, value)
    return value
  } catch (err) {
    console.warn('[getContractMinimums] the contract could not be read:', err)
    throw new MinimumsReadError(err)
  }
}

/**
 * The smallest deposit the contract takes now: what goes on an atom or a triple this app creates
 * when the caller names no amount (the registrant's own position). Read, never a constant.
 */
export async function smallestDeposit(publicClient: PublicClient): Promise<bigint> {
  return (await getContractMinimums(publicClient)).minDepositWei
}

/**
 * The fee on a DEPOSIT, for a line on a screen: the FeeProxy charges its percentage on what is
 * deposited and its fixed fee per deposit, never on a creation cost (Etap 14i). What a transaction
 * carries is never this sum: it is the contract's answer (`feeProxyDepositQuote` / `feeProxyCreationQuote`).
 */
export function getFeeBreakdown(
  depositAmount: bigint,
  fees: { fixedFee: bigint; bps: bigint }
): { depositAmount: bigint; fixedFee: bigint; percentageFee: bigint; totalCost: bigint } {
  const percentageFee = (depositAmount * fees.bps) / 10000n
  return {
    depositAmount,
    fixedFee: fees.fixedFee,
    percentageFee,
    totalCost: depositAmount + percentageFee + fees.fixedFee,
  }
}

/** FeeProxy ABI — all write and fee-reading functions */
const FeeProxyAbi = [
  {
    name: 'createAtoms',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'receiver', type: 'address' },
      { name: 'data', type: 'bytes[]' },
      { name: 'assets', type: 'uint256[]' },
      { name: 'curveId', type: 'uint256' },
    ],
    outputs: [{ name: 'atomIds', type: 'bytes32[]' }],
  },
  {
    name: 'createTriples',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'receiver', type: 'address' },
      { name: 'subjectIds', type: 'bytes32[]' },
      { name: 'predicateIds', type: 'bytes32[]' },
      { name: 'objectIds', type: 'bytes32[]' },
      { name: 'assets', type: 'uint256[]' },
      { name: 'curveId', type: 'uint256' },
    ],
    outputs: [{ name: 'tripleIds', type: 'bytes32[]' }],
  },
  {
    name: 'deposit',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'receiver', type: 'address' },
      { name: 'termId', type: 'bytes32' },
      { name: 'curveId', type: 'uint256' },
      { name: 'minShares', type: 'uint256' },
    ],
    outputs: [{ name: 'shares', type: 'uint256' }],
  },
  {
    name: 'depositFixedFee',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'depositPercentageFee',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'getAtomCost',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'getTripleCost',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'getTotalCreationCost',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'depositCount', type: 'uint256' },
      { name: 'totalDeposit', type: 'uint256' },
      { name: 'multiVaultCost', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'getTotalDepositCost',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'depositAmount', type: 'uint256' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'calculateAtomId',
    type: 'function',
    stateMutability: 'pure',
    inputs: [{ name: 'data', type: 'bytes' }],
    outputs: [{ name: '', type: 'bytes32' }],
  },
] as const

/**
 * What a FeeProxy transaction must carry is the FeeProxy's own answer, read when it is used (Etap 14i).
 *
 * Until Etap 14i the app worked the value out itself and added the percentage to the creation cost
 * as well as to the deposit. The contract charges its fee on deposits only
 * (`fee = fixedFee × deposits that are not zero + total deposited × bps / 10000`), forwards exactly
 * what the MultiVault needs and keeps whatever else arrived: the difference stayed in the proxy.
 * Nothing here computes a value any more: no formula of ours can drift from the contract's.
 *
 * A read that fails is a `FeeReadError`: no transaction is offered with a guessed value.
 */

/** One creation call's numbers: what the MultiVault needs, the proxy's fee, and the value to send. */
export interface FeeProxyQuote {
  /** Creation cost × items + everything deposited: what the proxy forwards to the MultiVault. */
  multiVaultWei: bigint
  /** The proxy's fee: `valueWei - multiVaultWei`. */
  feeWei: bigint
  /** The contract's answer: what the transaction must carry. */
  valueWei: bigint
}

/**
 * `createAtoms` / `createTriples` with these deposits (one per item; zero = nothing deposited on it):
 * the FeeProxy's `getTotalCreationCost(deposits that are not zero, total deposited, cost × items + total)`.
 * `costPerItemWei` is the contract's `getAtomCost` / `getTripleCost`.
 */
export async function feeProxyCreationQuote(
  publicClient: PublicClient,
  costPerItemWei: bigint,
  deposits: readonly bigint[],
): Promise<FeeProxyQuote> {
  const totalDeposit = deposits.reduce((a, b) => a + b, 0n)
  const depositCount = BigInt(deposits.filter((d) => d > 0n).length)
  const multiVaultWei = costPerItemWei * BigInt(deposits.length) + totalDeposit
  try {
    const valueWei = await publicClient.readContract({
      address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getTotalCreationCost', args: [depositCount, totalDeposit, multiVaultWei],
    }) as bigint
    if (typeof valueWei !== 'bigint' || valueWei < multiVaultWei) throw new Error('unexpected creation cost')
    return { multiVaultWei, feeWei: valueWei - multiVaultWei, valueWei }
  } catch (err) {
    console.warn('[feeProxyCreationQuote] the cost could not be read:', err)
    throw new FeeReadError(err)
  }
}

/** A `deposit` of `amountWei` through the FeeProxy: its `getTotalDepositCost(amount)`. */
export async function feeProxyDepositQuote(publicClient: PublicClient, amountWei: bigint): Promise<FeeProxyQuote> {
  try {
    const valueWei = await publicClient.readContract({
      address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getTotalDepositCost', args: [amountWei],
    }) as bigint
    if (typeof valueWei !== 'bigint' || valueWei < amountWei) throw new Error('unexpected deposit cost')
    return { multiVaultWei: amountWei, feeWei: valueWei - amountWei, valueWei }
  } catch (err) {
    console.warn('[feeProxyDepositQuote] the cost could not be read:', err)
    throw new FeeReadError(err)
  }
}

/**
 * A quote's fee in the two parts the dialogs print: the percentage is the contract's own rule on what
 * is deposited, and the fixed part is the rest of the contract's answer (never a second formula).
 */
export function feePartsOf(quote: FeeProxyQuote, depositedWei: bigint, fees: { bps: bigint }): { fixedFee: bigint; percentageFee: bigint } {
  const byRule = (depositedWei * fees.bps) / 10000n
  const percentageFee = byRule < quote.feeWei ? byRule : quote.feeWei
  return { fixedFee: quote.feeWei - percentageFee, percentageFee }
}

function assertTransactionSucceeded(
  receipt: { status: string },
  label: string,
): void {
  if (receipt.status === 'reverted') {
    throw new Error(`${label} transaction reverted on-chain`)
  }
}

/**
 * Internal helper: create a single Atom via FeeProxy (full model).
 * All write operations route through FeeProxy.
 * Returns { termId, transactionHash, state: { termId } }
 */
async function createAtomViaProxy(
  config: WriteConfig,
  atomText: string,
  depositAmount: bigint,
  gas: bigint = CREATE_ATOM_GAS,
): Promise<{ termId: `0x${string}`; transactionHash: `0x${string}`; state: { termId: `0x${string}` } }> {
  await ensureFeeProxyApproved(config)

  const recipientAddress = config.walletClient.account?.address
  if (!recipientAddress) throw new Error('No account address available')

  // Encode atom text as UTF-8 bytes for FeeProxy
  const atomData = stringToHex(atomText)

  // Pre-compute termId using SDK (correct salt + double keccak256)
  const termId = sdkCalculateAtomId(atomData as Hex) as `0x${string}`

  // The contract's atom cost, read now: the FeeProxy forwards it and the deposit to the MultiVault.
  const atomCost = await config.publicClient.readContract({
    address: FEE_PROXY_ADDRESS,
    abi: FeeProxyAbi,
    functionName: 'getAtomCost',
  }) as bigint

  // What the transaction carries is the FeeProxy's own answer for this atom and this deposit.
  const totalValue = (await feeProxyCreationQuote(config.publicClient, atomCost, [depositAmount])).valueWei

  debugLog('createAtom value:', { atomCost: atomCost.toString(), depositAmount: depositAmount.toString(), totalValue: totalValue.toString() })

  const hash = await config.walletClient.writeContract({
    address: FEE_PROXY_ADDRESS,
    abi: FeeProxyAbi,
    functionName: 'createAtoms',
    args: [recipientAddress, [atomData], [depositAmount], 1n],
    value: totalValue,
    account: config.walletClient.account!,
    chain: config.walletClient.chain ?? intuitionTestnet,
    gas,
  })

  await config.publicClient.waitForTransactionReceipt({ hash })
  return { termId, transactionHash: hash, state: { termId } }
}

/**
 * Create the atom of an item named by its address (Etap 10b) via FeeProxy: the atom's data are the
 * `ipfs://` URI the recipe derives from the address (lib/item-address.ts), and nothing is deposited
 * on the item's own vault — the person's amount goes on the trust triple, in the next transaction.
 */
export async function createItemAtom(config: WriteConfig, atomUri: string) {
  return await createAtomViaProxy(config, atomUri, 0n, ITEM_ATOM_GAS)
}

/**
 * Etap 14h — creating several items' atoms with NOTHING deposited on any of them (option B of
 * docs/CREATION_COST.md: the owner puts the seed tools on Intuition ahead of time, so the first
 * person pays for the statement only).
 *
 * What it costs is the FeeProxy's own answer: `getTotalCreationCost(0, 0, atomCost × n)`. With no
 * deposit there is no fee, so nothing above the contract's creation cost is sent (measured
 * 2026-12-16: the call takes exactly that value and reverts one wei under it). A failed read
 * throws: never a guessed total.
 */
export async function undepositedAtomsCost(publicClient: PublicClient, count: number): Promise<{ atomCostWei: bigint; totalWei: bigint }> {
  if (!Number.isInteger(count) || count < 1) throw new Error('No atoms to create')
  const atomCostWei = await publicClient.readContract({ address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getAtomCost' }) as bigint
  const totalWei = await publicClient.readContract({
    address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getTotalCreationCost', args: [0n, 0n, atomCostWei * BigInt(count)],
  }) as bigint
  return { atomCostWei, totalWei }
}

/** The one call that creates them: every deposit is zero, the receiver is the signer. For a simulation and for the write. */
export function undepositedAtomsCall(receiver: `0x${string}`, atomUris: readonly string[], totalWei: bigint) {
  return {
    to: FEE_PROXY_ADDRESS as `0x${string}`,
    abi: FeeProxyAbi as Abi,
    fn: 'createAtoms',
    args: [receiver, atomUris.map((u) => stringToHex(u)), atomUris.map(() => 0n), 1n] as const,
    value: totalWei,
  }
}

/** Gas for creating `count` atoms in one transaction (measured: 463k for one, about 253k for each further one). */
export const undepositedAtomsGas = (count: number): bigint => ITEM_ATOM_GAS * BigInt(Math.max(1, count))

/**
 * Create the atoms (one transaction, one signature). No approval is needed: nothing is deposited
 * for anyone. `totalWei` is the value the page simulated and showed; it is sent as it is.
 */
export async function createUndepositedItemAtoms(config: WriteConfig, atomUris: readonly string[], totalWei: bigint): Promise<`0x${string}`> {
  const account = config.walletClient.account
  if (!account) throw new Error('Wallet account not available. Please reconnect your wallet.')
  if (atomUris.length === 0) throw new Error('No atoms to create')
  const call = undepositedAtomsCall(account.address, atomUris, totalWei)
  const hash = await config.walletClient.writeContract({
    address: FEE_PROXY_ADDRESS,
    abi: FeeProxyAbi,
    functionName: 'createAtoms',
    args: call.args as unknown as [`0x${string}`, `0x${string}`[], bigint[], bigint],
    value: totalWei,
    account,
    chain: config.walletClient.chain ?? intuitionTestnet,
    gas: undepositedAtomsGas(atomUris.length),
  })
  const receipt = await config.publicClient.waitForTransactionReceipt({ hash })
  assertTransactionSucceeded(receipt, 'createAtoms')
  return hash
}

/**
 * Etap 14k — one atom created straight on the MultiVault with NOTHING deposited, for a network that
 * has no FeeProxy: Intuition mainnet (the FeeProxy at `FEE_PROXY_ADDRESS` is a testnet contract; its
 * address holds no code on chain 1155, read 2026-12-18). Only /admin/predicates uses it, and only
 * the owner's wallet signs it. On testnet every create still goes through the FeeProxy.
 *
 * The MultiVault's `createAtoms(data[], assets[])` takes, per atom, at least its own `getAtomCost`:
 * with exactly that amount nothing is left to deposit and the creator holds no shares (simulated on
 * both networks; one wei less reverts with `MultiVault_InsufficientAssets`). `atomCostWei` is the
 * contract's answer, read by the page when it simulated; it is the value sent, as it is.
 */
export function directAtomCall(multiVault: `0x${string}`, data: string, atomCostWei: bigint) {
  return {
    to: multiVault,
    abi: MultiVaultAbi as Abi,
    fn: 'createAtoms',
    args: [[stringToHex(data)], [atomCostWei]] as const,
    value: atomCostWei,
  }
}

/** The contract's creation cost of one atom, from the MultiVault itself (no FeeProxy on this network). Throws on a failed read. */
export async function directAtomCost(publicClient: PublicClient): Promise<bigint> {
  const cost = await publicClient.readContract({ address: getMultiVaultAddress(publicClient.chain?.id), abi: MultiVaultAbi, functionName: 'getAtomCost' }) as bigint
  if (typeof cost !== 'bigint' || cost <= 0n) throw new Error('unexpected atom cost')
  return cost
}

/**
 * Send it: one transaction, one signature, explicit gas. Refuses unless the wallet and the reading
 * client are on the same chain, and the wallet itself answers that chain id when asked now.
 */
export async function createUndepositedAtomDirect(config: WriteConfig, data: string, atomCostWei: bigint): Promise<`0x${string}`> {
  const account = config.walletClient.account
  if (!account) throw new Error('Wallet account not available. Please reconnect your wallet.')
  const chain = config.publicClient.chain
  if (!chain || config.walletClient.chain?.id !== chain.id) throw new Error('The wallet is on another network.')
  if (await config.walletClient.getChainId() !== chain.id) throw new Error('The wallet is on another network.')
  const call = directAtomCall(config.address, data, atomCostWei)
  const hash = await config.walletClient.writeContract({
    address: config.address,
    abi: MultiVaultAbi,
    functionName: 'createAtoms',
    args: call.args as unknown as [`0x${string}`[], bigint[]],
    value: atomCostWei,
    account,
    chain,
    gas: ITEM_ATOM_GAS,
  })
  const receipt = await config.publicClient.waitForTransactionReceipt({ hash })
  assertTransactionSucceeded(receipt, 'createAtoms')
  return hash
}

// ============================================================================
// GraphQL API
// ============================================================================

const INTUITION_GRAPHQL_URL = APP_CONFIG.GRAPHQL_URL

// Our ceiling on one agent's subject triples (reported by the pager, never a silent first 100).
const AGENT_SUBJECT_TRIPLES_MAX = 5_000

// ============================================================================
// Public read-only GraphQL helpers
// ============================================================================

/**
 * Search for an atom by exact label match (read-only, no wallet required).
 * Returns null if not found or on network error.
 * Used by findOrCreateAtom logic to avoid duplicate atoms on mainnet.
 */
export async function findAtomByLabel(
  label: string
): Promise<{ id: string; label: string } | null> {
  if (!INTUITION_GRAPHQL_URL) return null
  try {
    const res = await fetch(INTUITION_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `
          query FindAtomByLabel($label: String!) {
            atoms(where: { label: { _eq: $label } }, limit: 1) {
              term_id
              label
            }
          }
        `,
        variables: { label },
      }),
    })
    const data = await res.json()
    const atom = data?.data?.atoms?.[0]
    if (!atom) return null
    return { id: atom.term_id as string, label: atom.label as string }
  } catch (err) {
    console.warn(`[findAtomByLabel] Query failed for "${label}":`, err)
    return null
  }
}

/**
 * Fetch skill triples for an agent.
 * Fetches ALL subject triples, returns predicate label for each.
 * Filtering to skill-only predicates is done in calculateSkillBreakdown().
 * Read-only, no wallet required.
 */
export async function fetchAgentSkillTriples(agentTermId: string): Promise<Array<{
  id: string
  predicate: { label: string }
  object: { id: string; label: string }
  vault: { totalShares: string; currentSharePrice: string; positionCount: number }
  counterVault: { totalShares: string; currentSharePrice: string; positionCount: number }
}>> {
  if (!INTUITION_GRAPHQL_URL) return []
  try {
    // Step 1: Fetch ALL subject triples — filter by predicate done in JS
    // (avoids assuming predicate label casing/spelling on-chain)
    // Paged to the aggregate count (was `limit: 100`, no count — a silent first 100).
    const triplePage = await fetchAllRows<{
      term_id: string
      counter_term_id: string
      predicate: { term_id: string; label: string }
      object: { term_id: string; label: string }
    }>({
      query: `
        query GetAgentAllTriples($agentId: String!, $limit: Int!, $offset: Int!) {
          triples(
            where: { subject_id: { _eq: $agentId } }
            order_by: { term_id: asc }
            limit: $limit
            offset: $offset
          ) {
            term_id
            counter_term_id
            predicate { term_id label }
            object { term_id label }
          }
        }
      `,
      field: 'triples',
      countQuery: `
        query GetAgentAllTriplesCount($agentId: String!) {
          triples_aggregate(where: { subject_id: { _eq: $agentId } }) { aggregate { count } }
        }
      `,
      countField: 'triples_aggregate',
      variables: { agentId: agentTermId },
      pageSize: SERVER_ROW_CAP.triples,
      maxRows: AGENT_SUBJECT_TRIPLES_MAX,
    })
    if (triplePage.truncated !== false) throw new Error('agent triples not read to the end')
    const triples = triplePage.rows

    // DEBUG: log all predicate labels so we can see what's on-chain
    debugLog(`[fetchAgentSkillTriples] agent=${agentTermId} — ${triples.length} triples total:`)
    triples.forEach(t =>
      debugLog(`  predicate="${t.predicate?.label}" object="${t.object?.label}"`)
    )

    if (triples.length === 0) return []

    // Step 2: Collect all vault term IDs (for + against per triple)
    const vaultIds: string[] = []
    for (const t of triples) {
      vaultIds.push(t.term_id)
      if (t.counter_term_id) vaultIds.push(t.counter_term_id)
    }

    // Step 3: Batch-fetch positions for all vaults (paged — one request stopped at 100)
    const positions = await fetchVaultPositions(vaultIds)

    // Step 4: shares per vault, and stakers per vault through the one live rule (a 0-share
    // row after a full redeem is not a staker — lib/live-position.ts).
    const vaultStats = vaultStakeStats(positions)

    // Step 5: Build enriched result
    return triples.map(t => {
      const forVault = vaultStats(t.term_id)
      const againstVault = t.counter_term_id ? vaultStats(t.counter_term_id) : { totalShares: 0n, count: 0 }

      return {
        id: t.term_id,
        predicate: { label: t.predicate?.label || '' },
        object: { id: t.object?.term_id || '', label: t.object?.label || 'Unknown' },
        vault: {
          totalShares: forVault.totalShares.toString(),
          currentSharePrice: '0',
          positionCount: forVault.count,
        },
        counterVault: {
          totalShares: againstVault.totalShares.toString(),
          currentSharePrice: '0',
          positionCount: againstVault.count,
        },
      }
    })
  } catch (err) {
    // A failed read is not "no skills": rethrow, so the modal keeps its unknown state and the
    // REST detail answers 500 instead of 200 with the skill breakdown (and score) silently gone.
    console.warn('[fetchAgentSkillTriples] Failed:', err)
    throw err
  }
}

// ============================================================================
// Types
// ============================================================================

export interface AgentMetadata {
  name: string
  description: string
  category: string
  website?: string
  github?: string
  twitter?: string
  image?: string
  tags?: string[]
}

export interface WriteConfig {
  walletClient: WalletClient
  publicClient: PublicClient
  address: `0x${string}` // MultiVault address
}

export interface ReadConfig {
  publicClient: PublicClient
  address: `0x${string}` // MultiVault address
}

// ============================================================================
// Config Helpers
// ============================================================================

/**
 * Get MultiVault contract address for current chain
 */
export function getMultiVaultAddress(chainId: number = intuitionTestnet.id): `0x${string}` {
  return getMultiVaultAddressFromChainId(chainId)
}

/**
 * Create WriteConfig from clients
 */
export function createWriteConfig(
  walletClient: WalletClient,
  publicClient: PublicClient
): WriteConfig {
  const chainId = publicClient.chain?.id || intuitionTestnet.id
  return {
    walletClient,
    publicClient,
    address: getMultiVaultAddress(chainId),
  }
}

/**
 * Create ReadConfig from client
 */
export function createReadConfig(publicClient: PublicClient): ReadConfig {
  const chainId = publicClient.chain?.id || intuitionTestnet.id
  return {
    publicClient,
    address: getMultiVaultAddress(chainId),
  }
}

// ============================================================================
// Atom Creation
// ============================================================================

/**
 * Create simple text Atom via FeeProxy.
 */
export async function createSimpleAtom(
  config: WriteConfig,
  text: string,
  initialDeposit?: bigint
) {
  return await createAtomViaProxy(config, text, initialDeposit ?? await smallestDeposit(config.publicClient))
}

/**
 * Create Atom from Ethereum account via FeeProxy.
 * Atom data = lowercased address as UTF-8 bytes (Intuition URI format).
 */
export async function createAccountAtom(
  config: WriteConfig,
  address: `0x${string}`,
  initialDeposit?: bigint
) {
  return await createAtomViaProxy(config, address.toLowerCase(), initialDeposit ?? await smallestDeposit(config.publicClient))
}

/**
 * Create Agent Atom with full metadata via FeeProxy.
 * Platform fee applies (collected on registration).
 *
 * Atom payload = schema.org Thing JSON (name + description + image only).
 * Endpoints, source, and social go as separate triples via registerAgentBatch().
 *
 * @param initialDeposit — optional; defaults to the smallest deposit the contract takes (read). Pass more to auto-stake.
 */
export async function createAgentAtom(
  config: WriteConfig,
  cardData: AgentCardData,
  initialDeposit?: bigint
) {
  const atomText = serializeAgentCard({ name: cardData.name, description: cardData.description, image: cardData.image })
  const deposit = initialDeposit ?? await smallestDeposit(config.publicClient)
  const result = await createAtomViaProxy(config, atomText, deposit)
  const userAddress = config.walletClient.account?.address
  if (userAddress) saveRegistration(result.termId, userAddress, 'agent')
  // Tag entity type: [agent] [is] [AI Agent] — used for semantic filtering
  tagAgentType(config, result.termId)
  return result
}

/**
 * Link a skill to an agent via an on-chain triple:
 *   [agentTermId] [hasAgentSkill] [skillAtom]
 *
 * Creates skill atom and predicate if they don't exist yet.
 * Also tags the skill atom as [skill][is][Agent Skill] so it appears
 * in the Skills tab (same as registering via RegisterSkillForm).
 * Call this once per skill after createAgentAtom().
 *
 * NOTE: For new registrations prefer registerAgentBatch() which does
 * everything in 2 txs instead of N per skill.
 */
export async function linkSkillToAgent(
  config: WriteConfig,
  agentTermId: `0x${string}`,
  skillName: string,
  onProgress?: (step: string) => void,
): Promise<void> {
  const skillTermId     = await findOrCreateAtom(config, skillName, onProgress)
  const predicateTermId = await findOrCreateAtom(config, 'hasAgentSkill', onProgress)
  await createTriple(config, agentTermId, predicateTermId, skillTermId, await smallestDeposit(config.publicClient))
  // Tag as Agent Skill type so it appears in the Skills tab
  await tagSkillType(config, skillTermId)
}

// ────────────────────────────────────────────────────────────────────────────
// Batch Registration — 2 txs total regardless of skill count
// ────────────────────────────────────────────────────────────────────────────

/**
 * Register an agent + all skills in exactly 2 on-chain transactions:
 *
 *   Tx 1 — createAtoms([agentAtom, ...newSkillAtoms])
 *   Tx 2 — createTriples([agent-is-AIAgent, agent-hasSkill-s1..N, s1..N-is-AgentSkill])
 *
 * Atoms that already exist on-chain are detected via isTermCreated() reads
 * (parallel, no txs) and excluded from the batch.
 * Predicates ('is', 'hasAgentSkill', 'AI Agent', 'Agent Skill') are shared
 * across all agents and are usually pre-existing after the first registration.
 *
 * @param initialDeposit — optional extra stake on the agent atom (default: the contract's minimum deposit, read)
 * @param onProgress — optional callback for loading UI updates
 */
export async function registerAgentBatch(
  config: WriteConfig,
  cardData: AgentCardData,
  skills: string[],
  initialDeposit?: bigint,
  onProgress?: (step: string) => void,
): Promise<{ termId: `0x${string}`; transactionHash: `0x${string}` }> {
  await ensureFeeProxyApproved(config, onProgress)

  const smallest = await smallestDeposit(config.publicClient)
  const deposit = initialDeposit ?? smallest
  const mvAddress = getMultiVaultAddress(config.publicClient.chain?.id)

  // ── Step 1: Pre-compute all termIds (pure, no tx) ─────────────────────────
  // Agent atom payload = schema.org Thing JSON (name + description + image only).
  // termId = hash of bytes payload — must be identical to what is sent on-chain.
  const agentPayload = serializeAgentCard({
    name: cardData.name,
    description: cardData.description,
    image: cardData.image,
  })

  // Shared semantic atoms (usually exist after first registration)
  const SHARED = ['is', 'AI Agent', 'hasAgentSkill', 'Agent Skill'] as const

  // Collect metadata predicate + value pairs for endpoints/source/social triples.
  // These become separate atoms + triples so the main agent atom stays schema.org clean.
  const metadataFields: Array<{ predicate: string; value: string }> = []
  const { endpoints, source, social } = cardData
  if (endpoints?.api)      metadataFields.push({ predicate: 'hasApiEndpoint', value: endpoints.api })
  if (endpoints?.mcp)      metadataFields.push({ predicate: 'hasMcpEndpoint', value: endpoints.mcp })
  if (endpoints?.a2aCard)  metadataFields.push({ predicate: 'hasA2aCard',     value: endpoints.a2aCard })
  if (endpoints?.website)  metadataFields.push({ predicate: 'hasWebsite',     value: endpoints.website })
  if (endpoints?.docs)     metadataFields.push({ predicate: 'hasDocs',        value: endpoints.docs })
  if (source?.github)      metadataFields.push({ predicate: 'hasGithub',      value: source.github })
  if (source?.version)     metadataFields.push({ predicate: 'hasVersion',     value: source.version })
  if (source?.license)     metadataFields.push({ predicate: 'hasLicense',     value: source.license })
  if (source?.framework)   metadataFields.push({ predicate: 'hasFramework',   value: source.framework })
  if (social?.twitter)     metadataFields.push({ predicate: 'hasTwitter',     value: social.twitter })
  if (social?.discord)     metadataFields.push({ predicate: 'hasDiscord',     value: social.discord })
  if (social?.telegram)    metadataFields.push({ predicate: 'hasTelegram',    value: social.telegram })

  // Build deduplicated label list: agent payload + shared + skills + metadata atoms
  const extraLabels = new Set<string>()
  for (const { predicate, value } of metadataFields) {
    extraLabels.add(predicate)
    extraLabels.add(value)
  }

  const allLabels: string[] = [agentPayload, ...SHARED, ...skills, ...Array.from(extraLabels)]

  const termIds = allLabels.map(label =>
    sdkCalculateAtomId(stringToHex(label) as Hex) as `0x${string}`
  )

  // ── Step 2: Check existence in parallel (read calls, no tx) ───────────────
  onProgress?.('Checking on-chain state…')
  const existsArr = await Promise.all(
    termIds.map(id =>
      (config.publicClient.readContract({
        address: mvAddress,
        abi: MultiVaultAbi,
        functionName: 'isTermCreated',
        args: [id],
      }) as Promise<boolean>).catch(() => false)
    )
  )

  // Build convenient map label → { termId, exists }
  type AtomInfo = { termId: `0x${string}`; exists: boolean }
  const atomMap = new Map<string, AtomInfo>(
    allLabels.map((label, i) => [label, { termId: termIds[i], exists: existsArr[i] }])
  )

  const agentTermId = atomMap.get(agentPayload)!.termId

  // ── Tx 1: Batch-create all missing atoms ───────────────────────────────────
  const toCreate = allLabels.filter(label => !atomMap.get(label)!.exists)

  if (toCreate.length > 0) {
    onProgress?.(`Creating ${toCreate.length} atom(s) on-chain…`)

    const datas    = toCreate.map(label => stringToHex(label))
    const deposits = toCreate.map(label => label === agentPayload ? deposit : smallest)
    debugLog('AGENT_PAYLOAD:', agentPayload)
    debugLog('DATAS (first):', datas[0]?.slice(0, 80))

    const [atomCost] = await Promise.all([
      config.publicClient.readContract({
        address: FEE_PROXY_ADDRESS,
        abi: FeeProxyAbi,
        functionName: 'getAtomCost',
      }) as Promise<bigint>,
      getFeeConfig(config.publicClient),
    ])

    const totalValue = (await feeProxyCreationQuote(config.publicClient, atomCost, deposits)).valueWei
    // Scale gas for batches — 3-atom metadata batch estimates ~1.27M on testnet (500k OOG reverts)
    const atomGas =
      toCreate.length > 5 ? 2_000_000n
      : toCreate.length > 1 ? 1_500_000n
      : 500_000n

    const hash = await config.walletClient.writeContract({
      address: FEE_PROXY_ADDRESS,
      abi: FeeProxyAbi,
      functionName: 'createAtoms',
      args: [config.walletClient.account!.address, datas, deposits, 1n],
      value: totalValue,
      account: config.walletClient.account!,
      chain: config.walletClient.chain ?? intuitionTestnet,
      gas: atomGas,
    })
    const atomReceipt = await config.publicClient.waitForTransactionReceipt({ hash })
    assertTransactionSucceeded(atomReceipt, 'createAtoms')
  }

  // ── Tx 2: Batch-create triples (skip any that already exist) ─────────────
  // Always:   [agent][is][AI Agent]
  // Per skill: [agent][hasAgentSkill][skill]  +  [skill][is][Agent Skill]
  // Per metadata field: [agent][predicateAtom][valueAtom]
  onProgress?.('Checking existing relationships…')

  const isId       = atomMap.get('is')!.termId
  const aiAgentId  = atomMap.get('AI Agent')!.termId
  const hasSkillId = atomMap.get('hasAgentSkill')!.termId
  const agSkillId  = atomMap.get('Agent Skill')!.termId

  // Build candidate triples
  type TripleCandidate = { s: `0x${string}`; p: `0x${string}`; o: `0x${string}`; dep: bigint }
  const candidates: TripleCandidate[] = [
    { s: agentTermId, p: isId, o: aiAgentId, dep: smallest },
  ]
  for (const skill of skills) {
    const skillId = atomMap.get(skill)!.termId
    candidates.push(
      { s: agentTermId, p: hasSkillId, o: skillId,    dep: smallest },
      { s: skillId,     p: isId,       o: agSkillId,  dep: smallest },
    )
  }
  // Add metadata triples: [agent][hasXxx][value]
  for (const { predicate, value } of metadataFields) {
    const predicateId = atomMap.get(predicate)!.termId
    const valueId     = atomMap.get(value)!.termId
    candidates.push({ s: agentTermId, p: predicateId, o: valueId, dep: smallest })
  }

  // Compute all triple IDs in parallel (pure view, no tx)
  const tripleIds = await Promise.all(
    candidates.map(c =>
      config.publicClient.readContract({
        address: mvAddress,
        abi: MultiVaultAbi,
        functionName: 'calculateTripleId',
        args: [c.s, c.p, c.o],
      }) as Promise<`0x${string}`>
    )
  )

  // Check existence in parallel
  const tripleExistsArr = await Promise.all(
    tripleIds.map(id =>
      (config.publicClient.readContract({
        address: mvAddress,
        abi: MultiVaultAbi,
        functionName: 'isTermCreated',
        args: [id],
      }) as Promise<boolean>).catch(() => false)
    )
  )

  // Filter to only missing triples
  const missing = candidates.filter((_, i) => !tripleExistsArr[i])

  const subjects:  `0x${string}`[] = missing.map(c => c.s)
  const predicates:`0x${string}`[] = missing.map(c => c.p)
  const objects:   `0x${string}`[] = missing.map(c => c.o)
  const tDeposits: bigint[]        = missing.map(c => c.dep)

  const [tripleCost] = await Promise.all([
    config.publicClient.readContract({
      address: FEE_PROXY_ADDRESS,
      abi: FeeProxyAbi,
      functionName: 'getTripleCost',
    }) as Promise<bigint>,
    getFeeConfig(config.publicClient),
  ])

  let tripleHash: `0x${string}` = '0x0'

  if (missing.length > 0) {
    onProgress?.(`Linking ${missing.length} relationship(s)…`)

    const M      = BigInt(missing.length)
    const tTotal = (await feeProxyCreationQuote(config.publicClient, tripleCost, tDeposits)).valueWei
    // Scale gas for triple batches — 4 triples estimates ~2.15M on testnet (500k OOG reverts)
    const tripleGas =
      missing.length > 5 ? 2_500_000n
      : missing.length > 1 ? 2_200_000n
      : 500_000n

    tripleHash = await config.walletClient.writeContract({
      address: FEE_PROXY_ADDRESS,
      abi: FeeProxyAbi,
      functionName: 'createTriples',
      args: [config.walletClient.account!.address, subjects, predicates, objects, tDeposits, 1n],
      value: tTotal,
      account: config.walletClient.account!,
      chain: config.walletClient.chain ?? intuitionTestnet,
      gas: tripleGas,
    })
    const tripleReceipt = await config.publicClient.waitForTransactionReceipt({ hash: tripleHash })
    assertTransactionSucceeded(tripleReceipt, 'createTriples')
  } else {
    onProgress?.('All relationships already exist on-chain…')
  }

  // Persist registration
  const userAddress = config.walletClient.account?.address
  if (userAddress) saveRegistration(agentTermId, userAddress, 'agent')

  return { termId: agentTermId, transactionHash: tripleHash }
}

// ────────────────────────────────────────────────────────────────────────────
// Forge Project Batch Registration — 2 txs total
// ────────────────────────────────────────────────────────────────────────────

/**
 * Register an IntuForge project in exactly 2 on-chain transactions:
 *
 *   Tx 1 — createAtoms([projectAtom, ...missingSharedAtoms])
 *   Tx 2 — createTriples([[project][is][Intuition Project], [project][hasForgeCategory][category]])
 *
 * Shared semantic atoms ("is", "Intuition Project", "hasForgeCategory", category)
 * are detected via isTermCreated() reads (parallel, no txs) and skipped if they exist.
 *
 * Two-atom architecture for forge projects:
 *   Atom 1 (projectName): plain text → Hasura label = "MyProject" → Portal shows name ✅
 *   Atom 2 (metadataJson): JSON blob → Hasura label = "json object" → hidden from Portal
 *   Triple: [Atom1][related to][Atom2] links name → metadata
 *
 * Fetch path reads Atom1 via [is][Intuition Project] triple, then follows [related to]
 * to Atom2 for the full JSON metadata. Backward compat: old single-atom projects
 * (JSON in Atom1.data) still parse via the parseForgeAtomLabel fallback.
 *
 * @param projectName     Clean project name — stored as plain bytes (Portal-friendly)
 * @param metadataJson    Full JSON from serializeForgeProject() — stored in metadata atom
 * @param categoryLabel   Human-readable category, e.g. "AI Agents"
 * @param initialDeposit  Optional initial stake on the name atom (default: the contract's minimum deposit, read)
 * @param onProgress      Optional UI callback
 */
export async function registerForgeProjectBatch(
  config: WriteConfig,
  projectName: string,
  metadataJson: string,
  categoryLabel: string,
  initialDeposit?: bigint,
  onProgress?: (step: string) => void,
): Promise<{ termId: `0x${string}`; transactionHash: `0x${string}` }> {
  await ensureFeeProxyApproved(config, onProgress)

  const smallest = await smallestDeposit(config.publicClient)
  const deposit   = initialDeposit ?? smallest
  const mvAddress = getMultiVaultAddress(config.publicClient.chain?.id)

  // ── Step 1: Pre-compute all termIds (pure view, no tx) ────────────────────
  //
  // Two-atom pattern:
  //   projectName  — clean name atom (Atom1, what users see and stake on)
  //   metadataJson — JSON metadata atom (Atom2, hidden; linked via [related to])
  //   shared atoms — reused across all IntuForge projects
  //
  // "related to" predicate already exists on testnet → use hardcoded RELATED_TO_TERM_ID
  // (do not include in allLabels; existence check skipped)
  //
  // Triples (Tx2):
  //   [Atom1][is][Intuition Project]
  //   [Atom1][related to][Atom2]
  //   [Atom1][hasForgeCategory][categoryLabel]
  const SHARED_LABELS = ['is', 'Intuition Project', 'hasForgeCategory', categoryLabel] as const
  const allLabels     = [projectName, metadataJson, ...SHARED_LABELS]

  const termIds = allLabels.map(
    label => sdkCalculateAtomId(stringToHex(label) as Hex) as `0x${string}`
  )

  const projectTermId = termIds[0]
  const metaTermId    = termIds[1]

  // ── Step 2: Parallel existence checks (read calls, no tx) ─────────────────
  onProgress?.('Checking on-chain state…')
  const existsArr = await Promise.all(
    termIds.map(id =>
      (config.publicClient.readContract({
        address: mvAddress,
        abi: MultiVaultAbi,
        functionName: 'isTermCreated',
        args: [id],
      }) as Promise<boolean>).catch(() => false)
    )
  )

  type AtomInfo = { termId: `0x${string}`; exists: boolean }
  const atomMap = new Map<string, AtomInfo>(
    allLabels.map((label, i) => [label, { termId: termIds[i], exists: existsArr[i] }])
  )

  // ── Tx 1: Batch-create all missing atoms ──────────────────────────────────
  const toCreate = allLabels.filter(label => !atomMap.get(label)!.exists)

  if (toCreate.length > 0) {
    onProgress?.(`Creating ${toCreate.length} atom(s) on-chain…`)

    const datas = toCreate.map(label => stringToHex(label))
    // Only the name atom (Atom1) gets the user's deposit; metadata atom gets minimal stake
    const deposits = toCreate.map(label => label === projectName ? deposit : smallest)

    const [atomCost] = await Promise.all([
      config.publicClient.readContract({
        address: FEE_PROXY_ADDRESS,
        abi: FeeProxyAbi,
        functionName: 'getAtomCost',
      }) as Promise<bigint>,
      getFeeConfig(config.publicClient),
    ])

    const totalValue = (await feeProxyCreationQuote(config.publicClient, atomCost, deposits)).valueWei

    const hash = await config.walletClient.writeContract({
      address: FEE_PROXY_ADDRESS,
      abi: FeeProxyAbi,
      functionName: 'createAtoms',
      args: [config.walletClient.account!.address, datas, deposits, 1n],
      value: totalValue,
      account: config.walletClient.account!,
      chain: config.walletClient.chain ?? intuitionTestnet,
      gas: 500_000n,
    })
    await config.publicClient.waitForTransactionReceipt({ hash })
  } else {
    onProgress?.('All atoms already exist on-chain…')
  }

  // ── Tx 2: Batch-create triples (skip any that already exist) ─────────────
  //   [Atom1][is][Intuition Project]
  //   [Atom1][related to][Atom2]          ← links name → metadata
  //   [Atom1][hasForgeCategory][category]
  onProgress?.('Checking existing relationships…')

  const isId  = atomMap.get('is')!.termId
  const ipId  = atomMap.get('Intuition Project')!.termId
  const hfcId = atomMap.get('hasForgeCategory')!.termId
  const catId = atomMap.get(categoryLabel)!.termId

  const [typeTripleId, metaTripleId, catTripleId] = await Promise.all([
    config.publicClient.readContract({
      address: mvAddress, abi: MultiVaultAbi, functionName: 'calculateTripleId',
      args: [projectTermId, isId, ipId],
    }) as Promise<`0x${string}`>,
    config.publicClient.readContract({
      address: mvAddress, abi: MultiVaultAbi, functionName: 'calculateTripleId',
      args: [projectTermId, RELATED_TO_TERM_ID, metaTermId],
    }) as Promise<`0x${string}`>,
    config.publicClient.readContract({
      address: mvAddress, abi: MultiVaultAbi, functionName: 'calculateTripleId',
      args: [projectTermId, hfcId, catId],
    }) as Promise<`0x${string}`>,
  ])

  const [typeExists, metaTripleExists, catExists] = await Promise.all([
    (config.publicClient.readContract({ address: mvAddress, abi: MultiVaultAbi, functionName: 'isTermCreated', args: [typeTripleId]  }) as Promise<boolean>).catch(() => false),
    (config.publicClient.readContract({ address: mvAddress, abi: MultiVaultAbi, functionName: 'isTermCreated', args: [metaTripleId] }) as Promise<boolean>).catch(() => false),
    (config.publicClient.readContract({ address: mvAddress, abi: MultiVaultAbi, functionName: 'isTermCreated', args: [catTripleId]  }) as Promise<boolean>).catch(() => false),
  ])

  const tSubjects:   `0x${string}`[] = []
  const tPredicates: `0x${string}`[] = []
  const tObjects:    `0x${string}`[] = []
  const tDeps:       bigint[]        = []

  if (!typeExists)       { tSubjects.push(projectTermId); tPredicates.push(isId);              tObjects.push(ipId);       tDeps.push(smallest) }
  if (!metaTripleExists) { tSubjects.push(projectTermId); tPredicates.push(RELATED_TO_TERM_ID); tObjects.push(metaTermId); tDeps.push(smallest) }
  if (!catExists)        { tSubjects.push(projectTermId); tPredicates.push(hfcId);             tObjects.push(catId);      tDeps.push(smallest) }

  let lastHash: `0x${string}` = '0x0'

  if (tSubjects.length > 0) {
    onProgress?.(`Creating ${tSubjects.length} relationship triple(s)…`)

    const [tripleCost] = await Promise.all([
      config.publicClient.readContract({
        address: FEE_PROXY_ADDRESS, abi: FeeProxyAbi, functionName: 'getTripleCost',
      }) as Promise<bigint>,
      getFeeConfig(config.publicClient),
    ])

    const tTotal = (await feeProxyCreationQuote(config.publicClient, tripleCost, tDeps)).valueWei

    const tripleHash = await config.walletClient.writeContract({
      address: FEE_PROXY_ADDRESS,
      abi: FeeProxyAbi,
      functionName: 'createTriples',
      args: [config.walletClient.account!.address, tSubjects, tPredicates, tObjects, tDeps, 1n],
      value: tTotal,
      account: config.walletClient.account!,
      chain: config.walletClient.chain ?? intuitionTestnet,
      gas: 500_000n,
    })
    await config.publicClient.waitForTransactionReceipt({ hash: tripleHash })
    lastHash = tripleHash
  } else {
    onProgress?.('All relationships already exist on-chain…')
  }

  return { termId: projectTermId, transactionHash: lastHash }
}

/**
 * Create Skill Atom via FeeProxy.
 * Label format: "Skill: Name - description" (matches ILIKE 'Skill:%' filter)
 * @param initialDeposit — optional; defaults to the smallest deposit the contract takes (read). Pass more to auto-stake.
 */
export async function createSkillAtom(
  config: WriteConfig,
  metadata: { name: string; description: string; category: string; compatibilities: string[]; requiresApiKey?: boolean; pricing?: string; githubUrl?: string; installCommand?: string },
  initialDeposit?: bigint
) {
  const deposit = initialDeposit ?? await smallestDeposit(config.publicClient)

  // Check if a skill atom with this name already exists (mainnet dedup)
  // On testnet this will usually return null → creates new as before
  const existing = await findAtomByLabel(metadata.name)
  if (existing) {
    debugLog(`[createSkillAtom] Reusing existing atom "${metadata.name}" → ${existing.id}`)
    const tid = existing.id as `0x${string}`
    const userAddress = config.walletClient.account?.address
    if (userAddress) saveRegistration(tid, userAddress, 'skill')
    // Don't re-tag type triple — may already exist on mainnet
    return { termId: tid, transactionHash: '0x' as `0x${string}`, state: { termId: tid } }
  }

  // Not found → create new atom (plain name; triple [skill][is][Agent Skill] identifies type)
  const atomText = metadata.name
  const result = await createAtomViaProxy(config, atomText, deposit)
  const userAddress = config.walletClient.account?.address
  if (userAddress) saveRegistration(result.termId, userAddress, 'skill')
  // Tag entity type: [skill] [is] [Agent Skill] — used for semantic filtering
  tagSkillType(config, result.termId)
  return result
}

// ============================================================================
// Triple Creation (Attestations)
// ============================================================================

/**
 * Create Triple statement (subject-predicate-object) via FeeProxy.
 * Platform fee applies. Receiver = msg.sender = user (shares go to user).
 *
 * `curveId` is the curve the deposit lands on: the default curve unless the caller says otherwise.
 * A new Trust position passes TRUST_CURVE_ID (lib/curves.ts; lib/attest-service.ts is the caller).
 */
export async function createTriple(
  config: WriteConfig,
  subjectId: `0x${string}`,
  predicateId: `0x${string}`,
  objectId: `0x${string}`,
  depositAmount: bigint,
  curveId: bigint = DEFAULT_CURVE_ID,
) {
  await ensureFeeProxyApproved(config)

  const recipientAddress = config.walletClient.account?.address
  if (!recipientAddress) throw new Error('No account address available')

  // The contract's triple cost, read now: the FeeProxy forwards it and the deposit to the MultiVault.
  const tripleCost = await config.publicClient.readContract({
    address: FEE_PROXY_ADDRESS,
    abi: FeeProxyAbi,
    functionName: 'getTripleCost',
  }) as bigint

  // What the transaction carries is the FeeProxy's own answer for this statement and this deposit.
  const totalValue = (await feeProxyCreationQuote(config.publicClient, tripleCost, [depositAmount])).valueWei

  debugLog('createTriple value:', { tripleCost: tripleCost.toString(), depositAmount: depositAmount.toString(), totalValue: totalValue.toString() })

  const hash = await config.walletClient.writeContract({
    address: FEE_PROXY_ADDRESS,
    abi: FeeProxyAbi,
    functionName: 'createTriples',
    args: [recipientAddress, [subjectId], [predicateId], [objectId], [depositAmount], curveId],
    value: totalValue,
    account: config.walletClient.account!,
    chain: config.walletClient.chain ?? intuitionTestnet,
    gas: CREATE_TRIPLE_GAS,
  })

  await config.publicClient.waitForTransactionReceipt({ hash })
  return { transactionHash: hash }
}

// ============================================================================
// Staking (Vault Operations)
// ============================================================================

/**
 * Deposit (stake) into a vault via FeeProxy.
 *
 * Routes through FeeProxy which collects platform fee atomically and forwards
 * the remaining amount to MultiVault with receiver = user (shares go to user).
 *
 * @param config - Write config
 * @param vaultId - Vault ID (Atom ID or Triple ID)
 * @param amount - Amount to deposit to MultiVault (in wei) — fee is added on top
 * @param recipient - Optional recipient address (defaults to sender)
 * @param curveId - The vault's curve: the default curve unless the caller says otherwise. A new
 *   Trust position passes TRUST_CURVE_ID (lib/curves.ts).
 */
export async function depositToVault(
  config: WriteConfig,
  vaultId: `0x${string}`,
  amount: bigint,
  recipient?: `0x${string}`,
  curveId: bigint = DEFAULT_CURVE_ID,
) {
  const recipientAddress = recipient || config.walletClient.account?.address
  if (!recipientAddress) {
    throw new Error('No account address available')
  }

  // The fee first: a fee that can't be read stops here, before any wallet window (the approval
  // included). Never a deposit computed from a guessed fee.
  const totalValue = (await feeProxyDepositQuote(config.publicClient, amount)).valueWei

  // Ensure user has approved FeeProxy for DEPOSIT on MultiVault (one-time)
  await ensureFeeProxyApproved(config)

  // Slippage protection: on-chain preview → 2% tolerance
  let minShares = 0n
  try {
    const { previewDeposit } = await import('./on-chain-pricing')
    const preview = await previewDeposit(config.publicClient, vaultId, curveId, amount)
    minShares = preview.shares * 98n / 100n // 2% slippage tolerance
  } catch {
    // RPC failure — proceed without slippage guard (same as before)
  }

  const hash = await config.walletClient.writeContract({
    address: FEE_PROXY_ADDRESS,
    abi: FeeProxyAbi,
    functionName: 'deposit',
    args: [
      recipientAddress,
      vaultId,
      curveId,
      minShares,
    ],
    value: totalValue,
    account: config.walletClient.account!,
    chain: config.walletClient.chain ?? intuitionTestnet,
    gas: DEPOSIT_GAS,
  })

  const receipt = await config.publicClient.waitForTransactionReceipt({ hash })

  return {
    transactionHash: hash,
    receipt,
  }
}

/**
 * Redeem (unstake) from a vault
 *
 * @param config - Write config
 * @param vaultId - Vault ID (Atom ID or Triple ID)
 * @param shares - Number of shares to redeem
 * @param recipient - Optional recipient address (defaults to sender)
 * @param curveId - The vault's curve (defaults to the protocol's default curve; a Trust position made since Etap 10a is on TRUST_CURVE_ID)
 */
export async function redeemFromVault(
  config: WriteConfig,
  vaultId: `0x${string}`,
  shares: bigint,
  recipient?: `0x${string}`,
  curveId: bigint = DEFAULT_CURVE_ID,
) {
  const recipientAddress = recipient || config.walletClient.account?.address
  if (!recipientAddress) {
    throw new Error('No account address available')
  }

  // Call MultiVault contract directly
  const hash = await config.walletClient.writeContract({
    address: config.address,
    abi: MultiVaultAbi,
    functionName: 'redeem',
    args: [
      recipientAddress,
      vaultId,
      curveId,
      shares,
      0n, // minAssets = 0 (accept any amount)
    ],
    account: config.walletClient.account!,
    chain: config.walletClient.chain ?? intuitionTestnet,
  })

  const receipt = await config.publicClient.waitForTransactionReceipt({ hash })

  return { transactionHash: hash, receipt }
}

// ============================================================================
// Queries
// ============================================================================

/**
 * Get Atom details by ID
 */
export async function getAtom(
  config: ReadConfig,
  atomId: `0x${string}`
) {
  // SDK getAtomDetails only takes atomId string
  return await getAtomDetails(atomId)
}

/**
 * Get Triple details by ID
 */
export async function getTriple(
  config: ReadConfig,
  tripleId: `0x${string}`
) {
  // SDK getTripleDetails only takes tripleId string
  return await getTripleDetails(tripleId)
}

/**
 * Search the knowledge graph using direct GraphQL API
 */
export async function searchGraph(
  config: ReadConfig,
  query: string,
) {
  const response = await fetch(INTUITION_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query SearchAtoms($label: String!) {
          atoms(
            where: { label: { _ilike: $label } }
            limit: 10
            order_by: { created_at: desc }
          ) {
            term_id
            label
            emoji
            type
            image
            created_at
            block_number
            creator_id
            creator {
              id
              label
            }
            positions_aggregate {
              aggregate {
                count
              }
            }
          }
        }
      `,
      variables: { label: `%${query}%` }
    })
  })

  if (!response.ok) throw new Error(`GraphQL error: ${response.statusText}`)
  const data = await response.json()
  if (data.errors) throw new Error(data.errors[0].message)
  return data.data.atoms
}

/**
 * Get atoms by creator address
 */
export async function getAtomsByCreator(address: string) {
  const response = await fetch(INTUITION_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query GetAtomsByCreator($creator: String!) {
          atoms(
            where: { creator_id: { _ilike: $creator } }
            order_by: { created_at: desc }
          ) {
            term_id
            label
            emoji
            type
            created_at
            creator_id
            positions_aggregate {
              aggregate {
                count
                sum {
                  shares
                }
              }
            }
          }
        }
      `,
      variables: { creator: address.toLowerCase() }
    })
  })

  if (!response.ok) throw new Error(`GraphQL error: ${response.statusText}`)
  const data = await response.json()
  if (data.errors) throw new Error(data.errors[0].message)
  return data.data.atoms
}

/**
 * Get user's staking positions
 */
export async function getUserPositions(address: string) {
  const response = await fetch(INTUITION_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query GetPositions($account: String!) {
          positions(
            where: { account_id: { _ilike: $account } }
            order_by: { updated_at: desc }
          ) {
            id
            shares
            updated_at
            account_id
            term_id
            vault {
              term_id
              total_shares
              position_count
            }
            term {
              atom {
                term_id
                label
                emoji
                type
              }
            }
          }
        }
      `,
      variables: { account: address.toLowerCase() }
    })
  })

  if (!response.ok) throw new Error(`GraphQL error: ${response.statusText}`)
  const data = await response.json()
  if (data.errors) throw new Error(data.errors[0].message)
  return data.data.positions
}

// ============================================================================
// Vault State (on-chain reads — bypasses indexer lag)
// ============================================================================

/**
 * Read total shares from MultiVault contract directly.
 *
 * getVault(termId, curveId) returns (totalAssets_wei, totalShares_wei).
 * totalShares is always the larger value (shares >> assets in wei for this
 * bonding curve which starts at 0.001 ETH/share).
 *
 * Returns shares in human-readable float (not wei).
 */
export async function getVaultSupply(
  publicClient: PublicClient,
  termId: string,
): Promise<number> {
  const address = getMultiVaultAddress(publicClient.chain?.id)
  const result = await publicClient.readContract({
    address,
    abi: MultiVaultAbi,
    functionName: 'getVault',
    args: [termId as `0x${string}`, 1n],
  }) as readonly [bigint, bigint]
  // Pick the larger value — that's totalShares (in wei)
  const totalSharesWei = result[0] > result[1] ? result[0] : result[1]
  return Number(totalSharesWei) / 1e18
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Parse tTRUST amount to wei
 */
export function parseStakeAmount(ethAmount: string): bigint {
  try {
    return parseEther(ethAmount)
  } catch {
    return BigInt(0)
  }
}

/**
 * Format wei to tTRUST string
 */
export function formatStakeAmount(wei: bigint): string {
  return (Number(wei) / 1e18).toFixed(4)
}

// ============================================================================
// Trust/Distrust Actions
// ============================================================================

/**
 * TRUST an agent = deposit tTRUST into their vault = positive signal
 */
export async function trustAgent(
  config: WriteConfig,
  agentAtomId: `0x${string}`,
  amount: bigint
) {
  return await depositToVault(config, agentAtomId, amount)
}

/**
 * DISTRUST an agent = redeem shares from their vault = withdraw trust signal
 */
export async function distrustAgent(
  config: WriteConfig,
  agentAtomId: `0x${string}`,
  shares: bigint
) {
  return await redeemFromVault(config, agentAtomId, shares)
}

// ============================================================================
// App-Scoping — createdVia AgentScore
// ============================================================================

/**
 * Platform identity atoms for app-scoping.
 *
 * Priority order for loading the IDs (fastest to slowest):
 *  1. env vars NEXT_PUBLIC_AGENTSCORE_ATOM_ID / NEXT_PUBLIC_CREATED_VIA_ATOM_ID  (set once after first deploy)
 *  2. localStorage cache (persisted from previous session)
 *  3. GraphQL lookup (query — no tx cost if atoms exist)
 *  4. on-chain creation (only on very first ever bootstrap)
 *
 * After the first registration on a new testnet, open the browser console and
 * copy the logged IDs into .env.local to avoid bootstrap txs completely:
 *   NEXT_PUBLIC_AGENTSCORE_ATOM_ID=0x…
 *   NEXT_PUBLIC_CREATED_VIA_ATOM_ID=0x…
 */
const LS_KEY_AGENTSCORE = 'agentscore_platform_atom_id'
const LS_KEY_CREATED_VIA = 'agentscore_created_via_atom_id'

function loadFromCache(envKey: string, lsKey: string): string | null {
  // env var takes precedence (set by admin for production/stable testnet)
  const fromEnv = process.env[envKey]
  if (fromEnv) return fromEnv
  // fallback to localStorage (auto-populated after first bootstrap)
  if (typeof window !== 'undefined') {
    return localStorage.getItem(lsKey)
  }
  return null
}

export let AGENTSCORE_ATOM_TERM_ID: string | null = loadFromCache('NEXT_PUBLIC_AGENTSCORE_ATOM_ID', LS_KEY_AGENTSCORE)
export let CREATED_VIA_TERM_ID: string | null = loadFromCache('NEXT_PUBLIC_CREATED_VIA_ATOM_ID', LS_KEY_CREATED_VIA)

const AGENTSCORE_PLATFORM_LABEL = 'AgentScore'
const CREATED_VIA_PREDICATE_LABEL = 'createdVia'

/**
 * Bootstrap the platform identity atoms on Intuition.
 * Finds or creates "AgentScore" and "createdVia" atoms.
 * After resolving, caches IDs in localStorage and logs them to console.
 * Safe to call multiple times — idempotent.
 */
export async function bootstrapPlatformAtoms(cfg: WriteConfig): Promise<void> {
  if (!AGENTSCORE_ATOM_TERM_ID) {
    AGENTSCORE_ATOM_TERM_ID = await findOrCreateAtom(cfg, AGENTSCORE_PLATFORM_LABEL)
    if (AGENTSCORE_ATOM_TERM_ID && typeof window !== 'undefined') {
      localStorage.setItem(LS_KEY_AGENTSCORE, AGENTSCORE_ATOM_TERM_ID)
      console.info('[AgentScore] AGENTSCORE_ATOM_TERM_ID resolved:', AGENTSCORE_ATOM_TERM_ID)
      console.info('  → Add to .env.local: NEXT_PUBLIC_AGENTSCORE_ATOM_ID=' + AGENTSCORE_ATOM_TERM_ID)
    }
  }
  if (!CREATED_VIA_TERM_ID) {
    CREATED_VIA_TERM_ID = await findOrCreateAtom(cfg, CREATED_VIA_PREDICATE_LABEL)
    if (CREATED_VIA_TERM_ID && typeof window !== 'undefined') {
      localStorage.setItem(LS_KEY_CREATED_VIA, CREATED_VIA_TERM_ID)
      console.info('[AgentScore] CREATED_VIA_TERM_ID resolved:', CREATED_VIA_TERM_ID)
      console.info('  → Add to .env.local: NEXT_PUBLIC_CREATED_VIA_ATOM_ID=' + CREATED_VIA_TERM_ID)
    }
  }
}

/**
 * Tag a newly created atom or triple with [newTermId] — [createdVia] — [AgentScore].
 * Fire-and-forget — never throws or blocks the main creation flow.
 */
async function tagCreatedVia(cfg: WriteConfig, newTermId: string): Promise<void> {
  try {
    if (!AGENTSCORE_ATOM_TERM_ID || !CREATED_VIA_TERM_ID) {
      await bootstrapPlatformAtoms(cfg)
    }
    if (!AGENTSCORE_ATOM_TERM_ID || !CREATED_VIA_TERM_ID) return

    // Check if tag already exists
    const res = await fetch(INTUITION_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `{ triples(where: { subject_id: { _eq: "${newTermId}" }, predicate_id: { _eq: "${CREATED_VIA_TERM_ID}" }, object_id: { _eq: "${AGENTSCORE_ATOM_TERM_ID}" } }, limit: 1) { term_id } }`,
      }),
    })
    const data = await res.json()
    if (data.data?.triples?.length > 0) return // already tagged

    await createTriple(
      cfg,
      newTermId as `0x${string}`,
      CREATED_VIA_TERM_ID as `0x${string}`,
      AGENTSCORE_ATOM_TERM_ID as `0x${string}`,
      await smallestDeposit(cfg.publicClient)
    )
  } catch (err) {
    console.warn('[tagCreatedVia] Failed to tag atom — continuing:', err)
  }
}

/**
 * Tag an agent atom with [agent] [is] [AI Agent].
 * This type triple is used for semantic filtering (replaces label prefix).
 * Uses the known TRUST_OBJECT_TERM_ID ("AI Agent" — already exists on testnet).
 * Fire-and-forget — never throws or blocks the main creation flow.
 */
async function tagAgentType(cfg: WriteConfig, agentTermId: `0x${string}`): Promise<void> {
  try {
    const isPredicateTermId = await findOrCreateAtom(cfg, 'is')
    // Check if type triple already exists
    const res = await fetch(INTUITION_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `{ triples(where: { subject_id: { _eq: "${agentTermId}" }, predicate_id: { _eq: "${isPredicateTermId}" }, object_id: { _eq: "${TRUST_OBJECT_TERM_ID}" } }, limit: 1) { term_id } }`,
      }),
    })
    const data = await res.json()
    if (data.data?.triples?.length > 0) return // already tagged
    await createTriple(cfg, agentTermId, isPredicateTermId, TRUST_OBJECT_TERM_ID as `0x${string}`, await smallestDeposit(cfg.publicClient))
  } catch (err) {
    console.warn('[tagAgentType] Failed to tag agent type — continuing:', err)
  }
}

/**
 * Tag a skill atom with [skill] [is] [Agent Skill].
 * This type triple is used for semantic filtering (replaces label prefix).
 * Fire-and-forget — never throws or blocks the main creation flow.
 */
async function tagSkillType(cfg: WriteConfig, skillTermId: `0x${string}`): Promise<void> {
  try {
    const isPredicateTermId = await findOrCreateAtom(cfg, 'is')
    const agentSkillTermId = await findOrCreateAtom(cfg, 'Agent Skill')
    // Check if type triple already exists
    const res = await fetch(INTUITION_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `{ triples(where: { subject_id: { _eq: "${skillTermId}" }, predicate_id: { _eq: "${isPredicateTermId}" }, object_id: { _eq: "${agentSkillTermId}" } }, limit: 1) { term_id } }`,
      }),
    })
    const data = await res.json()
    if (data.data?.triples?.length > 0) return // already tagged
    await createTriple(cfg, skillTermId, isPredicateTermId, agentSkillTermId, await smallestDeposit(cfg.publicClient))
  } catch (err) {
    console.warn('[tagSkillType] Failed to tag skill type — continuing:', err)
  }
}


// ============================================================================
// Constants
// ============================================================================

export const INTUITION_TESTNET = {
  chainId: 13579,
  name: 'Intuition Testnet',
  rpcUrl: 'https://testnet.rpc.intuition.systems/http',
  explorer: 'https://testnet.explorer.intuition.systems',
  portal: 'https://testnet.portal.intuition.systems',
  hub: INTUITION_HUB_URL,
}



// ============================================================================
// Trust Triple — FOR/AGAINST Vault Setup
// ============================================================================

/**
 * Canonical predicate/object atoms for AgentScore trust triples.
 * These already exist on Intuition testnet — no need to create them.
 *
 * Triple structure: [Agent] [is trustworthy] [AI Agent]
 *   - FOR vault  (term_id)         → Support/Trust signals
 *   - AGAINST vault (counter_term_id) → Oppose/Distrust signals
 */
export const TRUST_PREDICATE_TERM_ID =
  '0xc5f40275b1a5faf84eea97536c8358352d144729ef3e0e6108d67616f96272ba' as const
export const TRUST_OBJECT_TERM_ID =
  '0x4990eef19ea1d9b893c1802af9e2ec37fbc1ae138868959ebc23c98b1fc9565e' as const

/**
 * Look up an existing trust triple for a given agent atom.
 * Returns { termId, counterTermId } if found, null otherwise.
 * Read-only — no wallet required.
 */
export async function findTrustTriple(agentTermId: string): Promise<{
  termId: `0x${string}`
  counterTermId: `0x${string}`
} | null> {
  const res = await fetch(INTUITION_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query FindTrustTriple($subjectId: String!, $predicateId: String!) {
          triples(
            where: {
              subject_id: { _eq: $subjectId }
              predicate_id: { _eq: $predicateId }
            }
            limit: 1
          ) {
            term_id
            counter_term_id
          }
        }
      `,
      variables: {
        subjectId: agentTermId,
        predicateId: TRUST_PREDICATE_TERM_ID,
      },
    }),
  })
  const data = await res.json()
  if (data.errors) {
    console.error('findTrustTriple error:', data.errors[0].message)
    return null
  }
  const triple = data.data?.triples?.[0]
  if (!triple) return null
  return {
    termId: triple.term_id as `0x${string}`,
    counterTermId: triple.counter_term_id as `0x${string}`,
  }
}

/**
 * Create the trust triple for an agent: [Agent] [is trustworthy] [AI Agent]
 * Requires wallet — one MetaMask confirmation.
 * Predicate and object atoms already exist on testnet (hardcoded term_ids).
 */
export async function createTrustTriple(
  agentTermId: `0x${string}`,
  cfg: WriteConfig
): Promise<{ termId: `0x${string}`; counterTermId: `0x${string}` }> {
  // Create the triple — predicate and object atoms already exist
  // The smallest deposit the contract takes, read from it (Etap 14g): never a constant.
  const TRIPLE_DEPOSIT = await smallestDeposit(cfg.publicClient)
  await createTriple(
    cfg,
    agentTermId,
    TRUST_PREDICATE_TERM_ID as `0x${string}`,
    TRUST_OBJECT_TERM_ID as `0x${string}`,
    TRIPLE_DEPOSIT
  )

  // Poll GraphQL until triple is indexed (typically 2–5s)
  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 2500))
    const triple = await findTrustTriple(agentTermId)
    if (triple) {
      const userAddress = cfg.walletClient.account?.address
      if (userAddress) saveRegistration(triple.termId, userAddress, 'claim')
      return triple
    }
  }
  throw new Error('Triple created on-chain but not yet indexed — please refresh in a few seconds')
}

// ============================================================================
// Claim Triples — [Agent/Skill] [predicate] [Agent/Skill]
// ============================================================================

/**
 * Create a Claim Triple: [Subject] [predicate atom] [Object]
 * Subject and Object must be existing atoms (agents or skills).
 * Predicate atom is found or created automatically.
 * The triple gets its own vault (Support + Oppose) identical to agents.
 */
export async function createTripleClaim(
  cfg: WriteConfig,
  subjectTermId: `0x${string}`,
  predicateLabel: string,
  objectTermId: `0x${string}`,
  onProgress?: (step: string) => void,
): Promise<{ termId: `0x${string}`; counterTermId: `0x${string}` }> {
  // 1. Find or create the predicate atom (on-chain check, no indexer dependency)
  onProgress?.('Checking predicate atom...')
  const predicateTermId = await findOrCreateAtom(cfg, predicateLabel, onProgress)

  // 2. Create the Triple — no artificial delay needed, atom is confirmed on-chain
  onProgress?.('Creating triple on-chain...')
  const CLAIM_DEPOSIT = await smallestDeposit(cfg.publicClient) // the contract's minimum, read
  await createTriple(cfg, subjectTermId, predicateTermId, objectTermId, CLAIM_DEPOSIT)

  // 3. Triple confirmed on-chain — try a quick indexer poll (best-effort, not blocking)
  const userAddress = cfg.walletClient.account?.address
  for (let i = 0; i < 4; i++) {
    await new Promise(r => setTimeout(r, 2000))
    try {
      const res = await fetch(INTUITION_GRAPHQL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `
            query FindClaimTriple($subjectId: String!, $predicateId: String!, $objectId: String!) {
              triples(
                where: {
                  subject_id: { _eq: $subjectId }
                  predicate_id: { _eq: $predicateId }
                  object_id: { _eq: $objectId }
                }
                limit: 1
              ) { term_id counter_term_id }
            }
          `,
          variables: {
            subjectId: subjectTermId,
            predicateId: predicateTermId,
            objectId: objectTermId,
          },
        }),
      })
      const data = await res.json()
      const triple = data.data?.triples?.[0]
      if (triple?.term_id) {
        if (userAddress) saveRegistration(triple.term_id, userAddress, 'claim')
        return {
          termId: triple.term_id as `0x${string}`,
          counterTermId: triple.counter_term_id as `0x${string}`,
        }
      }
    } catch { /* indexer unavailable — continue */ }
  }

  // Triple IS on-chain (tx receipt confirmed) — indexer just hasn't caught up.
  // Return success with placeholder; the claims list will pick it up on next refresh.
  debugLog('[createTripleClaim] Triple confirmed on-chain, indexer still catching up')
  return {
    termId: '0x0' as `0x${string}`,
    counterTermId: '0x0' as `0x${string}`,
  }
}

/**
 * Fetch Claim Triples from Intuition GraphQL.
 * Returns triples where subject or object is an Agent/Skill atom,
 * excluding internal trust and report triples.
 */
export async function fetchTripleClaims(search = ''): Promise<any[]> {
  // Build optional search filter on subject/object label
  const searchFilter = search.trim()
    ? `, subject: { label: { _ilike: "%${search.trim()}%" } }`
    : ''

  const res = await fetch(INTUITION_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query FetchClaims {
          triples(
            where: {
              _and: [
                {
                  ${TRIPLE_SUBJECT_OR_STR}
                }
                {
                  ${TRIPLE_OBJECT_OR_STR}
                }
              ]
              ${searchFilter}
            }
            order_by: { block_number: desc }
            limit: 50
          ) {
            term_id
            counter_term_id
            created_at
            subject { term_id label }
            predicate { term_id label }
            object { term_id label }
            creator { label id }
            positions_aggregate {
              aggregate { count sum { shares } }
            }
          }
        }
      `,
    }),
  })
  const data = await res.json()
  if (data.errors) {
    console.error('[fetchTripleClaims] GraphQL error:', data.errors[0]?.message)
    return []
  }
  return data.data?.triples ?? []
}

/**
 * Find an existing claim triple (by subject+predicate+object).
 */
export async function findClaimTriple(
  subjectTermId: string,
  predicateTermId: string,
  objectTermId: string,
): Promise<{ termId: `0x${string}`; counterTermId: `0x${string}` } | null> {
  const res = await fetch(INTUITION_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query FindClaimTriple($s: String!, $p: String!, $o: String!) {
          triples(
            where: {
              subject_id: { _eq: $s }
              predicate_id: { _eq: $p }
              object_id: { _eq: $o }
            }
            limit: 1
          ) { term_id counter_term_id }
        }
      `,
      variables: { s: subjectTermId, p: predicateTermId, o: objectTermId },
    }),
  })
  const data = await res.json()
  const triple = data.data?.triples?.[0]
  if (!triple) return null
  return {
    termId: triple.term_id as `0x${string}`,
    counterTermId: triple.counter_term_id as `0x${string}`,
  }
}

// ============================================================================
// Reports
// ============================================================================

export type ReportCategory = 'scam' | 'spam' | 'prompt_injection' | 'impersonation'

// Testnet: one predicate per category (legacy camelCase atoms)
const REPORT_PREDICATE_LABELS_TESTNET: Record<ReportCategory, string> = {
  scam: 'reported_for_scam',
  spam: 'reported_for_spam',
  prompt_injection: 'reported_for_injection',
  impersonation: 'reported_for_impersonation',
}

/**
 * Find or create an atom for a given text label.
 * Returns the term_id.
 */
export async function findOrCreateAtom(
  cfg: WriteConfig,
  label: string,
  onProgress?: (step: string) => void,
): Promise<`0x${string}`> {
  // 1. Compute the correct atom ID using Intuition SDK (salt + double keccak256)
  const atomData = stringToHex(label) as Hex
  const predictedTermId = sdkCalculateAtomId(atomData) as `0x${string}`

  // 2. Check on-chain if the atom already exists (direct contract read, no indexer lag)
  const mvAddress = getMultiVaultAddress(cfg.publicClient.chain?.id)
  try {
    const exists = await cfg.publicClient.readContract({
      address: mvAddress,
      abi: MultiVaultAbi,
      functionName: 'isTermCreated',
      args: [predictedTermId],
    }) as boolean
    if (exists) {
      debugLog(`[findOrCreateAtom] "${label}" already exists on-chain: ${predictedTermId}`)
      return predictedTermId
    }
  } catch (e) {
    console.warn(`[findOrCreateAtom] isTermCreated check failed, trying GraphQL fallback`, e)
    // Fallback: try GraphQL lookup
    try {
      const res = await fetch(INTUITION_GRAPHQL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `{ atoms(where: { label: { _eq: "${label}" } }, limit: 1) { term_id } }`,
        }),
      })
      const data = await res.json()
      const existing = data?.data?.atoms?.[0]?.term_id
      if (existing) return existing as `0x${string}`
    } catch { /* GraphQL also failed */ }
  }

  // 3. Atom doesn't exist — create it (this is a wallet tx)
  onProgress?.(`Creating predicate atom "${label}"...`)
  debugLog(`[findOrCreateAtom] Creating atom "${label}"...`)
  const atomResult = await createAtomViaProxy(cfg, label, await smallestDeposit(cfg.publicClient))
  return atomResult.termId
}

/**
 * Submit a report triple.
 *
 * Mainnet: [Agent] → "reported for" (fixed term_id) → Scam|Spam|Injection (fixed term_id)
 * Testnet: [Agent] → "reported_for_X" (find-or-create) → reason text (find-or-create)
 */
export async function submitReport(
  agentTermId: `0x${string}`,
  category: ReportCategory,
  reason: string,
  cfg: WriteConfig
): Promise<void> {
  const IS_MAINNET = (process.env['NEXT_PUBLIC_NETWORK'] ?? 'testnet') === 'mainnet'
  const REPORT_DEPOSIT = await smallestDeposit(cfg.publicClient) // the contract's minimum, read

  if (IS_MAINNET) {
    const { MAINNET_TERM_IDS, REPORT_CATEGORY_TO_MAINNET_OBJECT } = await import('./predicate-mainnet-ids')
    const predicateTermId = MAINNET_TERM_IDS.reportedFor as `0x${string}`
    const objectTermId = (REPORT_CATEGORY_TO_MAINNET_OBJECT[category] ?? MAINNET_TERM_IDS.spam) as `0x${string}`
    await createTriple(cfg, agentTermId, predicateTermId, objectTermId, REPORT_DEPOSIT)
  } else {
    const predicateLabel = REPORT_PREDICATE_LABELS_TESTNET[category]
    const objectLabel = reason.trim() || `${category} report`
    const predicateTermId = await findOrCreateAtom(cfg, predicateLabel)
    const objectTermId = await findOrCreateAtom(cfg, objectLabel)
    await createTriple(cfg, agentTermId, predicateTermId, objectTermId, REPORT_DEPOSIT)
  }
}
