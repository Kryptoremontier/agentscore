/**
 * Etap 11 — Against, "it didn't work for me" (thesis §4): the write path of the statement's other
 * side. What is pinned here:
 *
 *  - which signatures an Against takes is the contract's answer (1, 3, or 3 + the item's atom),
 *    and the numbers are the ones measured on testnet 13579 with scripts/simulate-first-against.ts;
 *  - every signature and the whole cost are known before the first wallet window;
 *  - one wallet, one side: a wallet that trusts the statement, on any curve, is never taken to the
 *    other side, and a wallet that is against it is never taken to Trust;
 *  - the steps signed are the steps shown; a stop in the middle says what is where;
 *  - the module adds no write of its own, and the run that built it sent nothing.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { decodeFunctionData, encodeFunctionResult, encodeErrorResult, parseEther, type Abi, type PublicClient, type WalletClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'

vi.mock('../intuition', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../intuition')>()
  return {
    ...actual,
    createSimpleAtom: vi.fn(),
    createItemAtom: vi.fn(),
    createTriple: vi.fn(),
    depositToVault: vi.fn(),
    redeemFromVault: vi.fn(),
    // What the FeeProxy answered on testnet on 2026-12-09: no fixed fee, 2.5%.
    getFeeConfig: vi.fn(async () => ({ fixedFee: 0n, bps: 250n })),
    isFeeProxyApproved: vi.fn(() => true),
  }
})

import {
  resolveAgainstPlan, previewAgainstCost, previewEarlyAgainst, againstAgentSkill, trustsIt,
  againstSignatureCount, type AgainstPlan,
} from '../against-service'
import { attestAgentSkill, AttestError, mapWriteError } from '../attest-service'
import { readWalletSides } from '../statement-sides'
import { simulateCalls } from '../early-trust'
import { createTriple, depositToVault, redeemFromVault, createItemAtom, getMultiVaultAddress, resetContractMinimumsCacheForTests, type WriteConfig } from '../intuition'
import { rowsFromIndex, withdrawTrust, placeOf, type YourTrustRow } from '../your-trust'
import { YourTrustView, rowKey } from '../../components/trust/YourTrust'
import { EarlyTrustLines } from '../../components/attest/EarlyTrust'
import { backAmount, costAmount } from '../../components/attest/AttestCost'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_CURVE_ID } from '../curves'
import { itemOfAddress } from '../item-address'
import * as copy from '../people-copy'
import { feeProxyAnswer } from './fee-proxy-fake'

const SRC = path.join(__dirname, '..', '..')
const ROOT = path.join(SRC, '..')
const raw = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const code = (f: string) => raw(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const MV = MultiVaultAbi as Abi
const MULTIVAULT = getMultiVaultAddress(13579)
const REGISTRY = '0x2AFC4949Dd3664219AA2c20133771658E93892A1'
const ME = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C' as const
// Luda — is skilled in — AI / Coding: a statement people trusted before Etap 10a (curve 1 only).
const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a' as const
const TRIPLE = '0xad49d67057f1da418b93346acaa44246772c00a59706e362a5ed42aa20c7fce9' as const
const COUNTER = '0xf5a5feed17e0816596be6460089067cf01263fb1e384d68500cfa5325c087008' as const
const CODING = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'AI / Coding')!
const STAKE = parseEther('0.04')
const BLOCK = 9_715_699n

// Measured on testnet 13579, block 9,715,699 (scripts/simulate-first-against.ts).
const ATOM_COST = 1_000_000_001_000_000n   // 0.001000000001
const TRIPLE_COST = 1_000_000_002_000_000n // 0.001000000002
const OPENING_BACK = 980_099_998_039_796n      // what the redeem of the 0.001 pays back
const OPENING_SHARES = 989_021_833_830_227n
const AGAINST_SHARES = 38_144_961_882_877_530n // 0.04 tTRUST on the counter-triple, curve 2
const AGAINST_NOW = 39_203_999_999_999_998n
// The contract's minimum deposit at that block. It is read (generalConfig), so the mock answers it;
// the Etap 14g tests below answer today's values instead and the same code follows them.
const MIN_THEN = parseEther('0.001')
/** What the dialog showed, as againstAgentSkill is told it. */
const SHOWN = {
  direct: { shape: 'direct', opening: false },
  open_side: { shape: 'open_side', opening: true },
  create_statement: { shape: 'create_statement', opening: true },
  create_bare: { shape: 'create_statement', opening: false },
} as const

interface Sim { from: string; to: string; value: string; data: `0x${string}` }
interface Chain {
  /** Which terms exist. */
  exists?: Record<string, boolean>
  /** What the contract answers to a deposit on the counter-triple before the side is opened. */
  counter?: 'ok' | 'MultiVault_CannotDirectlyInitializeCounterTriple' | 'MultiVault_HasCounterStake' | 'MultiVault_DepositBelowMinimumDeposit'
  /** getShares(account, term, curve). */
  shares?: (term: string, curve: bigint) => bigint
  failRead?: string
  simulateFails?: boolean
  /** generalConfig().minDeposit, getAtomCost(), getTripleCost(): the contract's settings. */
  min?: bigint
  atomCost?: bigint
  tripleCost?: bigint
}

function chain(o: Chain = {}) {
  const exists = o.exists ?? { [LUDA]: true, [TRIPLE]: true, [CODING.termId]: true, [IS_SKILLED_IN.termId]: true }
  const sims: Sim[][] = []
  const request = vi.fn(async ({ params }: { method: string; params: [{ blockStateCalls: Array<{ calls: Sim[] }> }, string] }) => {
    if (o.simulateFails) throw new Error('rpc down')
    const calls = params[0].blockStateCalls[0].calls
    sims.push(calls)
    let opened = false   // someone put tTRUST on the statement's curve 2 inside this block
    let holding = false  // …and this wallet still holds it
    return [{
      calls: calls.map((c) => {
        const { functionName, args } = decodeFunctionData({ abi: MV, data: c.data })
        const ok = (result: unknown) => ({ status: '0x1', returnData: encodeFunctionResult({ abi: MV, functionName, result: result as never }) })
        const revert = (errorName: string) => ({ status: '0x0', returnData: '0x', error: { message: 'execution reverted', data: encodeErrorResult({ abi: MV, errorName } as never) } })
        if (functionName === 'deposit') {
          const term = (args as readonly unknown[])[1] as string
          if (term.toLowerCase() === COUNTER) {
            if (holding) return revert('MultiVault_HasCounterStake')
            if (!opened && (o.counter ?? 'ok') !== 'ok') return revert(o.counter!)
            return ok(AGAINST_SHARES)
          }
          opened = true
          holding = true
          return ok(OPENING_SHARES)
        }
        if (functionName === 'redeem') { holding = false; return ok(OPENING_BACK) }
        if (functionName === 'previewRedeem') {
          const term = (args as readonly unknown[])[0] as string
          return term.toLowerCase() === COUNTER ? ok([AGAINST_NOW, AGAINST_SHARES]) : ok([OPENING_BACK, OPENING_SHARES])
        }
        if (functionName === 'convertToAssets') return ok(STAKE)
        return ok([TRIPLE]) // createAtoms / createTriples: bytes32[]
      }),
    }]
  })
  const readContract = vi.fn(async ({ address, functionName, args }: { address: string; functionName: string; args?: readonly unknown[] }) => {
    if (functionName === o.failRead) throw new Error('rpc down')
    if (address === REGISTRY) return 33_160_000_000_000_000n
    const asked = feeProxyAnswer(functionName, args)
    if (asked !== undefined) return asked
    if (functionName === 'calculateTripleId') return TRIPLE
    if (functionName === 'getCounterIdFromTripleId') return COUNTER
    if (functionName === 'isTermCreated') return !!exists[args![0] as string]
    if (functionName === 'getShares') return o.shares?.(args![1] as string, args![2] as bigint) ?? 0n
    if (functionName === 'getAtomCost') return o.atomCost ?? ATOM_COST
    if (functionName === 'getTripleCost') return o.tripleCost ?? TRIPLE_COST
    if (functionName === 'generalConfig') return [ME, ME, 10_000n, ME, o.min ?? MIN_THEN, 1_000_000n, 1_000n, 0n]
    if (functionName === 'getBondingCurveConfig') return { registry: REGISTRY, defaultCurveId: 1n }
    throw new Error(`unexpected read ${functionName}`)
  })
  const client = {
    chain: { id: 13579 }, request, readContract,
    getBlockNumber: vi.fn(async () => BLOCK),
    waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' })),
  }
  return { client: client as unknown as PublicClient, sims, readContract, request }
}

const config = (client: PublicClient): WriteConfig => ({
  walletClient: { account: { address: ME }, chain: { id: 13579 } } as unknown as WalletClient,
  publicClient: client,
  address: MULTIVAULT,
})
const names = (sims: Sim[][]) => sims.map((s) => s.map((c) => decodeFunctionData({ abi: MV, data: c.data }).functionName))
const rail = (fn: unknown) => fn as ReturnType<typeof vi.fn>
/** The order the rails were called in, by name. */
const order = () => [
  ...rail(createItemAtom).mock.invocationCallOrder.map((n) => [n, 'createItemAtom'] as const),
  ...rail(createTriple).mock.invocationCallOrder.map((n) => [n, 'createTriple'] as const),
  ...rail(depositToVault).mock.invocationCallOrder.map((n) => [n, 'depositToVault'] as const),
  ...rail(redeemFromVault).mock.invocationCallOrder.map((n) => [n, 'redeemFromVault'] as const),
].sort((a, b) => a[0] - b[0]).map(([, name]) => name)

beforeEach(() => {
  resetContractMinimumsCacheForTests()
  for (const fn of [createItemAtom, createTriple, depositToVault, redeemFromVault]) rail(fn).mockReset()
  rail(createTriple).mockResolvedValue({ transactionHash: '0xcreate' })
  rail(depositToVault).mockResolvedValue({ transactionHash: '0xdeposit' })
  rail(redeemFromVault).mockResolvedValue({ transactionHash: '0xredeem' })
})

describe('which signatures there are is the contract\'s answer', () => {
  it('the side on curve 2 was opened before → the deposit goes as it is: one signature', async () => {
    const { client, sims } = chain({ counter: 'ok' })
    const plan = await resolveAgainstPlan(client, ME, LUDA, CODING)
    expect(plan).toMatchObject({ shape: 'direct', opening: false, tripleId: TRIPLE, counterId: COUNTER, trustShares: 0n })
    // The probe deposits the contract's minimum, read from it: never a number of ours.
    expect(BigInt(sims[0][0].value)).toBe(MIN_THEN)
    // Asked of the contract: a deposit on the counter-triple, on the trust curve, from this wallet. Nothing sent.
    expect(names(sims)).toEqual([['deposit']])
    expect(decodeFunctionData({ abi: MV, data: sims[0][0].data }).args).toEqual([ME, COUNTER, TRUST_CURVE_ID, 0n])
    expect(sims[0][0].from).toBe(ME)
  })
  it('nobody ever deposited on curve 2 → the contract refuses the counter-triple: three signatures', async () => {
    const { client } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    expect(await resolveAgainstPlan(client, ME, LUDA, CODING)).toMatchObject({ shape: 'open_side', opening: true })
  })
  it('nobody has made the statement → it is created first, and whether its side then needs opening is asked too', async () => {
    const missing = { exists: { [LUDA]: true, [CODING.termId]: true, [IS_SKILLED_IN.termId]: true } }
    // The contract takes the Against right after the creation (testnet since 2026-12-15): two signatures.
    const a = chain({ ...missing, counter: 'ok' })
    const plan = await resolveAgainstPlan(a.client, ME, LUDA, CODING)
    expect(plan).toMatchObject({ shape: 'create_statement', opening: false })
    expect(plan.statement.path).toBe('create_triple')
    expect(names(a.sims)).toEqual([['createTriples', 'deposit']])
    expect(againstSignatureCount(plan)).toBe(2)
    // The contract refuses it as it refuses a side never used: the statement is created with the opening deposit.
    const b = chain({ ...missing, counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    const opened = await resolveAgainstPlan(b.client, ME, LUDA, CODING)
    expect(opened).toMatchObject({ shape: 'create_statement', opening: true })
    expect(againstSignatureCount(opened)).toBe(3)
    // Any other answer is no plan.
    await expect(resolveAgainstPlan(chain({ ...missing, counter: 'MultiVault_HasCounterStake' }).client, ME, LUDA, CODING)).rejects.toMatchObject({ code: 'READ_FAILED' })
  })
  it('the contract\'s minimum could not be read → no plan, with its own sentence', async () => {
    await expect(resolveAgainstPlan(chain({ failRead: 'generalConfig' }).client, ME, LUDA, CODING)).rejects.toMatchObject({ code: 'READ_FAILED', message: copy.MINIMUMS_UNREAD })
  })
  it('an answer this module does not know, or a read that failed, is no plan at all', async () => {
    for (const o of [{ counter: 'MultiVault_DepositBelowMinimumDeposit' as const }, { simulateFails: true }, { failRead: 'getShares' }, { failRead: 'getCounterIdFromTripleId' }]) {
      await expect(resolveAgainstPlan(chain(o).client, ME, LUDA, CODING)).rejects.toMatchObject({ code: 'READ_FAILED', message: copy.SIDE_UNREAD })
    }
  })
  it('a reverted call comes back as the contract\'s own error name, never as an exception', async () => {
    const { client } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    const out = await simulateCalls(client, ME, [{ to: MULTIVAULT, abi: MV, fn: 'deposit', args: [ME, COUNTER, 2n, 0n], value: 1n }], BLOCK)
    expect(out).toEqual([{ ok: false, error: 'MultiVault_CannotDirectlyInitializeCounterTriple' }])
  })
})

describe('one wallet, one side', () => {
  it('a wallet that trusts the statement on curve 1 only is on the Trust side: the contract would not have stopped it', async () => {
    // HasCounterStake is per curve. The app reads every curve itself.
    const { client, sims } = chain({ shares: (term, curve) => (term === TRIPLE && curve === 1n ? 5n : 0n) })
    expect(await readWalletSides(client, ME, TRIPLE)).toEqual({ tripleId: TRIPLE, counterId: COUNTER, trustShares: 5n, againstShares: 0n })
    const plan = await resolveAgainstPlan(client, ME, LUDA, CODING)
    expect(trustsIt(plan)).toBe(true)
    expect(sims).toEqual([]) // not even asked: the answer is already no
    await expect(againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.direct)).rejects.toMatchObject({ code: 'ON_OTHER_SIDE', message: 'You trust it. Redeem that first.' })
    expect(order()).toEqual([])
  })
  it('a wallet that is against it, on any curve, is never taken to Trust', async () => {
    for (const curve of [1n, 2n]) {
      const { client } = chain({ shares: (term, c) => (term === COUNTER && c === curve ? 7n : 0n) })
      await expect(attestAgentSkill(config(client), LUDA, CODING, STAKE)).rejects.toMatchObject({ code: 'ON_OTHER_SIDE', message: 'You’re against it. Redeem that first.' })
    }
    expect(order()).toEqual([])
  })
  it('the side could not be read → Trust signs nothing either', async () => {
    const { client } = chain({ failRead: 'getShares' })
    await expect(attestAgentSkill(config(client), LUDA, CODING, STAKE)).rejects.toMatchObject({ code: 'READ_FAILED' })
    expect(order()).toEqual([])
  })
  it('the contract\'s own refusal reads as the same rule', () => {
    expect(mapWriteError(new Error('execution reverted: MultiVault_HasCounterStake()'))).toMatchObject({ code: 'ON_OTHER_SIDE', message: copy.ON_OTHER_SIDE })
  })
  it('the dialog: the side this wallet holds is named, the other one cannot be signed, and the amount field is gone', () => {
    const dialog = code('components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/const blocked: Side \| null = side === 'against'\s*\? \(againstPlan && trustsIt\(againstPlan\) \? 'trust' : null\)\s*: \(heldAgainst === true \? 'against' : null\)/)
    expect(dialog).toMatch(/data-testid="other-side" data-holds=\{blocked\}>\s*<p[^>]*>\{blocked === 'trust' \? YOU_TRUST_REDEEM_FIRST : YOU_ARE_AGAINST_REDEEM_FIRST\}<\/p>/)
    expect(dialog).toMatch(/\{domain && !blocked && \(\s*<div>\s*<div className="flex items-center justify-between gap-3">\s*<label htmlFor=\{`trust-amount-\$\{agentId\}`\}/)
    // The foot's box is gone with it, and the button cannot be pressed.
    expect(dialog).toMatch(/\{domain && !blocked && \(\s*<label[^>]*data-testid="used-it">/)
    expect(dialog).toMatch(/disabled=\{!domain \|\| !stakeWei \|\| !usedIt \|\| !!blocked \|\|/)
    expect(dialog).toMatch(/if \(!walletClient \|\| !publicClient \|\| !domain \|\| !stakeWei \|\| !usedIt \|\| blocked \|\| enough\.status !== 'enough'\) return/)
    expect(copy.YOU_TRUST_REDEEM_FIRST).toBe('You trust it. Redeem that first.')
  })
})

describe('every signature and the whole cost, before the first wallet window', () => {
  const plan = (shape: AgainstPlan['shape'], statement: Partial<AgainstPlan['statement']> = {}): AgainstPlan => ({
    shape, opening: shape !== 'direct', tripleId: TRIPLE, counterId: COUNTER, trustShares: 0n,
    statement: { path: shape === 'create_statement' ? 'create_triple' : 'deposit', tripleId: TRIPLE, missingAtoms: [], newItem: null, ...statement },
  })

  it('direct: one signature, the amount and the FeeProxy\'s fee on it', async () => {
    const { client, sims } = chain()
    const cost = await previewAgainstCost(client, ME, LUDA, CODING, plan('direct'), STAKE)
    expect(cost.signatures).toEqual([{ kind: 'against', sendsWei: parseEther('0.041'), backWei: 0n }])
    expect(cost).toMatchObject({ stakeWei: STAKE, creationCostWei: 0n, openingWei: 0n, backWei: 0n, totalWei: parseEther('0.041'), netWei: parseEther('0.041'), txCount: 1 })
    expect(sims).toEqual([]) // nothing to simulate: nothing comes back
    // Etap 14j: the gas of every signature, and of the one-time approval while it is still to come.
    expect(cost.gasLimit).toBe(700_000n + (cost.approvalPending ? 100_000n : 0n))
  })
  it('the first Against on a statement of curve 1: three signatures, as measured on testnet', async () => {
    const { client, sims } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    const cost = await previewAgainstCost(client, ME, LUDA, CODING, plan('open_side'), STAKE)
    expect(cost.signatures).toEqual([
      { kind: 'open_side', sendsWei: parseEther('0.001025'), backWei: 0n },
      { kind: 'redeem', sendsWei: 0n, backWei: OPENING_BACK },
      { kind: 'against', sendsWei: parseEther('0.041'), backWei: 0n },
    ])
    // 0.042025 leaves the wallet, 0.00098… comes back: 0.0410449… in the end (two deposits: the fee is on both).
    expect(cost.totalWei).toBe(42_025_000_000_000_000n)
    expect(cost.backWei).toBe(OPENING_BACK)
    expect(cost.netWei).toBe(41_044_900_001_960_204n)
    expect(cost.totalWei).toBe(cost.signatures.reduce((sum, s) => sum + s.sendsWei, 0n))
    expect(cost.openingWei).toBe(MIN_THEN)
    expect(cost.gasLimit).toBe(3n * 700_000n + (cost.approvalPending ? 100_000n : 0n))
    expect(cost.minDepositWei).toBe(MIN_THEN)
    // What comes back is the contract's previewRedeem in the state right after the opening deposit.
    expect(names(sims)).toEqual([['deposit'], ['deposit', 'previewRedeem']])
    expect(decodeFunctionData({ abi: MV, data: sims[1][1].data }).args).toEqual([TRIPLE, TRUST_CURVE_ID, OPENING_SHARES])
  })
  it('a seed item nobody has spoken about: its atom, the statement, the redeem, the Against — four signatures', async () => {
    const item = itemOfAddress('https://github.com/modelcontextprotocol/servers')
    const { client, sims } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    const p = plan('create_statement', { newItem: { address: item.address, atomUri: item.atomUri } })
    const cost = await previewAgainstCost(client, ME, item.atomId, CODING, p, STAKE)
    expect(cost.signatures.map((s) => s.kind)).toEqual(['create_item', 'create_statement', 'redeem', 'against'])
    // What the FeeProxy asks (Etap 14i: its fee is on what is deposited, never on a creation cost):
    // the atom's cost alone · the statement's cost, the opening deposit and 2.5% of the deposit · 0 · 0.041.
    expect(cost.signatures.map((s) => s.sendsWei)).toEqual([ATOM_COST, TRIPLE_COST + MIN_THEN + MIN_THEN / 40n, 0n, 41_000_000_000_000_000n])
    expect(cost.signatures.map((s) => s.sendsWei)).toEqual([1_000_000_001_000_000n, 2_025_000_002_000_000n, 0n, 41_000_000_000_000_000n])
    expect(cost.totalWei).toBe(44_025_000_003_000_000n)
    expect(cost.netWei).toBe(43_044_900_004_960_204n)
    expect(cost.newItemWei).toBe(ATOM_COST)
    expect(cost.txCount).toBe(4)
    // The simulation creates what the app creates, then the opening deposit on curve 2.
    expect(names(sims)[0]).toEqual(['createAtoms', 'createTriples', 'deposit'])
  })
  it('the fee could not be read, or what comes back could not → no cost, so nothing to sign', async () => {
    const { getFeeConfig } = await import('../intuition')
    rail(getFeeConfig).mockRejectedValueOnce(new Error('rpc down'))
    await expect(previewAgainstCost(chain().client, ME, LUDA, CODING, plan('direct'), STAKE)).rejects.toMatchObject({ code: 'FEE_UNREAD' })
    await expect(previewAgainstCost(chain({ simulateFails: true }).client, ME, LUDA, CODING, plan('open_side'), STAKE)).rejects.toMatchObject({ code: 'READ_FAILED' })
  })
  it('being early, for an Against: the two amounts for the counter-triple, in the state the earlier steps leave', async () => {
    const { client, sims } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    const early = await previewEarlyAgainst(client, ME, LUDA, CODING, plan('open_side'), STAKE)
    expect(early.shares).toBe(AGAINST_SHARES)
    expect(early.redeemRightAwayWei).toBe(AGAINST_NOW)
    // The deposit on the counter-triple is simulated after the opening deposit AND its redeem.
    expect(names(sims).at(-1)).toEqual(['deposit', 'redeem', 'deposit', 'previewRedeem', 'convertToAssets'])
    expect(decodeFunctionData({ abi: MV, data: sims.at(-1)![2].data }).args).toEqual([ME, COUNTER, TRUST_CURVE_ID, 0n])
    expect(decodeFunctionData({ abi: MV, data: sims.at(-1)![1].data }).args).toEqual([ME, TRIPLE, TRUST_CURVE_ID, OPENING_SHARES, 0n])
  })
  it('the dialog prints them: one sentence, the list by name, what is gone in the end', () => {
    const dialog = code('components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/againstCost\.signatures\.length > 1 && \(\s*<div[^>]*data-testid="against-signatures" data-signatures=\{againstCost\.signatures\.length\}>\s*<p[^>]*data-testid="first-against-note">\{firstAgainstNote\(againstCost\.signatures\.length, openingAmount\)\}<\/p>/)
    expect(dialog).toMatch(/const openingAmount = againstCost && againstCost\.openingWei > 0n \? formatEther\(againstCost\.openingWei\) : null/)
    expect(dialog).toMatch(/<li key=\{i\} data-testid="against-signature" data-kind=\{sig\.kind\}/)
    expect(dialog).toMatch(/data-testid="against-net"[^>]*>\s*\{againstCost\.backWei > 0n\s*\? againstNetLine\(costAmount\(againstCost\.totalWei\), backAmount\(againstCost\.backWei\), costAmount\(againstCost\.netWei\)\)\s*: againstTotalLine\(costAmount\(againstCost\.totalWei\)\)\}/)
    // The opening amount is a parameter: the sentence prints what the contract's minimum is.
    expect(copy.firstAgainstNote(3, '0.01')).toBe('You’d be the first against it here: the contract first needs 0.01 tTRUST put on the statement and redeemed, so this takes 3 signatures.')
    expect(copy.firstAgainstNote(2, null)).toBe('Nobody has said anything about it here yet: the statement is created first, so this takes 2 signatures.')
    for (const note of [copy.firstAgainstNote(3, '0.01'), copy.firstAgainstNote(2, null)]) expect(note.replace('0.01', 'X').match(/[.!?](\s|$)/g)).toHaveLength(1) // one sentence
    expect(copy.AGAINST_SIGNATURE.open_side(costAmount(parseEther('0.001025')), '0.001')).toBe('Put 0.001 tTRUST on the statement: 0.001025 tTRUST')
    expect(copy.AGAINST_SIGNATURE.create_statement('0.1125', '0.01')).toBe('Create the statement with 0.01 tTRUST on it: 0.1125 tTRUST')
    expect(copy.AGAINST_SIGNATURE.create_statement('0.1025', null)).toBe('Create the statement: 0.1025 tTRUST')
    expect(copy.againstTotalLine('0.246001')).toBe('0.246001 tTRUST in all, plus gas.')
    expect(copy.AGAINST_SIGNATURE.redeem(backAmount(OPENING_BACK))).toBe('Redeem it: 0.00098 tTRUST comes back')
    expect(copy.AGAINST_SIGNATURE.against(costAmount(parseEther('0.041')))).toBe('Against: 0.041 tTRUST')
    expect(copy.againstNetLine(costAmount(42_025_000_000_000_000n), backAmount(OPENING_BACK), costAmount(41_044_900_001_960_204n)))
      .toBe('0.042025 tTRUST goes out, 0.00098 comes back: 0.041045 tTRUST in the end, plus gas.')
    // What is charged rounds up, what comes back rounds down: the line never flatters.
    expect(costAmount(41_044_900_001_960_204n)).toBe('0.041045')
    expect(backAmount(OPENING_BACK)).toBe('0.00098')
  })
})

describe('the sequence the wallet signs', () => {
  it('direct: one deposit on the counter-triple, on the trust curve, through the FeeProxy rail', async () => {
    const { client } = chain()
    const out = await againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.direct)
    expect(order()).toEqual(['depositToVault'])
    expect(rail(depositToVault).mock.calls[0].slice(1)).toEqual([COUNTER, STAKE, undefined, TRUST_CURVE_ID])
    expect(out).toEqual({ tripleId: TRIPLE, counterId: COUNTER, transactionHash: '0xdeposit', shape: 'direct' })
  })
  it('the first Against: the contract\'s minimum on the statement → redeem every share the chain says is held → Against', async () => {
    const { client } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    // After the opening deposit the chain says what the wallet holds; that, and nothing else, is redeemed.
    rail(depositToVault).mockImplementationOnce(async () => {
      rail(client.readContract).mockImplementation(async ({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
        if (functionName === 'getShares') return args![1] === TRIPLE && args![2] === 2n ? OPENING_SHARES : 0n
        throw new Error(`unexpected read ${functionName}`)
      })
      return { transactionHash: '0xopen' }
    })
    const steps: string[] = []
    const out = await againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.open_side, (s) => steps.push(s))
    expect(order()).toEqual(['depositToVault', 'redeemFromVault', 'depositToVault'])
    expect(rail(depositToVault).mock.calls[0].slice(1)).toEqual([TRIPLE, MIN_THEN, undefined, TRUST_CURVE_ID])
    expect(rail(redeemFromVault).mock.calls[0].slice(1)).toEqual([TRIPLE, OPENING_SHARES, ME, TRUST_CURVE_ID])
    expect(rail(depositToVault).mock.calls[1].slice(1)).toEqual([COUNTER, STAKE, undefined, TRUST_CURVE_ID])
    expect(out.shape).toBe('open_side')
    expect(steps.slice(1)).toEqual([
      'Signature 1 of 3: putting the opening amount on the statement…',
      'Signature 2 of 3: redeeming it…',
      'Signature 3 of 3: against it for AI / Coding…',
    ])
  })
  it('nobody made the statement and the contract wants the side opened: created with its minimum on curve 2, redeemed, then the Against', async () => {
    const { client } = chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple', exists: { [LUDA]: true, [CODING.termId]: true, [IS_SKILLED_IN.termId]: true }, shares: (term, curve) => (term === TRIPLE && curve === 2n ? OPENING_SHARES : 0n) })
    // The plan is resolved before the statement exists (nothing held); afterwards the chain holds the opening shares.
    const held = rail(client.readContract).getMockImplementation() as (req: { functionName: string }) => Promise<unknown>
    let created = false
    rail(client.readContract).mockImplementation(async (req: { functionName: string }) => (req.functionName === 'getShares' && !created ? 0n : held(req)))
    rail(createTriple).mockImplementationOnce(async () => { created = true; return { transactionHash: '0xcreate' } })
    await againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.create_statement)
    expect(order()).toEqual(['createTriple', 'redeemFromVault', 'depositToVault'])
    expect(rail(createTriple).mock.calls[0].slice(1)).toEqual([LUDA, IS_SKILLED_IN.termId, CODING.termId, MIN_THEN, TRUST_CURVE_ID])
    expect(rail(redeemFromVault).mock.calls[0].slice(1)).toEqual([TRIPLE, OPENING_SHARES, ME, TRUST_CURVE_ID])
  })
  it('nobody made the statement and the contract takes the Against right after: created with nothing on it, then the Against', async () => {
    const { client } = chain({ counter: 'ok', exists: { [LUDA]: true, [CODING.termId]: true, [IS_SKILLED_IN.termId]: true } })
    const steps: string[] = []
    await againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.create_bare, (s) => steps.push(s))
    expect(order()).toEqual(['createTriple', 'depositToVault'])
    expect(rail(createTriple).mock.calls[0].slice(1)).toEqual([LUDA, IS_SKILLED_IN.termId, CODING.termId, 0n, TRUST_CURVE_ID])
    expect(rail(depositToVault).mock.calls[0].slice(1)).toEqual([COUNTER, STAKE, undefined, TRUST_CURVE_ID])
    expect(steps.slice(1)).toEqual(['Signature 1 of 2: creating the statement…', 'Signature 2 of 2: against it for AI / Coding…'])
    // The dialog showed the opening and the contract no longer asks for it (or the reverse): nothing is signed.
    rail(createTriple).mockClear(); rail(depositToVault).mockClear()
    await expect(againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.create_statement)).rejects.toMatchObject({ code: 'PLAN_CHANGED' })
    expect(order()).toEqual([])
    // It stops after the statement was made: nothing of theirs is on either side.
    rail(depositToVault).mockRejectedValueOnce(new Error('User rejected the request.'))
    const stopped = await againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.create_bare).catch((e) => e) as AttestError
    expect(stopped.message).toContain(copy.AGAINST_STOPPED_REDEEMED)
  })
  it('the steps are no longer the ones the dialog named → nothing is signed', async () => {
    // The dialog showed three signatures; by now somebody opened the side and it is one.
    const { client } = chain({ counter: 'ok' })
    await expect(againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.open_side)).rejects.toMatchObject({ code: 'PLAN_CHANGED', message: copy.AGAINST_PLAN_CHANGED })
    expect(order()).toEqual([])
  })
  it('a stop in the middle says what is where, and what to do', async () => {
    const opened = () => chain({ counter: 'MultiVault_CannotDirectlyInitializeCounterTriple', shares: (term, curve) => (term === TRIPLE && curve === 2n && rail(depositToVault).mock.calls.length > 0 ? OPENING_SHARES : 0n) })
    // The person cancels the redeem: the 0.001 is theirs, on the statement.
    rail(redeemFromVault).mockRejectedValueOnce(new Error('User rejected the request.'))
    const a = await againstAgentSkill(config(opened().client), LUDA, CODING, STAKE, SHOWN.open_side).catch((e) => e) as AttestError
    expect(a).toMatchObject({ code: 'USER_REJECTED' })
    expect(a.message).toContain(copy.AGAINST_STOPPED_OPENED)
    // The redeem went through, the last signature did not: nothing of theirs is on either side.
    rail(depositToVault).mockReset()
    rail(depositToVault).mockResolvedValueOnce({ transactionHash: '0xopen' }).mockRejectedValueOnce(new Error('User rejected the request.'))
    const b = await againstAgentSkill(config(opened().client), LUDA, CODING, STAKE, SHOWN.open_side).catch((e) => e) as AttestError
    expect(b.message).toContain(copy.AGAINST_STOPPED_REDEEMED)
  })
  it('a transaction that reverted is never a success', async () => {
    const { client } = chain()
    rail(client.waitForTransactionReceipt).mockResolvedValueOnce({ status: 'reverted' })
    await expect(againstAgentSkill(config(client), LUDA, CODING, STAKE, SHOWN.direct)).rejects.toMatchObject({ code: 'TX_FAILED', step: 'deposit' })
  })
  it('testnet only, an amount above zero, a connected wallet: refused before any read', async () => {
    const { client, readContract } = chain()
    await expect(againstAgentSkill(config(client), LUDA, CODING, 0n, SHOWN.direct)).rejects.toMatchObject({ code: 'INVALID_STAKE' })
    await expect(againstAgentSkill({ ...config(client), walletClient: { account: { address: ME }, chain: { id: 1 } } as unknown as WalletClient }, LUDA, CODING, STAKE, SHOWN.direct)).rejects.toMatchObject({ code: 'WRONG_NETWORK' })
    await expect(againstAgentSkill({ ...config(client), walletClient: { chain: { id: 13579 } } as unknown as WalletClient }, LUDA, CODING, STAKE, SHOWN.direct)).rejects.toMatchObject({ code: 'WALLET_NOT_CONNECTED' })
    expect(readContract).not.toHaveBeenCalled()
  })
})

describe('Etap 14g: the contract\'s settings are read when they are used, never a constant', () => {
  // Testnet since 2026-12-15 23:42 UTC (block 9,974,186), as scripts/simulate-first-against.ts read them at block 9,988,656.
  const NOW = { min: parseEther('0.01'), atomCost: 100_000_000_001_000_000n, tripleCost: 100_000_000_002_000_000n }
  const bare = (statement: Partial<AgainstPlan['statement']> = {}): AgainstPlan => ({
    shape: 'create_statement', opening: false, tripleId: TRIPLE, counterId: COUNTER, trustShares: 0n,
    statement: { path: 'create_triple', tripleId: TRIPLE, missingAtoms: [], newItem: null, ...statement },
  })
  it('the probe and the opening deposit are the minimum the contract answers', async () => {
    const { client, sims } = chain({ ...NOW, counter: 'MultiVault_CannotDirectlyInitializeCounterTriple' })
    expect((await resolveAgainstPlan(client, ME, LUDA, CODING)).shape).toBe('open_side')
    expect(BigInt(sims[0][0].value)).toBe(NOW.min)
    const cost = await previewAgainstCost(client, ME, LUDA, CODING, { ...bare(), shape: 'open_side', opening: true, statement: { path: 'deposit', tripleId: TRIPLE, missingAtoms: [], newItem: null } }, STAKE)
    expect(cost.openingWei).toBe(NOW.min)
    expect(cost.signatures[0]).toEqual({ kind: 'open_side', sendsWei: parseEther('0.01025'), backWei: 0n })
  })
  it('a new tool, first Against: three signatures and the script\'s total to the wei', async () => {
    const item = itemOfAddress('https://github.com/modelcontextprotocol/servers')
    const { client } = chain(NOW)
    const cost = await previewAgainstCost(client, ME, item.atomId, CODING, bare({ newItem: { address: item.address, atomUri: item.atomUri } }), STAKE)
    expect(cost.signatures.map((s) => s.kind)).toEqual(['create_item', 'create_statement', 'against'])
    // Etap 14i: the two creations carry their cost and no fee (nothing is deposited on either).
    expect(cost.signatures.map((s) => s.sendsWei)).toEqual([NOW.atomCost, NOW.tripleCost, 41_000_000_000_000_000n])
    expect(cost).toMatchObject({ totalWei: 241_000_000_003_000_000n, netWei: 241_000_000_003_000_000n, backWei: 0n, openingWei: 0n, txCount: 3, minDepositWei: NOW.min })
    expect(cost.creationCostWei).toBe(NOW.atomCost + NOW.tripleCost)
  })
  it('an amount under the minimum is refused before any wallet window, with the contract\'s number', async () => {
    const { client } = chain(NOW)
    await expect(againstAgentSkill(config(client), LUDA, CODING, parseEther('0.005'), SHOWN.direct)).rejects.toMatchObject({ code: 'INVALID_STAKE', message: 'The contract takes no less than 0.01 tTRUST. Choose a larger amount.' })
    await expect(attestAgentSkill(config(client), LUDA, CODING, parseEther('0.005'))).rejects.toMatchObject({ code: 'INVALID_STAKE', message: copy.trustBelowMinimum('0.01') })
    expect(order()).toEqual([])
  })
  it('no file of the two services holds an amount of tTRUST as a number', () => {
    for (const f of ['lib/against-service.ts', 'lib/attest-service.ts']) {
      expect(code(f), f).not.toMatch(/parseEther\(|10n \*\* 1[0-9]n|\b0\.0\d+\b|OPENING_DEPOSIT_WEI|DEFAULT_ATOM_DEPOSIT/)
    }
    expect(code('lib/intuition.ts')).not.toMatch(/parseEther\('|DEFAULT_ATOM_DEPOSIT|DEFAULT_STAKE_AMOUNT/)
  })
})

describe('no write of its own, and nothing sent by the run that built it', () => {
  it('against-service.ts only sequences the rails of intuition.ts', () => {
    const service = code('lib/against-service.ts')
    expect(service).not.toMatch(/writeContract|sendTransaction|privateKey|walletClient\.(?!account|chain)/)
    // Redeem goes straight to MultiVault through the existing rail, which carries no gas override (CLAUDE.md).
    const rails = code('lib/intuition.ts')
    const redeem = rails.slice(rails.indexOf('export async function redeemFromVault'), rails.indexOf('export async function getAtom'))
    expect(redeem).toMatch(/address: config\.address,\s*abi: MultiVaultAbi,\s*functionName: 'redeem'/)
    expect(redeem).not.toMatch(/\bgas:/)
    // …and every FeeProxy write it reaches has an explicit gas budget.
    for (const fn of ['createTriple', 'depositToVault']) {
      const body = rails.slice(rails.indexOf(`export async function ${fn}(`))
      expect(body.slice(0, body.indexOf('\n}\n')), fn).toMatch(/address: FEE_PROXY_ADDRESS,[\s\S]*?gas: [A-Z_]+_GAS,/)
    }
  })
  it('the simulation script holds no key and signs nothing', () => {
    const script = readFileSync(path.join(ROOT, 'scripts', 'simulate-first-against.ts'), 'utf8')
    expect(script).toMatch(/eth_simulateV1/)
    expect(script).not.toMatch(/privateKeyToAccount|createWalletClient|sendTransaction|sendRawTransaction|writeContract|PRIVATE_KEY/)
    expect(script).toMatch(/Nothing was signed or sent\./)
  })
  it('the person-readable strings of the Against path carry none of the words kept off agent screens', () => {
    const banned = new RegExp(copy.WORDS_NOT_ON_AGENT_SCREENS.map((w) => (/e$/.test(w) ? `\\b${w.slice(0, -1)}(e|es|ed|ing)\\b` : `\\b${w.replace(' ', '\\s+')}(s|ed|ing)?\\b`)).join('|'), 'i')
    for (const f of ['lib/against-service.ts', 'lib/statement-sides.ts']) {
      const strings = (code(f).replace(/import[\s\S]*?from '[^']+'/g, '').match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) ?? []).filter((s) => /\s/.test(s))
      expect(strings.filter((s) => banned.test(s)), f).toEqual([])
    }
  })
})

describe('the dialog asks which side', () => {
  const dialog = code('components/attest/AttestButton.tsx')
  it('"Did it work for you?" with both answers in their own words, and the same required checkbox', () => {
    expect(copy.SIDE_QUESTION).toBe('Did it work for you?')
    expect(copy.TRUST_MEANS).toBe('Trust: it worked for me')
    expect(copy.AGAINST_MEANS).toBe('Against: it didn’t work for me')
    expect(dialog).toMatch(/data-testid="side-pick" data-side=\{side\}>\s*<p[^>]*>\{SIDE_QUESTION\}<\/p>/)
    expect(dialog).toMatch(/\[\['trust', TRUST_MEANS, SIDE_COLOR\.trust\], \['against', AGAINST_MEANS, SIDE_COLOR\.against\]\]/)
    // One checkbox for both sides, and switching sides unticks it: the declaration is about the statement being made.
    expect(dialog.match(/data-testid="used-it-box"/g)).toHaveLength(1)
    expect(dialog).toMatch(/function pickSide\(next: Side\) \{[\s\S]*?setUsedIt\(false\)[\s\S]*?\n  \}/)
  })
  it('a card that asks for both draws the second button, "Against", with what each means under them', () => {
    expect(dialog).toMatch(/<button onClick=\{\(\) => openTrigger\('against'\)\} data-testid="against-cta"[^>]*>\s*<ThumbsDown[^>]*\/>\s*\{AGAINST_CTA\}/)
    expect(copy.AGAINST_CTA).toBe('Against')
    // Etap 18: the card's pair is the shared one: under the people on a desktop, the bar at the bottom on a phone.
    expect(code('components/check/CheckResultCard.tsx')).toMatch(/<SayPair [\s\S]*<AttestStickyBar /)
    for (const f of ['components/profile/AgentPeople.tsx', 'components/attest/AttestStickyBar.tsx']) expect(code(f).match(/<AttestButton[^>]*\bboth\b/g), f).toHaveLength(1)
    expect(code('components/gate/GateLive.tsx').match(/<AttestButton[^>]*\bboth\b/g)).toHaveLength(2)
  })
  it('the rule about being early names the side it is on', () => {
    const ok = { status: 'ok' as const, redeemRightAwayWei: AGAINST_NOW, redeemAfterOthersWei: 33_000_000_000_000_000n }
    const html = renderToStaticMarkup(createElement(EarlyTrustLines, { early: ok, nth: 2, side: 'against' }))
    expect(html).toContain('You’d be the 2nd person against it.')
    expect(html).toContain(copy.EARLY_RULE_AGAINST)
    expect(html).toContain('data-side="against"')
    expect(renderToStaticMarkup(createElement(EarlyTrustLines, { early: ok, nth: 2 }))).toContain(copy.EARLY_RULE)
  })
})

describe('"Your early Trust" lists both sides', () => {
  const triples = [{ term_id: TRIPLE, object_id: CODING.termId, counter_term_id: COUNTER }]
  const position = (term: string, curve: string, shares: string) => ({ term_id: term, curve_id: curve, shares, total_deposit_assets_after_total_fees: shares, total_redeem_assets_for_receiver: '0' })
  const row = (over: Partial<YourTrustRow>): YourTrustRow => ({ side: 'trust', tripleId: TRIPLE, vaultId: TRIPLE, curveId: 2n, context: CODING, shares: 5n, putInWei: 5n, redeemNowWei: 4n, place: null, since: null, ...over })
  const view = (rows: YourTrustRow[], openKey: string | null = null) => renderToStaticMarkup(createElement(YourTrustView, { rows, openKey, preview: null, pending: false, wrongNetwork: false, error: null, result: null, now: 0 }))

  it('a position on the counter-triple is an Against row; its vault is the counter-triple', () => {
    const rows = rowsFromIndex(triples, [position(COUNTER, '2', '9'), position(TRIPLE, '1', '5')])
    expect(rows.map((r) => [r.side, r.vaultId, r.curveId, r.tripleId])).toEqual([['trust', TRIPLE, 1n, TRIPLE], ['against', COUNTER, 2n, TRIPLE]])
    expect(new Set(rows.map(rowKey)).size).toBe(2)
  })
  it('each row says its side and has its own Redeem', () => {
    const html = view([row({}), row({ side: 'against', vaultId: COUNTER })])
    expect(html.match(/data-testid="your-trust-side">([^<]*)</g)).toEqual(['data-testid="your-trust-side">Trust<', 'data-testid="your-trust-side">Against it<'])
    expect(html.match(/data-testid="withdraw-open"/g)).toHaveLength(2)
    expect(html).toContain('data-side="against"')
    // The confirm step names the side being redeemed.
    expect(view([row({ side: 'against', vaultId: COUNTER })], rowKey({ vaultId: COUNTER, curveId: 2n }))).toContain('Redeem what I put against it for AI / Coding')
  })
  it('Redeem on an Against row takes the shares out of the counter-triple, straight on MultiVault', () => {
    withdrawTrust(config(chain().client), row({ side: 'against', vaultId: COUNTER, shares: 9n }))
    expect(rail(redeemFromVault).mock.calls[0].slice(1)).toEqual([COUNTER, 9n, ME, 2n])
  })
  it('the place on the Against side is among the people against it', () => {
    const entry = { attesterStakes: [{ wallet: '0xA', shares: 1n, putInWei: 1n, since: 1 }], againstStakes: [{ wallet: '0xB', shares: 1n, putInWei: 1n, since: 1 }, { wallet: ME, shares: 1n, putInWei: 1n, since: 2 }] }
    expect(placeOf(entry, ME, 'against')).toEqual({ place: 2, of: 2 })
    expect(placeOf(entry, ME, 'trust')).toBeNull()
    expect(copy.yourPlaceAgainst(2, 2)).toBe('You were 2nd of 2 against it.')
  })
})
