/**
 * Attest Service — find-or-create-then-stake for skill attestations.
 * ──────────────────────────────────────────────────────────────────────────
 * Core data unit (AGENTSCORE_CORE_THESIS v1.0):
 *   [agent] — is skilled in — [canonical domain]  + staked position
 * Each position's wallet IS an attestation by that person.
 *
 * Orchestrates existing battle-tested write rails from `intuition.ts`
 * (createSimpleAtom / createTriple / depositToVault — all via FeeProxy,
 * explicit gas, slippage-guarded deposits). This module adds NO new
 * writeContract calls; it only plans, guards, and sequences.
 *
 * Paths (resolveAttestPlan → attestAgentSkill):
 *   1. triple exists            → deposit (stake) into its vault      [1 tx]
 *   2. triple missing           → createTriple with stake as deposit  [1 tx]
 *   3. domain/predicate missing → create atom(s) from deterministic
 *      registry payload, then createTriple with stake            [2–3 txs]
 *
 * SAFETY INVARIANTS:
 *   - ALL writes are signed by the user's connected wallet. No server keys.
 *   - Hard network guard: every entry point asserts chainId === Intuition
 *     TESTNET (13579) on BOTH clients before building any tx.
 *   - Existence checks are ON-CHAIN reads (isTermCreated), never the GraphQL
 *     indexer — fresh terms read correctly, so there is no retry-mint risk.
 *     Indexer lag only affects read-back UI ("pending indexing" note).
 *   - Atom payloads are verified against the registry term_id (pure hash)
 *     BEFORE any create tx is sent — a corrupted registry can never mint a
 *     stray atom.
 *
 * AN ITEM NAMED BY ITS ADDRESS (Etap 10b): when the subject is a tool or agent nobody has said
 * anything about, its atom does not exist. The first person's statement then does, in order:
 *   (1) pin the Thing document (our server derives it from the address; POST /api/items/pin),
 *   (2) compare the returned URI with the one derived here — a mismatch stops everything,
 *   (3) create the item's atom via FeeProxy (one extra signature, no deposit on its own vault),
 *   (4) createTriples on TRUST_CURVE_ID with the person's amount,
 * and nothing is signed before (1) and (2) hold. The atom's data and id are ARP's recipe
 * (lib/item-address.ts): ONE TOOL = ONE ATOM, never a second shape.
 *
 * CURVE (Etap 10a, thesis P7): every new Trust position — the deposit and the
 * triple-creating deposit alike — goes on TRUST_CURVE_ID (lib/curves.ts), the
 * Offset Progressive Curve. A missing context atom is still created on the
 * protocol's default curve: an atom is not a Trust position.
 */

import { MultiVaultAbi } from '@0xintuition/protocol'
import { ATTEST_CHAIN_ID } from './attest-gate'
import { formatEther, stringToHex, type Hex, type PublicClient } from 'viem'
import { calculateAtomId as sdkCalculateAtomId } from '@0xintuition/sdk'
import {
  createItemAtom,
  createSimpleAtom,
  createTriple,
  depositToVault,
  getFeeConfig,
  feeProxyCreationQuote,
  feeProxyDepositQuote,
  feePartsOf,
  type FeeProxyQuote,
  FeeReadError,
  getMultiVaultAddress,
  isFeeProxyApproved,
  FEE_PROXY_ADDRESS,
  getContractMinimums,
  MinimumsReadError,
  type WriteConfig,
  DEPOSIT_GAS,
  CREATE_TRIPLE_GAS,
  CREATE_ATOM_GAS,
  ITEM_ATOM_GAS,
  FEE_PROXY_APPROVAL_GAS,
} from './intuition'
import { IS_SKILLED_IN, type CanonicalDomainDef } from './canonical-domains'
import { TRUST_CURVE_ID } from './curves'
import {
  trustingFor, TRUST_TESTNET_ONLY, FEE_UNREAD, TRUST_NO_FUNDS, TRUST_AMOUNT_INVALID,
  ITEM_PUBLISHING, ITEM_CREATING, ITEM_PIN_UNAVAILABLE, ITEM_PIN_MISMATCH, ITEM_PIN_REFUSED,
  ON_OTHER_SIDE, YOU_ARE_AGAINST_REDEEM_FIRST, SIDE_UNREAD, MINIMUMS_UNREAD, trustBelowMinimum,
} from './people-copy'
import { readWalletSides } from './statement-sides'
import { atomIdOfUri, toolAtomUri } from './item-address'

// ─── Errors ──────────────────────────────────────────────────────────────────

export type AttestErrorCode =
  | 'WRONG_NETWORK'        // chainId !== Intuition Testnet — refused before any tx
  | 'WALLET_NOT_CONNECTED'
  | 'AGENT_NOT_FOUND'      // agent atom not on-chain (bad link / not registered)
  | 'INVALID_STAKE'
  | 'PAYLOAD_MISMATCH'     // registry payload does not hash to registry termId
  | 'USER_REJECTED'
  | 'INSUFFICIENT_FUNDS'
  | 'TX_FAILED'
  | 'FEE_UNREAD'           // the FeeProxy fee couldn't be read: nothing is signed, nothing is guessed
  | 'PIN_UNAVAILABLE'      // a new item's document couldn't be pinned: nothing is signed
  | 'PIN_MISMATCH'         // the pinned document's URI is not the derived one: nothing is signed
  | 'PIN_REFUSED'          // our server will not pin this address (a typo, an address we can't use)
  | 'ON_OTHER_SIDE'        // Etap 11: the wallet holds the statement's other side — redeem that first; nothing is signed
  | 'PLAN_CHANGED'         // Etap 11: the steps are no longer the ones the dialog named — nothing is signed
  | 'READ_FAILED'          // a read the plan depends on failed: nothing is signed, nothing is guessed

/** Which write in the plan a TX_FAILED error came from. */
export type AttestStep = 'create_atom' | 'create_triple' | 'deposit' | 'redeem'

export class AttestError extends Error {
  constructor(
    public readonly code: AttestErrorCode,
    message: string,
    public readonly step?: AttestStep,
  ) {
    super(message)
    this.name = 'AttestError'
  }
}

/**
 * The write rails (createSimpleAtom / createTriple) return a tx hash without
 * asserting receipt status — a reverted tx would otherwise surface as
 * success. Re-verify here for every rails call, uniformly, without touching
 * the rails themselves.
 */
export async function assertTxSucceeded(
  publicClient: PublicClient,
  hash: `0x${string}`,
  step: AttestStep,
): Promise<void> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if ((receipt as { status?: string }).status !== 'success') {
    throw new AttestError('TX_FAILED', `Transaction reverted on-chain during ${step}.`, step)
  }
}

/** Map raw wallet/RPC errors to a clean, user-facing AttestError. */
export function mapWriteError(err: unknown): AttestError {
  if (err instanceof AttestError) return err
  if (err instanceof FeeReadError) return new AttestError('FEE_UNREAD', FEE_UNREAD)
  if (err instanceof MinimumsReadError) return new AttestError('READ_FAILED', MINIMUMS_UNREAD)
  const msg = err instanceof Error ? err.message : String(err)
  const lower = msg.toLowerCase()
  if (lower.includes('user rejected') || lower.includes('user denied') || lower.includes('rejected the request')) {
    return new AttestError('USER_REJECTED', 'Transaction rejected in wallet.')
  }
  if (lower.includes('insufficient funds') || lower.includes('exceeds the balance')) {
    return new AttestError('INSUFFICIENT_FUNDS', TRUST_NO_FUNDS)
  }
  // The contract's own refusal of a wallet that holds the other side (one curve only; the app's
  // read in lib/statement-sides.ts covers every curve and comes first).
  if (lower.includes('hascounterstake')) {
    return new AttestError('ON_OTHER_SIDE', ON_OTHER_SIDE)
  }
  return new AttestError('TX_FAILED', msg || 'Transaction failed')
}

// ─── Network guard ───────────────────────────────────────────────────────────

// The SDK's testnet id, defined once in lib/attest-gate.ts (the steps before signing read it too).
export { ATTEST_CHAIN_ID }

/**
 * Hard guard: refuse to build any transaction unless the chainId is the
 * Intuition TESTNET. Called with BOTH walletClient and publicClient chain ids.
 * `undefined` (unknown chain) is refused too — fail closed, not open.
 */
export function assertTestnet(chainId: number | undefined, source: string): void {
  if (chainId !== ATTEST_CHAIN_ID) {
    throw new AttestError(
      'WRONG_NETWORK',
      `${TRUST_TESTNET_ONLY} ${source} is on chain ${chainId ?? 'unknown'}, expected Intuition Testnet (${ATTEST_CHAIN_ID}).`
    )
  }
}

// ─── Plan resolution (read-only, no wallet needed) ───────────────────────────

export type AttestPath = 'deposit' | 'create_triple' | 'create_atoms_and_triple'

/** The subject, when it is an item named by its address (Etap 10b): what its atom is made of. */
export interface ItemSubject {
  /** The address — the atom's label: the normalised URL without `https://`. */
  address: string
  /** The atom's data: `ipfs://<cid>` of the Thing document, derived from the address. */
  atomUri: string
}

export interface AttestPlan {
  path: AttestPath
  /** Deterministic triple term_id (from MultiVault.calculateTripleId). */
  tripleId: `0x${string}`
  /** Registry atoms that must be minted first (domain and/or predicate). */
  missingAtoms: CanonicalDomainDef[]
  /**
   * Etap 10b — the subject is an item whose atom does not exist yet: it is created first, by this
   * person (one extra signature). Absent / null = the subject exists.
   */
  newItem?: ItemSubject | null
}

/**
 * An item's atom is only ever the recipe's: the URI must be the one its address derives, and the
 * id the one that URI hashes to. Pure — checked before any RPC call and again before any signature.
 */
export function assertItemSubject(item: ItemSubject, termId: `0x${string}`): void {
  let derived: string
  try {
    derived = toolAtomUri(`https://${item.address}`)
  } catch {
    throw new AttestError('PAYLOAD_MISMATCH', `"${item.address}" is not an address an item can be named by.`)
  }
  if (derived !== item.atomUri || atomIdOfUri(item.atomUri).toLowerCase() !== termId.toLowerCase()) {
    throw new AttestError('PAYLOAD_MISMATCH', `The atom of "${item.address}" is not the one its address derives. Refusing to create it.`)
  }
}

/**
 * Resolve which path an attestation will take — pure on-chain reads
 * (no indexer, no lag, no tx). Also used by the UI for the honest
 * pre-signing cost preview.
 */
/** term_id shape: 0x + 64 hex chars (bytes32). */
const TERM_ID_RE = /^0x[0-9a-fA-F]{64}$/

export async function resolveAttestPlan(
  publicClient: PublicClient,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  /** Etap 10b — the subject is an item named by its address: when its atom is missing, the plan creates it. */
  item?: ItemSubject | null,
): Promise<AttestPlan> {
  assertTestnet(publicClient.chain?.id, 'RPC client')
  if (item) assertItemSubject(item, agentTermId)
  // agentTermId typically comes from a URL param — validate before any RPC call
  if (!TERM_ID_RE.test(agentTermId)) {
    throw new AttestError('AGENT_NOT_FOUND', `Invalid agent id "${agentTermId}" — expected a bytes32 term_id.`)
  }
  const mvAddress = getMultiVaultAddress(publicClient.chain?.id)

  const tripleId = await publicClient.readContract({
    address: mvAddress,
    abi: MultiVaultAbi,
    functionName: 'calculateTripleId',
    args: [agentTermId, IS_SKILLED_IN.termId, domain.termId],
  }) as `0x${string}`

  const isCreated = (id: `0x${string}`) =>
    publicClient.readContract({
      address: mvAddress,
      abi: MultiVaultAbi,
      functionName: 'isTermCreated',
      args: [id],
    }) as Promise<boolean>

  const [agentExists, tripleExists, domainExists, predicateExists] = await Promise.all([
    isCreated(agentTermId),
    isCreated(tripleId),
    isCreated(domain.termId),
    isCreated(IS_SKILLED_IN.termId),
  ])

  // An agent that is not on-chain is an error. An item that is not is the first statement about it.
  if (!agentExists && !item) {
    throw new AttestError('AGENT_NOT_FOUND', 'Agent atom not found on-chain — is this agent registered on the testnet?')
  }
  const newItem = agentExists ? null : item ?? null

  if (tripleExists) {
    return { path: 'deposit', tripleId, missingAtoms: [], newItem: null }
  }

  const missingAtoms: CanonicalDomainDef[] = []
  if (!domainExists) missingAtoms.push(domain)
  if (!predicateExists) missingAtoms.push(IS_SKILLED_IN) // never on current testnet (verified); belt & braces

  return {
    path: missingAtoms.length > 0 ? 'create_atoms_and_triple' : 'create_triple',
    tripleId,
    missingAtoms,
    newItem,
  }
}

// ─── Honest cost preview (displayed BEFORE signing = what is charged) ────────

export interface AttestCostPreview {
  /** The user's stake — what lands in the triple vault. */
  stakeWei: bigint
  /** Protocol creation costs + registry default deposits on new atoms (0 on deposit path). */
  creationCostWei: bigint
  /** Sum of FeeProxy fixed fees across all txs of the plan. */
  fixedFeeWei: bigint
  /** Sum of FeeProxy percentage fees (2.5% bps) across all txs of the plan. */
  percentageFeeWei: bigint
  /** Exactly what leaves the wallet (excl. gas): stake + creation + fees. */
  totalWei: bigint
  /**
   * Etap 10b — everything the extra signature for a new item carries (the atom's cost and the fee
   * on it), already inside the sums above. 0n = the item exists; no extra signature.
   */
  newItemWei: bigint
  /**
   * Etap 14g — the smallest deposit the contract takes, read with the costs above. An amount under
   * it is refused by the contract: the dialog says so and cannot sign.
   */
  minDepositWei: bigint
  /** Number of transactions the user will sign (excl. one-time approval). */
  txCount: number
  /** True when this wallet has no cached FeeProxy DEPOSIT approval yet — an
   *  extra one-time approval transaction will be prompted before the first
   *  signature below. */
  approvalPending: boolean
  /**
   * Etap 14j — the gas every signature of the plan is sent with, added up (the explicit budgets of
   * lib/intuition.ts, the one-time approval included when it is still to come). Times the chain's
   * gas price it is the margin a wallet needs on top of `totalWei` (lib/enough-balance.ts).
   */
  gasLimit: bigint
}

/**
 * Compute the exact total the wallet will be charged for a plan, using the
 * SAME answers the write path sends: the FeeProxy's own `getTotalCreationCost` /
 * `getTotalDepositCost` per transaction (Etap 14i), never a formula of ours.
 *
 * @param userAddress — optional; when given, flags `approvalPending` off the
 *   same cache `ensureFeeProxyApproved` reads (read-only, no logic change).
 */
export async function previewAttestCost(
  publicClient: PublicClient,
  plan: AttestPlan,
  stakeWei: bigint,
  userAddress?: `0x${string}`,
): Promise<AttestCostPreview> {
  assertTestnet(publicClient.chain?.id, 'RPC client')
  // The live fee, or no preview at all: the dialog then says so and can't sign.
  const fees = await getFeeConfig(publicClient).catch(() => { throw new AttestError('FEE_UNREAD', FEE_UNREAD) })
  // The contract's minimum deposit and creation costs, read (kept a minute, as the fee is) or no preview.
  const { minDepositWei, atomCostWei: atomCost, tripleCostWei: tripleCost } = await getContractMinimums(publicClient)
    .catch(() => { throw new AttestError('READ_FAILED', MINIMUMS_UNREAD) })

  let creationCostWei = 0n
  let fixedFeeWei = 0n
  let percentageFeeWei = 0n
  let txCount = 0
  let newItemWei = 0n
  let gasLimit = 0n

  /** One FeeProxy transaction: the contract's own answer for it; its fee is added to the sums. */
  const viaProxy = async (quote: Promise<FeeProxyQuote>, depositedWei: bigint): Promise<bigint> => {
    const q = await quote.catch(() => { throw new AttestError('FEE_UNREAD', FEE_UNREAD) })
    const parts = feePartsOf(q, depositedWei, fees)
    fixedFeeWei += parts.fixedFee
    percentageFeeWei += parts.percentageFee
    txCount++
    return q.valueWei
  }

  if (plan.path === 'deposit') {
    await viaProxy(feeProxyDepositQuote(publicClient, stakeWei), stakeWei)
    gasLimit += DEPOSIT_GAS
  } else {
    // The item's own atom (createItemAtom): its creation cost and nothing deposited, so no fee.
    if (plan.newItem) {
      creationCostWei += atomCost
      newItemWei = await viaProxy(feeProxyCreationQuote(publicClient, atomCost, [0n]), 0n)
      gasLimit += ITEM_ATOM_GAS
    }

    // One createAtoms tx per missing atom (createSimpleAtom), each with the contract's
    // minimum deposit on it: the fee is on that deposit.
    for (let i = 0; i < plan.missingAtoms.length; i++) {
      creationCostWei += atomCost + minDepositWei
      await viaProxy(feeProxyCreationQuote(publicClient, atomCost, [minDepositWei]), minDepositWei)
      gasLimit += CREATE_ATOM_GAS
    }

    // createTriples tx: the person's amount rides along as the triple's deposit; the fee is on it.
    creationCostWei += tripleCost
    await viaProxy(feeProxyCreationQuote(publicClient, tripleCost, [stakeWei]), stakeWei)
    gasLimit += CREATE_TRIPLE_GAS
  }
  const approvalPending = userAddress ? !isFeeProxyApproved(userAddress) : false
  if (approvalPending) gasLimit += FEE_PROXY_APPROVAL_GAS

  return {
    stakeWei,
    creationCostWei,
    fixedFeeWei,
    percentageFeeWei,
    totalWei: stakeWei + creationCostWei + fixedFeeWei + percentageFeeWei,
    newItemWei,
    minDepositWei,
    txCount,
    approvalPending,
    gasLimit,
  }
}

// ─── Attest (write path — user wallet signs everything) ─────────────────────

export interface AttestResult {
  tripleId: `0x${string}`
  transactionHash: `0x${string}`
  path: AttestPath
}

/** Pin a new item's document and answer with the URI it was pinned under. Throws AttestError when it can't. */
export type PinItem = (item: ItemSubject) => Promise<string>

/**
 * The app's pin: our own server derives the document from the address (it is never sent bytes)
 * and pins it — POST /api/items/pin. 503 = no pin right now; 502 = pinned under another URI;
 * anything else it refuses is an address it will not put on the list.
 */
export const pinItemViaServer: PinItem = async (item) => {
  let res: Response
  try {
    res = await fetch('/api/items/pin', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: item.address }),
    })
  } catch {
    throw new AttestError('PIN_UNAVAILABLE', ITEM_PIN_UNAVAILABLE)
  }
  const body = await res.json().catch(() => null) as { data?: { uri?: unknown } } | null
  if (res.status === 200 && typeof body?.data?.uri === 'string') return body.data.uri
  if (res.status === 502) throw new AttestError('PIN_MISMATCH', ITEM_PIN_MISMATCH)
  if (res.status === 400 || res.status === 404 || res.status === 409 || res.status === 422) throw new AttestError('PIN_REFUSED', ITEM_PIN_REFUSED)
  throw new AttestError('PIN_UNAVAILABLE', ITEM_PIN_UNAVAILABLE)
}

/**
 * A new item (Etap 10b): its document is pinned and the URI compared BEFORE the first wallet
 * window. Unpinned, or pinned under any other URI → stop; nothing has been signed. Then its atom,
 * one signature. Nothing to do when the item exists.
 */
export async function createItemFirst(
  config: WriteConfig,
  plan: Pick<AttestPlan, 'newItem'>,
  agentTermId: `0x${string}`,
  opts: { pin?: PinItem },
  onProgress?: (step: string) => void,
  creating: string = ITEM_CREATING,
): Promise<void> {
  if (!plan.newItem) return
  assertItemSubject(plan.newItem, agentTermId)
  onProgress?.(ITEM_PUBLISHING)
  const pinned = await (opts.pin ?? pinItemViaServer)(plan.newItem)
  if (pinned !== plan.newItem.atomUri) throw new AttestError('PIN_MISMATCH', ITEM_PIN_MISMATCH)
  onProgress?.(creating)
  const created = await createItemAtom(config, plan.newItem.atomUri)
  if (created.termId.toLowerCase() !== agentTermId.toLowerCase()) {
    // Unreachable given the checks above; fail loudly if the rails drift.
    throw new AttestError('PAYLOAD_MISMATCH', `Created term_id ${created.termId} != the item's ${agentTermId}.`)
  }
  await assertTxSucceeded(config.publicClient, created.transactionHash, 'create_atom')
}

/** Create missing registry atoms (trust context and/or predicate), one signature each. */
export async function createRegistryAtoms(
  config: WriteConfig,
  plan: Pick<AttestPlan, 'missingAtoms'>,
  onProgress?: (step: string) => void,
): Promise<void> {
  for (const atom of plan.missingAtoms) {
    // Determinism check — pure hash, no tx. Refuse rather than mint a stray atom.
    const computed = sdkCalculateAtomId(stringToHex(atom.payload) as Hex) as `0x${string}`
    if (computed !== atom.termId) {
      throw new AttestError(
        'PAYLOAD_MISMATCH',
        `Registry payload for "${atom.label}" hashes to ${computed}, expected ${atom.termId}. Refusing to mint.`
      )
    }
    onProgress?.(`Creating "${atom.label}" atom on testnet (one-time)…`)
    const result = await createSimpleAtom(config, atom.payload)
    if (result.termId !== atom.termId) {
      // Should be unreachable given the pre-check; fail loudly if rails drift.
      throw new AttestError('PAYLOAD_MISMATCH', `Minted term_id ${result.termId} != registry ${atom.termId} for "${atom.label}".`)
    }
    await assertTxSucceeded(config.publicClient, result.transactionHash, 'create_atom')
  }
}

/**
 * Execute an attestation: [agent] — is skilled in — [domain] + stake.
 * Find-or-create-then-stake; see module header for paths + invariants.
 */
export async function attestAgentSkill(
  config: WriteConfig,
  agentTermId: `0x${string}`,
  domain: CanonicalDomainDef,
  stakeWei: bigint,
  onProgress?: (step: string) => void,
  /** Etap 10b — the subject is an item named by its address; `pin` is the app's unless a test hands one in. */
  opts: { item?: ItemSubject | null; pin?: PinItem } = {},
): Promise<AttestResult> {
  // Guards — all BEFORE any tx is built
  if (!config.walletClient.account?.address) {
    throw new AttestError('WALLET_NOT_CONNECTED', 'Connect your wallet first.')
  }
  assertTestnet(config.walletClient.chain?.id, 'Wallet')
  assertTestnet(config.publicClient.chain?.id, 'RPC client')
  if (stakeWei <= 0n) {
    throw new AttestError('INVALID_STAKE', TRUST_AMOUNT_INVALID)
  }

  onProgress?.('Checking on-chain state…')
  const plan = await resolveAttestPlan(config.publicClient, agentTermId, domain, opts.item)

  try {
    // The fee before any wallet window: unreadable → FEE_UNREAD, and nothing is signed.
    await getFeeConfig(config.publicClient)
    // The contract's minimum deposit, read now: an amount under it is refused here, not by a revert.
    const { minDepositWei } = await getContractMinimums(config.publicClient)
    if (stakeWei < minDepositWei) throw new AttestError('INVALID_STAKE', trustBelowMinimum(formatEther(minDepositWei)))

    // One wallet, one side (Etap 11): a wallet that is against this statement, on any curve,
    // redeems that first. Read from the chain before any wallet window; a failed read signs nothing.
    if (plan.path === 'deposit') {
      const sides = await readWalletSides(config.publicClient, config.walletClient.account.address, plan.tripleId)
        .catch(() => { throw new AttestError('READ_FAILED', SIDE_UNREAD) })
      if (sides.againstShares > 0n) throw new AttestError('ON_OTHER_SIDE', YOU_ARE_AGAINST_REDEEM_FIRST)
    }

    await createItemFirst(config, plan, agentTermId, opts, onProgress)
    if (plan.path === 'deposit') {
      // Triple exists — stake into its vault (FeeProxy, slippage-guarded).
      onProgress?.(trustingFor(domain.label))
      const { transactionHash } = await depositToVault(config, plan.tripleId, stakeWei, undefined, TRUST_CURVE_ID)
      await assertTxSucceeded(config.publicClient, transactionHash, 'deposit')
      return { tripleId: plan.tripleId, transactionHash, path: plan.path }
    }

    await createRegistryAtoms(config, plan, onProgress)

    // Create the triple — the user's stake IS the triple deposit (1 tx).
    onProgress?.(trustingFor(domain.label))
    const { transactionHash } = await createTriple(
      config,
      agentTermId,
      IS_SKILLED_IN.termId,
      domain.termId,
      stakeWei,
      TRUST_CURVE_ID,
    )
    await assertTxSucceeded(config.publicClient, transactionHash, 'create_triple')
    return { tripleId: plan.tripleId, transactionHash, path: plan.path }
  } catch (err) {
    throw mapWriteError(err)
  }
}
