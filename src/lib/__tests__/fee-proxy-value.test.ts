/**
 * Etap 14i — the value a transaction carries is the FeeProxy's own answer.
 *
 * Before this etap the single-create rails sent `(creation cost + deposit) × (1 + percentage)`: the
 * percentage on the creation cost too. The contract takes its fee on what is deposited only
 * (`getTotalCreationCost`, `getTotalDepositCost`), forwarded what the MultiVault needed, paid its
 * recipient the fee it asks, and kept the rest: 0.002150000002975 tTRUST over 86 transactions on
 * testnet 13579, read on 2026-12-16.
 *
 * Here the real services and the real rails of `intuition.ts` run against a fake chain whose
 * FeeProxy answers by the contract's rule. Every `writeContract` sent to the FeeProxy is recorded,
 * and its `value` must be what that same fake contract answers for that call's own arguments:
 * for the six paths of the brief (three Trust, three Against) and the two with an opening deposit.
 * Nothing is sent anywhere.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { decodeFunctionData, encodeFunctionResult, encodeErrorResult, parseEther, type Abi, type PublicClient, type WalletClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'

import { attestAgentSkill, previewAttestCost, resolveAttestPlan } from '../attest-service'
import { againstAgentSkill, previewAgainstCost, resolveAgainstPlan } from '../against-service'
import {
  FEE_PROXY_ADDRESS, getMultiVaultAddress, resetFeeConfigCacheForTests, resetContractMinimumsCacheForTests,
  feeProxyCreationQuote, feeProxyDepositQuote, FeeReadError, type WriteConfig,
} from '../intuition'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_CURVE_ID } from '../curves'
import { itemOfAddress } from '../item-address'
import { feeProxyAnswer, type FakeFees } from './fee-proxy-fake'

const MV = MultiVaultAbi as Abi
const MULTIVAULT = getMultiVaultAddress(13579)
const REGISTRY = '0x2AFC4949Dd3664219AA2c20133771658E93892A1'
const ME = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C' as const
const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a' as const
const TRIPLE = '0xad49d67057f1da418b93346acaa44246772c00a59706e362a5ed42aa20c7fce9' as const
const COUNTER = '0xf5a5feed17e0816596be6460089067cf01263fb1e384d68500cfa5325c087008' as const
const CODING = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'AI / Coding')!
const TOOL = itemOfAddress('github.com/modelcontextprotocol/servers')
const SUBJECT = { address: TOOL.address, atomUri: TOOL.atomUri }
const STAKE = parseEther('0.04')

// The contract's settings as testnet answers them since 2026-12-15 23:42 UTC.
const MIN = parseEther('0.01')
const ATOM_COST = 100_000_000_001_000_000n
const TRIPLE_COST = 100_000_000_002_000_000n
const OPENING_SHARES = 9_890_218_338_302_270n

/** Testnet's fee today, and one with a fixed part: the app must follow whatever the contract answers. */
const FEES: Record<string, FakeFees> = {
  'testnet today (no fixed fee, 2.5%)': { fixedFee: 0n, bps: 250n },
  'a fixed fee and another percentage': { fixedFee: parseEther('0.003'), bps: 175n },
}

interface Sent { functionName: string; args: readonly unknown[]; value: bigint; gas?: bigint }
interface World {
  /** The tool's atom, the context's statement: do they exist. */
  tool?: boolean
  statement?: boolean
  /** Does the contract refuse a first deposit on the counter-triple (the path from before 2026-12-15). */
  refusesCounter?: boolean
}

function chain(fees: FakeFees, w: World = {}) {
  const subject = w.tool === false ? TOOL.atomId : LUDA
  const exists: Record<string, boolean> = {
    [subject]: w.tool !== false, [CODING.termId]: true, [IS_SKILLED_IN.termId]: true, [TRIPLE]: w.statement !== false,
  }
  let held = 0n // this wallet's shares on the statement's trust curve (the opening deposit)
  const sent: Sent[] = []
  const asked: Array<{ functionName: string; args: readonly unknown[]; answer: bigint }> = []

  const request = vi.fn(async ({ params }: { params: [{ blockStateCalls: Array<{ calls: Array<{ data: `0x${string}` }> }> }, string] }) => {
    let opened = false
    let holding = false
    return [{
      calls: params[0].blockStateCalls[0].calls.map((c) => {
        const { functionName, args } = decodeFunctionData({ abi: MV, data: c.data })
        const ok = (result: unknown) => ({ status: '0x1', returnData: encodeFunctionResult({ abi: MV, functionName, result: result as never }) })
        const revert = (errorName: string) => ({ status: '0x0', returnData: '0x', error: { message: 'execution reverted', data: encodeErrorResult({ abi: MV, errorName } as never) } })
        if (functionName === 'deposit') {
          if (((args as readonly unknown[])[1] as string).toLowerCase() === COUNTER) {
            if (holding) return revert('MultiVault_HasCounterStake')
            if (!opened && w.refusesCounter) return revert('MultiVault_CannotDirectlyInitializeCounterTriple')
            return ok(38_144_961_882_877_530n)
          }
          opened = true; holding = true
          return ok(OPENING_SHARES)
        }
        if (functionName === 'redeem') { holding = false; return ok(9_800_999_980_397_960n) }
        if (functionName === 'previewRedeem') return ok([9_800_999_980_397_960n, OPENING_SHARES])
        if (functionName === 'convertToAssets') return ok(STAKE)
        return ok([TRIPLE])
      }),
    }]
  })

  const readContract = vi.fn(async ({ address, functionName, args }: { address: string; functionName: string; args?: readonly unknown[] }) => {
    if (address === REGISTRY) return 33_160_000_000_000_000n
    const answer = feeProxyAnswer(functionName, args, fees)
    if (answer !== undefined) { asked.push({ functionName, args: args!, answer }); return answer }
    if (functionName === 'depositFixedFee') return fees.fixedFee
    if (functionName === 'depositPercentageFee') return fees.bps
    if (functionName === 'calculateTripleId') return TRIPLE
    if (functionName === 'getCounterIdFromTripleId') return COUNTER
    if (functionName === 'isTermCreated') return !!exists[args![0] as string]
    if (functionName === 'getShares') return args![1] === TRIPLE && args![2] === TRUST_CURVE_ID ? held : 0n
    if (functionName === 'getAtomCost') return ATOM_COST
    if (functionName === 'getTripleCost') return TRIPLE_COST
    if (functionName === 'generalConfig') return [ME, ME, 10_000n, ME, MIN, 1_000_000n, 1_000n, 0n]
    if (functionName === 'getBondingCurveConfig') return { registry: REGISTRY, defaultCurveId: 1n }
    if (functionName === 'previewDeposit') return [38_144_961_882_877_530n, 39_203_999_999_999_998n] as const
    throw new Error(`unexpected read ${functionName}`)
  })

  const writeContract = vi.fn(async (req: { address: string; functionName: string; args: readonly unknown[]; value?: bigint; gas?: bigint }) => {
    if (req.address === FEE_PROXY_ADDRESS) {
      sent.push({ functionName: req.functionName, args: req.args, value: req.value ?? 0n, gas: req.gas })
      if (req.functionName === 'createAtoms') exists[subject] = true
      if (req.functionName === 'createTriples') { exists[TRIPLE] = true; if ((req.args[4] as bigint[])[0] > 0n) held = OPENING_SHARES }
      if (req.functionName === 'deposit' && req.args[1] === TRIPLE && w.refusesCounter) held = OPENING_SHARES
    } else if (req.functionName === 'redeem') {
      held = 0n
    }
    return `0x${(sent.length + 1).toString(16).padStart(64, '0')}` as `0x${string}`
  })

  const publicClient = {
    chain: { id: 13579 }, request, readContract,
    getBlockNumber: vi.fn(async () => 9_988_656n),
    waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' })),
  } as unknown as PublicClient
  const config: WriteConfig = {
    walletClient: { account: { address: ME }, chain: { id: 13579 }, writeContract } as unknown as WalletClient,
    publicClient,
    address: MULTIVAULT,
  }
  return { config, publicClient, sent, asked, subject: subject as `0x${string}`, item: w.tool === false ? SUBJECT : null }
}

/** What the fake FeeProxy answers for one recorded call's own arguments, and the sum from before 14i. */
function contractAnswerFor(call: Sent, fees: FakeFees, depositedWei: bigint): { asks: bigint; before14i: bigint } {
  const old = (base: bigint) => (base * (10_000n + fees.bps)) / 10_000n + fees.fixedFee
  if (call.functionName === 'deposit') {
    // deposit(receiver, termId, curveId, minShares): the amount is what the proxy forwards of the value.
    return { asks: feeProxyAnswer('getTotalDepositCost', [depositedWei], fees)!, before14i: old(depositedWei) }
  }
  const deposits = (call.functionName === 'createAtoms' ? call.args[2] : call.args[4]) as bigint[]
  const cost = call.functionName === 'createAtoms' ? ATOM_COST : TRIPLE_COST
  const total = deposits.reduce((a, b) => a + b, 0n)
  const count = BigInt(deposits.filter((d) => d > 0n).length)
  const multiVault = cost * BigInt(deposits.length) + total
  return { asks: feeProxyAnswer('getTotalCreationCost', [count, total, multiVault], fees)!, before14i: old(multiVault) }
}

const pin = vi.fn(async (item: { atomUri: string }) => item.atomUri)

beforeEach(() => {
  resetFeeConfigCacheForTests()
  resetContractMinimumsCacheForTests()
  // The one-time approval is cached per wallet: with it set, the only writes are the ones under test.
  vi.stubGlobal('localStorage', { getItem: () => '1', setItem: () => {} })
  vi.stubGlobal('window', {})
})
afterEach(() => vi.unstubAllGlobals())

interface PathCase {
  name: string
  world: World
  side: 'trust' | 'against'
  expected?: { shape: 'direct' | 'open_side' | 'create_statement'; opening: boolean }
  /** The FeeProxy calls, in order, each with what is deposited by it. */
  calls: Array<[string, bigint]>
}

const PATHS: PathCase[] = [
  { name: 'Trust on an existing statement', world: {}, side: 'trust', calls: [['deposit', STAKE]] },
  { name: 'Trust, first in a context', world: { statement: false }, side: 'trust', calls: [['createTriples', STAKE]] },
  { name: 'Trust, first on a new tool', world: { tool: false, statement: false }, side: 'trust', calls: [['createAtoms', 0n], ['createTriples', STAKE]] },
  { name: 'Against on an existing statement', world: {}, side: 'against', expected: { shape: 'direct', opening: false }, calls: [['deposit', STAKE]] },
  { name: 'Against, first in a context', world: { statement: false }, side: 'against', expected: { shape: 'create_statement', opening: false }, calls: [['createTriples', 0n], ['deposit', STAKE]] },
  { name: 'Against, first on a new tool', world: { tool: false, statement: false }, side: 'against', expected: { shape: 'create_statement', opening: false }, calls: [['createAtoms', 0n], ['createTriples', 0n], ['deposit', STAKE]] },
  // A contract that refuses a first deposit on the counter-triple: the opening deposit and its redeem.
  { name: 'Against with an opening deposit, the statement exists', world: { refusesCounter: true }, side: 'against', expected: { shape: 'open_side', opening: true }, calls: [['deposit', MIN], ['deposit', STAKE]] },
  { name: 'Against with an opening deposit, first in a context', world: { statement: false, refusesCounter: true }, side: 'against', expected: { shape: 'create_statement', opening: true }, calls: [['createTriples', MIN], ['deposit', STAKE]] },
]

for (const [feeName, fees] of Object.entries(FEES)) {
  describe(`the value sent is the FeeProxy's own answer: ${feeName}`, () => {
    for (const p of PATHS) {
      it(p.name, async () => {
        const c = chain(fees, p.world)
        const opts = { item: c.item, pin }

        // What the dialog shows first, read on the untouched chain.
        const shown = p.side === 'trust'
          ? await previewAttestCost(c.publicClient, await resolveAttestPlan(c.publicClient, c.subject, CODING, c.item), STAKE)
          : await previewAgainstCost(c.publicClient, ME, c.subject, CODING, await resolveAgainstPlan(c.publicClient, ME, c.subject, CODING, c.item), STAKE)

        if (p.side === 'trust') await attestAgentSkill(c.config, c.subject, CODING, STAKE, undefined, opts)
        else await againstAgentSkill(c.config, c.subject, CODING, STAKE, p.expected!, undefined, opts)

        expect(c.sent.map((s) => s.functionName)).toEqual(p.calls.map(([name]) => name))
        let total = 0n
        c.sent.forEach((call, i) => {
          const deposited = p.calls[i][1]
          const { asks, before14i } = contractAnswerFor(call, fees, deposited)
          // The value sent is the contract's answer, to the wei…
          expect(call.value, `${p.name}: ${call.functionName}`).toBe(asks)
          // …and that answer was read from the contract for this very call, not computed beside it.
          expect(c.asked.some((a) => a.answer === call.value), `${call.functionName} was asked`).toBe(true)
          // A creation that deposits nothing carries the creation cost and no fee at all.
          if (call.functionName !== 'deposit' && deposited === 0n) {
            expect(call.value).toBe(call.functionName === 'createAtoms' ? ATOM_COST : TRIPLE_COST)
          }
          // Where something is created, it is less than what the app sent before Etap 14i.
          if (call.functionName !== 'deposit') expect(call.value).toBeLessThan(before14i)
          else expect(call.value).toBe(before14i) // a deposit was always exact
          expect(call.gas, 'explicit gas').toBeGreaterThan(0n)
          total += call.value
        })
        // What the dialog said leaves the wallet is what the signatures carried.
        expect(shown.totalWei).toBe(total)
        // Every create is on the trust curve with the deposits the path names.
        for (const [i, call] of c.sent.entries()) {
          if (call.functionName === 'createTriples') expect(call.args[4]).toEqual([p.calls[i][1]])
          if (call.functionName === 'createAtoms') expect(call.args[2]).toEqual([0n])
        }
      })
    }
  })
}

describe('today\'s totals on testnet, to the wei (scripts/sim/costs.sim.ts prints the same)', () => {
  const fees = FEES['testnet today (no fixed fee, 2.5%)']
  const totalOf = async (p: PathCase) => {
    const c = chain(fees, p.world)
    if (p.side === 'trust') await attestAgentSkill(c.config, c.subject, CODING, STAKE, undefined, { item: c.item, pin })
    else await againstAgentSkill(c.config, c.subject, CODING, STAKE, p.expected!, undefined, { item: c.item, pin })
    return c.sent.reduce((sum, s) => sum + s.value, 0n)
  }
  it('0.041 · 0.141000000002 · 0.241000000003, Trust and Against alike', async () => {
    expect(await totalOf(PATHS[0])).toBe(41_000_000_000_000_000n)
    expect(await totalOf(PATHS[1])).toBe(141_000_000_002_000_000n)   // was 0.14350000000205
    expect(await totalOf(PATHS[2])).toBe(241_000_000_003_000_000n)   // was 0.246000000003075
    expect(await totalOf(PATHS[3])).toBe(41_000_000_000_000_000n)
    expect(await totalOf(PATHS[4])).toBe(141_000_000_002_000_000n)
    expect(await totalOf(PATHS[5])).toBe(241_000_000_003_000_000n)
  })
})

describe('a cost that could not be read', () => {
  it('is an error, never a number computed in its place', async () => {
    const down = { chain: { id: 13579 }, readContract: vi.fn(async () => { throw new Error('rpc down') }) } as unknown as PublicClient
    await expect(feeProxyDepositQuote(down, STAKE)).rejects.toBeInstanceOf(FeeReadError)
    await expect(feeProxyCreationQuote(down, TRIPLE_COST, [STAKE])).rejects.toBeInstanceOf(FeeReadError)
    // An answer under what the MultiVault needs is refused too.
    const short = { chain: { id: 13579 }, readContract: vi.fn(async () => 1n) } as unknown as PublicClient
    await expect(feeProxyCreationQuote(short, TRIPLE_COST, [STAKE])).rejects.toBeInstanceOf(FeeReadError)
  })
})

describe('no second formula', () => {
  const SRC = path.join(__dirname, '..', '..')
  const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  it('the rails hold no sum of their own for a value sent through the FeeProxy', () => {
    const rails = code('lib/intuition.ts')
    expect(rails).not.toMatch(/calcFeeProxyValue|calcBatchCreationValue/)
    // Every write to the FeeProxy that carries a value takes it from one of the two quotes.
    const values = [...rails.matchAll(/address: FEE_PROXY_ADDRESS,[\s\S]{0,400}?value: (\w+),/g)].map((m) => m[1])
    expect(values.length).toBeGreaterThanOrEqual(7)
    for (const name of new Set(values)) {
      expect(rails, name).toMatch(new RegExp(`(const ${name} = \\(await feeProxy(Creation|Deposit)Quote\\(|${name}: bigint)`))
    }
    for (const f of ['lib/attest-service.ts', 'lib/against-service.ts']) {
      expect(code(f), f).not.toMatch(/getFeeBreakdown|10_?000n/)
    }
  })
})
