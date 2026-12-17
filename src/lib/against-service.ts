/**
 * Against — "it didn't work for me" (Etap 11, thesis §4: a statement has two sides).
 * ──────────────────────────────────────────────────────────────────────────
 * Against = a deposit on the statement's COUNTER-TRIPLE, on the trust curve (TRUST_CURVE_ID),
 * through the FeeProxy — the same rails as Trust (lib/attest-service.ts), the other vault.
 *
 * This module adds NO new writeContract call. It plans, guards and sequences the rails of
 * lib/intuition.ts: createItemAtom / createSimpleAtom / createTriple / depositToVault (all through
 * FeeProxy, explicit gas) and redeemFromVault (straight to MultiVault, no fee, no gas override).
 *
 * WHICH SIGNATURES THERE ARE is the contract's answer, read before any wallet window
 * (docs/NEW_CORE_PLAN.md §7.6, measured again on testnet 13579 at block 9,715,699 with
 * scripts/simulate-first-against.ts):
 *
 *   direct            the statement's side on curve 2 was opened before (someone trusted it on
 *                     curve 2 at any time)                                         1 signature
 *                       deposit(counter, amount)
 *   open_side         the statement exists, nobody ever deposited on curve 2: the contract refuses
 *                     the counter-triple with MultiVault_CannotDirectlyInitializeCounterTriple, so
 *                                                                                  3 signatures
 *                       deposit(statement, the opening deposit)
 *                       redeem(statement, all of it)            ← without it: HasCounterStake
 *                       deposit(counter, amount)
 *   create_statement  nobody has made the statement (a new item, or a new trust context). Whether
 *                     the side then needs opening is asked of the contract too (`opening`):
 *                     no (testnet since its MultiVault was upgraded, 2026-12-15)   2 signatures
 *                       createTriples(statement, nothing deposited)
 *                       deposit(counter, amount)
 *                     yes (the refusal above, after a creation with nothing on it) 3 signatures
 *                       createTriples(statement, the opening deposit on curve 2)
 *                       redeem(statement, all of it)
 *                       deposit(counter, amount)
 *                                                    either way + 1 for a new item's atom
 *
 * THE OPENING DEPOSIT is the contract's own minimum deposit, read when it is used
 * (`getContractMinimums`, lib/intuition.ts): never a constant. It was 0.001 tTRUST here until the
 * contract's minimum became 0.01 (testnet, 2026-12-15 23:42 UTC) and every first Against failed.
 *
 * One transaction is not possible (testnet MultiVault has no multicall), and no AgentScore wallet
 * ever opens a side for people: every signature is the person's own, and the dialog names each of
 * them, with what it carries, before the first one.
 *
 * SAFETY INVARIANTS (on top of attest-service's: testnet only, on-chain existence, no server keys):
 *   - ONE WALLET, ONE SIDE. A wallet with shares on the statement itself, on any curve, is told
 *     to redeem first and nothing is signed (`ON_OTHER_SIDE`). The contract only refuses this on
 *     one curve; the read in lib/statement-sides.ts covers them all.
 *   - The steps signed are the steps shown: `againstAgentSkill` resolves the plan again and stops
 *     (`PLAN_CHANGED`) when its shape is no longer the one the dialog named.
 *   - The redeem in the middle takes out exactly the shares the chain says the wallet holds after
 *     the opening deposit — never a number from the indexer, never an estimate.
 *   - A failed read is never data: no plan, no cost, no signature.
 */

import { MultiVaultAbi } from '@0xintuition/protocol'
import { formatEther, type Abi, type PublicClient } from 'viem'
import {
  createTriple, depositToVault, redeemFromVault, getFeeConfig, feeProxyCreationQuote, feeProxyDepositQuote, feePartsOf, type FeeProxyQuote, getMultiVaultAddress,
  getContractMinimums, isFeeProxyApproved, type ContractMinimums, type WriteConfig,
  DEPOSIT_GAS, CREATE_TRIPLE_GAS, CREATE_ATOM_GAS, ITEM_ATOM_GAS, FEE_PROXY_APPROVAL_GAS,
} from './intuition'
import { IS_SKILLED_IN, type CanonicalDomainDef } from './canonical-domains'
import { TRUST_CURVE_ID } from './curves'
import {
  AttestError, assertTestnet, assertTxSucceeded, createItemFirst, createRegistryAtoms, mapWriteError,
  resolveAttestPlan, type AttestCostPreview, type AttestPlan, type ItemSubject, type PinItem,
} from './attest-service'
import { readWalletSides } from './statement-sides'
import {
  creationCalls, previewEarlyPosition, readCurveRegistry, simulateCalls,
  type EarlyTrustPreview, type SimCall,
} from './early-trust'
import {
  FEE_UNREAD, TRUST_AMOUNT_INVALID, YOU_TRUST_REDEEM_FIRST, AGAINST_PLAN_CHANGED, SIDE_UNREAD, MINIMUMS_UNREAD,
  trustBelowMinimum,
  AGAINST_STEP, AGAINST_STOPPED_OPENED, AGAINST_STOPPED_REDEEMED, signatureProgress,
} from './people-copy'

/** The contract's minimums, or `READ_FAILED` with its own sentence: never a number that was not read. */
const minimumsOf = (publicClient: PublicClient): Promise<ContractMinimums> =>
  getContractMinimums(publicClient).catch(() => { throw new AttestError('READ_FAILED', MINIMUMS_UNREAD) })

export type AgainstShape = 'direct' | 'open_side' | 'create_statement'

export interface AgainstPlan {
  shape: AgainstShape
  /**
   * Does the statement's side need a deposit and its redeem before the Against (the contract's
   * answer)? Always true for `open_side`, never for `direct`; read for `create_statement`.
   */
  opening: boolean
  /** The statement. */
  tripleId: `0x${string}`
  /** Its counter-triple: where the Against goes. */
  counterId: `0x${string}`
  /** The statement's own plan (lib/attest-service.ts): what has to be created, if anything. */
  statement: AttestPlan
  /** Shares this wallet holds on the statement itself, every curve. > 0 = it trusts it: no Against. */
  trustShares: bigint
}

/** How many signatures the plan asks of the wallet (the one-time approval aside). */
export const againstSignatureCount = (plan: Pick<AgainstPlan, 'shape' | 'opening' | 'statement'>): number =>
  (plan.shape === 'direct' ? 1 : plan.opening ? 3 : 2) + (plan.statement.newItem ? 1 : 0) + plan.statement.missingAtoms.length

/** True when this wallet trusts the statement: it redeems first, and is never taken to the other side. */
export const trustsIt = (plan: Pick<AgainstPlan, 'trustShares'>): boolean => plan.trustShares > 0n

const MV = MultiVaultAbi as Abi

/**
 * The plan for an Against by `account`: pure reads and one simulated deposit (nothing is sent).
 * Throws AttestError on a subject that does not exist, and `READ_FAILED` on any read that failed
 * or any answer of the contract this module does not know.
 */
export async function resolveAgainstPlan(
  publicClient: PublicClient,
  account: `0x${string}`,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  item?: ItemSubject | null,
): Promise<AgainstPlan> {
  assertTestnet(publicClient.chain?.id, 'RPC client')
  const statement = await resolveAttestPlan(publicClient, agentTermId, domain, item)
  // The probe below deposits the smallest amount the contract takes: read, never a constant.
  const { minDepositWei } = await minimumsOf(publicClient)
  try {
    const sides = await readWalletSides(publicClient, account, statement.tripleId)
    const base = { tripleId: statement.tripleId, counterId: sides.counterId, statement, trustShares: sides.trustShares }
    const blockNumber = await publicClient.getBlockNumber()
    const probeCall = againstCall(publicClient, account, sides.counterId, minDepositWei)
    if (statement.path !== 'deposit') {
      // Nobody has made the statement. Created with nothing on it, does the contract then take the
      // Against as it is? Asked in one simulated block, after the same creations the app sends.
      const created = await creationCalls(publicClient, agentTermId, domain, statement)
      const ran = await simulateCalls(publicClient, account, [...created, probeCall], blockNumber)
      const probe = ran[ran.length - 1]
      const failed = ran.slice(0, -1).find((c) => !c.ok)
      if (failed && !failed.ok) throw new Error(`against: creating the statement answered ${failed.error}`)
      if (probe.ok) return { ...base, shape: 'create_statement', opening: false }
      if (probe.error === 'MultiVault_CannotDirectlyInitializeCounterTriple') return { ...base, shape: 'create_statement', opening: true }
      throw new Error(`against: the contract answered ${probe.error}`)
    }
    if (sides.trustShares > 0n) return { ...base, shape: 'direct', opening: false } // refused before any signature; the shape is never used
    // The contract's own answer to the deposit, from this wallet, on the latest block.
    const [probe] = await simulateCalls(publicClient, account, [probeCall], blockNumber)
    if (probe.ok) return { ...base, shape: 'direct', opening: false }
    if (probe.error === 'MultiVault_CannotDirectlyInitializeCounterTriple') return { ...base, shape: 'open_side', opening: true }
    throw new Error(`against: the contract answered ${probe.error}`)
  } catch (err) {
    if (err instanceof AttestError) throw err
    throw new AttestError('READ_FAILED', SIDE_UNREAD)
  }
}

const againstCall = (publicClient: PublicClient, account: `0x${string}`, counterId: `0x${string}`, wei: bigint): SimCall =>
  ({ to: getMultiVaultAddress(publicClient.chain?.id), abi: MV, fn: 'deposit', args: [account, counterId, TRUST_CURVE_ID, 0n], value: wei })

/**
 * What runs before the Against itself, as calls straight to MultiVault (the simulation's shape:
 * same state, no approval needed): whatever the statement needs created, then the opening deposit
 * and its redeem. Also answers what that redeem pays back, read from the contract in the state
 * right before it. Empty and 0 for a `direct` plan; the creations alone, and 0, when the side needs
 * no opening. `openingWei` is the contract's minimum deposit, read by the caller.
 */
async function openingCalls(
  publicClient: PublicClient,
  account: `0x${string}`,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  plan: AgainstPlan,
  blockNumber: bigint,
  openingWei: bigint,
): Promise<{ before: SimCall[]; backWei: bigint }> {
  if (plan.shape === 'direct') return { before: [], backWei: 0n }
  const multiVault = getMultiVaultAddress(publicClient.chain?.id)
  const created = await creationCalls(publicClient, agentTermId, domain, plan.statement)
  if (!plan.opening) return { before: created, backWei: 0n }
  const opening: SimCall = { to: multiVault, abi: MV, fn: 'deposit', args: [account, plan.tripleId, TRUST_CURVE_ID, 0n], value: openingWei }
  const first = await simulateCalls(publicClient, account, [...created, opening], blockNumber)
  const last = first[first.length - 1]
  if (first.some((c) => !c.ok) || !last.ok || typeof last.out !== 'bigint' || last.out <= 0n) throw new Error('against: opening deposit not read')
  const shares = last.out
  const second = await simulateCalls(publicClient, account, [
    ...created,
    opening,
    { to: multiVault, abi: MV, fn: 'previewRedeem', args: [plan.tripleId, TRUST_CURVE_ID, shares], value: 0n },
  ], blockNumber)
  const preview = second[second.length - 1]
  if (!preview.ok) throw new Error('against: opening redeem not read')
  const [backWei] = preview.out as readonly [bigint, bigint]
  if (typeof backWei !== 'bigint') throw new Error('against: opening redeem not read')
  return {
    before: [...created, opening, { to: multiVault, abi: MV, fn: 'redeem', args: [account, plan.tripleId, TRUST_CURVE_ID, shares, 0n], value: 0n }],
    backWei,
  }
}

// ─── The signatures and what they carry (shown BEFORE the first wallet window) ──────────────────

export type AgainstSignatureKind = 'create_item' | 'create_context' | 'create_statement' | 'open_side' | 'redeem' | 'against'

/** The gas each signature is sent with (lib/intuition.ts); the redeem goes with the wallet's own estimate, a deposit's budget stands in. */
export const AGAINST_SIGNATURE_GAS: Record<AgainstSignatureKind, bigint> = {
  create_item: ITEM_ATOM_GAS,
  create_context: CREATE_ATOM_GAS,
  create_statement: CREATE_TRIPLE_GAS,
  open_side: DEPOSIT_GAS,
  redeem: DEPOSIT_GAS,
  against: DEPOSIT_GAS,
}

export interface AgainstSignature {
  kind: AgainstSignatureKind
  /** Everything this signature takes out of the wallet, its fee included (wei). 0 for the redeem. */
  sendsWei: bigint
  /** What this signature puts back in the wallet (wei): the redeem's amount, read from the contract. */
  backWei: bigint
  /** The registry atom a `create_context` creates. */
  label?: string
}

export interface AgainstCostPreview extends AttestCostPreview {
  /** Every signature the wallet will be asked for, in order (the one-time approval aside). */
  signatures: AgainstSignature[]
  /** The deposit that opens the statement's side on curve 2 (wei). 0 = not needed. */
  openingWei: bigint
  /** What the redeem in the middle puts back (wei), read from the contract. 0 = no redeem. */
  backWei: bigint
  /** What is gone from the wallet when every signature is done, gas aside: `totalWei - backWei`. */
  netWei: bigint
}

/**
 * Each signature of the plan and the whole cost, with the formulas the write path uses
 * (the FeeProxy's own answer for each transaction, Etap 14i). The fee is the FeeProxy's, read live; what the
 * redeem pays back is the contract's `previewRedeem` in the simulated state right before it.
 * Throws `FEE_UNREAD` / `READ_FAILED`: never a number that was not read.
 */
export async function previewAgainstCost(
  publicClient: PublicClient,
  account: `0x${string}`,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  plan: AgainstPlan,
  stakeWei: bigint,
): Promise<AgainstCostPreview> {
  assertTestnet(publicClient.chain?.id, 'RPC client')
  const fees = await getFeeConfig(publicClient).catch(() => { throw new AttestError('FEE_UNREAD', FEE_UNREAD) })
  const { minDepositWei, atomCostWei: atomCost, tripleCostWei: tripleCost } = await minimumsOf(publicClient)

  const signatures: AgainstSignature[] = []
  let creationCostWei = 0n
  let fixedFeeWei = 0n
  let percentageFeeWei = 0n
  let newItemWei = 0n
  let openingWei = 0n
  let backWei = 0n
  /** One FeeProxy transaction: the contract's own answer for it (Etap 14i); its fee is added to the sums, and it is one signature. */
  const viaProxy = async (kind: AgainstSignatureKind, quote: Promise<FeeProxyQuote>, depositedWei: bigint, label?: string): Promise<bigint> => {
    const q = await quote.catch(() => { throw new AttestError('FEE_UNREAD', FEE_UNREAD) })
    const parts = feePartsOf(q, depositedWei, fees)
    fixedFeeWei += parts.fixedFee
    percentageFeeWei += parts.percentageFee
    signatures.push({ kind, sendsWei: q.valueWei, backWei: 0n, ...(label ? { label } : {}) })
    return q.valueWei
  }

  try {
    if (plan.shape !== 'direct') {
      const opening = await publicClient.getBlockNumber().then((block) => openingCalls(publicClient, account, agentTermId, domain, plan, block, minDepositWei))
      if (plan.statement.newItem) {
        creationCostWei += atomCost
        newItemWei = await viaProxy('create_item', feeProxyCreationQuote(publicClient, atomCost, [0n]), 0n)
      }
      for (const atom of plan.statement.missingAtoms) {
        // createSimpleAtom puts the contract's minimum deposit on a registry atom it creates.
        creationCostWei += atomCost + minDepositWei
        await viaProxy('create_context', feeProxyCreationQuote(publicClient, atomCost, [minDepositWei]), minDepositWei, atom.label)
      }
      openingWei = plan.opening ? minDepositWei : 0n
      backWei = opening.backWei
      if (plan.shape === 'create_statement') {
        creationCostWei += tripleCost
        await viaProxy('create_statement', feeProxyCreationQuote(publicClient, tripleCost, [openingWei]), openingWei)
      } else {
        await viaProxy('open_side', feeProxyDepositQuote(publicClient, openingWei), openingWei)
      }
      if (plan.opening) signatures.push({ kind: 'redeem', sendsWei: 0n, backWei })
    }
    await viaProxy('against', feeProxyDepositQuote(publicClient, stakeWei), stakeWei)
  } catch (err) {
    if (err instanceof AttestError) throw err
    throw new AttestError('READ_FAILED', SIDE_UNREAD)
  }

  const totalWei = stakeWei + creationCostWei + openingWei + fixedFeeWei + percentageFeeWei
  const approvalPending = !isFeeProxyApproved(account)
  // Etap 14j: the gas of every signature (the redeem in the middle has no budget of its own: a deposit's stands in).
  const gasLimit = signatures.reduce((sum, sig) => sum + AGAINST_SIGNATURE_GAS[sig.kind], approvalPending ? FEE_PROXY_APPROVAL_GAS : 0n)
  return {
    stakeWei,
    creationCostWei,
    fixedFeeWei,
    percentageFeeWei,
    totalWei,
    newItemWei,
    minDepositWei,
    txCount: signatures.length,
    approvalPending,
    gasLimit,
    signatures,
    openingWei,
    backWei,
    netWei: totalWei - backWei,
  }
}

/**
 * Being early, for an Against: the two amounts the contract pays back for this deposit on the
 * counter-triple, in the state the plan's earlier steps leave (lib/early-trust.ts). Throws on any
 * failed read; the dialog then shows no number and cannot sign.
 */
export async function previewEarlyAgainst(
  publicClient: PublicClient,
  account: `0x${string}`,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  plan: AgainstPlan,
  stakeWei: bigint,
): Promise<EarlyTrustPreview> {
  if (stakeWei <= 0n) throw new Error('against: no amount')
  const [at, { minDepositWei }] = await Promise.all([readCurveRegistry(publicClient), getContractMinimums(publicClient)])
  const { before } = await openingCalls(publicClient, account, agentTermId, domain, plan, at.blockNumber, minDepositWei)
  return previewEarlyPosition(publicClient, account, before, plan.counterId, stakeWei, at)
}

// ─── The write (the person's wallet signs everything) ───────────────────────────────────────────

export interface AgainstResult {
  tripleId: `0x${string}`
  counterId: `0x${string}`
  /** The Against deposit's own transaction. */
  transactionHash: `0x${string}`
  shape: AgainstShape
}

/**
 * Say "it didn't work for me": [subject] — is skilled in — [context], the other side, with
 * `stakeWei` behind it. `expected` is the plan the dialog showed the person (its shape, and whether
 * the side needs opening); a plan that is no longer that one stops before any wallet window.
 */
export async function againstAgentSkill(
  config: WriteConfig,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  stakeWei: bigint,
  expected: Pick<AgainstPlan, 'shape' | 'opening'>,
  onProgress?: (step: string) => void,
  opts: { item?: ItemSubject | null; pin?: PinItem } = {},
): Promise<AgainstResult> {
  const account = config.walletClient.account?.address
  if (!account) throw new AttestError('WALLET_NOT_CONNECTED', 'Connect your wallet first.')
  assertTestnet(config.walletClient.chain?.id, 'Wallet')
  assertTestnet(config.publicClient.chain?.id, 'RPC client')
  if (stakeWei <= 0n) throw new AttestError('INVALID_STAKE', TRUST_AMOUNT_INVALID)

  onProgress?.('Checking on-chain state…')
  const plan = await resolveAgainstPlan(config.publicClient, account, agentTermId, domain, opts.item)
  // One wallet, one side: never taken to the other side while it holds this one.
  if (trustsIt(plan)) throw new AttestError('ON_OTHER_SIDE', YOU_TRUST_REDEEM_FIRST)
  if (plan.shape !== expected.shape || plan.opening !== expected.opening) throw new AttestError('PLAN_CHANGED', AGAINST_PLAN_CHANGED)

  const total = againstSignatureCount(plan)
  let done = 0
  const say = (what: string) => onProgress?.(signatureProgress(++done, total, what))
  // Where a stop leaves the person: with the opening deposit on the statement, or with nothing.
  let stage: 'nothing' | 'opened' | 'redeemed' = 'nothing'

  try {
    // The fee before any wallet window: unreadable → FEE_UNREAD, and nothing is signed.
    await getFeeConfig(config.publicClient)
    // The contract's minimum deposit, read now: an amount under it is refused here, not by a revert.
    const { minDepositWei } = await minimumsOf(config.publicClient)
    if (stakeWei < minDepositWei) throw new AttestError('INVALID_STAKE', trustBelowMinimum(formatEther(minDepositWei)))
    const openingWei = plan.opening ? minDepositWei : 0n

    if (plan.shape !== 'direct') {
      if (plan.shape === 'create_statement') {
        await createItemFirst(config, plan.statement, agentTermId, opts, onProgress, signatureProgress(1, total, AGAINST_STEP.create_item))
        await createRegistryAtoms(config, plan.statement, onProgress)
        done = (plan.statement.newItem ? 1 : 0) + plan.statement.missingAtoms.length
        say(AGAINST_STEP.create_statement)
        const created = await createTriple(config, agentTermId, IS_SKILLED_IN.termId, domain.termId, openingWei, TRUST_CURVE_ID)
        await assertTxSucceeded(config.publicClient, created.transactionHash, 'create_triple')
      } else {
        say(AGAINST_STEP.open_side)
        const opened = await depositToVault(config, plan.tripleId, openingWei, undefined, TRUST_CURVE_ID)
        await assertTxSucceeded(config.publicClient, opened.transactionHash, 'deposit')
      }
      if (plan.opening) {
        stage = 'opened'
        // Everything the wallet now holds on the statement's trust curve, read from the chain.
        const shares = await config.publicClient.readContract({
          address: getMultiVaultAddress(config.publicClient.chain?.id),
          abi: MultiVaultAbi,
          functionName: 'getShares',
          args: [account, plan.tripleId, TRUST_CURVE_ID],
        }) as bigint
        if (typeof shares !== 'bigint' || shares <= 0n) throw new AttestError('READ_FAILED', SIDE_UNREAD)
        say(AGAINST_STEP.redeem)
        const redeemed = await redeemFromVault(config, plan.tripleId, shares, account, TRUST_CURVE_ID)
        await assertTxSucceeded(config.publicClient, redeemed.transactionHash, 'redeem')
      }
      // The statement exists and nothing of the wallet's is on it: one signature is left.
      stage = 'redeemed'
    }

    say(AGAINST_STEP.against(domain.label))
    const { transactionHash } = await depositToVault(config, plan.counterId, stakeWei, undefined, TRUST_CURVE_ID)
    await assertTxSucceeded(config.publicClient, transactionHash, 'deposit')
    return { tripleId: plan.tripleId, counterId: plan.counterId, transactionHash, shape: plan.shape }
  } catch (err) {
    const mapped = mapWriteError(err)
    // A stop in the middle: say what is where now, and what to do. Nothing is hidden behind "failed".
    if (stage === 'opened') throw new AttestError(mapped.code, `${mapped.message} ${AGAINST_STOPPED_OPENED}`, mapped.step)
    if (stage === 'redeemed') throw new AttestError(mapped.code, `${mapped.message} ${AGAINST_STOPPED_REDEEMED}`, mapped.step)
    throw mapped
  }
}
