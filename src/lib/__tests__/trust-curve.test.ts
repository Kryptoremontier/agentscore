/**
 * Etap 10a, commit 1: new Trust positions go on curve 2.
 *
 * - One constant, TRUST_CURVE_ID = 2n; the FeeProxy `deposit` and `createTriples` calls carry the
 *   curve they are given, with an explicit gas budget above what the calls were measured to use.
 * - on-chain-pricing has no curve of its own: every read passes the caller's curve to the contract.
 * - Redeem still goes straight to MultiVault, with no gas override (CLAUDE.md).
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEther, type PublicClient, type WalletClient } from 'viem'
import { DEFAULT_CURVE_ID, TRUST_CURVE_ID, TRUST_CURVES } from '../curves'
import {
  createTriple, depositToVault, redeemFromVault, resetFeeConfigCacheForTests,
  FEE_PROXY_ADDRESS, DEPOSIT_GAS, CREATE_TRIPLE_GAS, type WriteConfig,
} from '../intuition'
import * as pricing from '../on-chain-pricing'
import { feeProxyAnswer } from './fee-proxy-fake'

const ACCOUNT = '0x00000000000000000000000000000000000000A1' as const
const TERM = ('0x' + '11'.repeat(32)) as `0x${string}`
const MULTIVAULT = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91' as const

function makeConfig() {
  const writeContract = vi.fn(async (_req: { functionName: string; args: readonly unknown[]; gas?: bigint; address: string; value?: bigint }) => '0xhash' as `0x${string}`)
  const readContract = vi.fn(async ({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
    const asked = feeProxyAnswer(functionName, args)
    if (asked !== undefined) return asked
    if (functionName === 'depositFixedFee') return 0n
    if (functionName === 'depositPercentageFee') return 250n
    if (functionName === 'getTripleCost') return parseEther('0.001')
    if (functionName === 'previewDeposit') return [parseEther('0.038145'), parseEther('0.0396')] as const
    throw new Error(`unexpected read: ${functionName}`)
  })
  const cfg = {
    address: MULTIVAULT,
    walletClient: { account: { address: ACCOUNT }, chain: { id: 13579 }, writeContract } as unknown as WalletClient,
    publicClient: { chain: { id: 13579 }, readContract, waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' })) } as unknown as PublicClient,
  } as WriteConfig
  return { cfg, writeContract, readContract }
}

/** The approval is cached per wallet in localStorage; with it set, no approval transaction is sent. */
function approved() {
  vi.stubGlobal('localStorage', { getItem: () => '1', setItem: () => {} })
  vi.stubGlobal('window', {})
}

describe('the curve of a Trust position', () => {
  it('is one constant: curve 2, next to the default curve 1', () => {
    expect(TRUST_CURVE_ID).toBe(2n)
    expect(DEFAULT_CURVE_ID).toBe(1n)
    expect(TRUST_CURVES).toEqual([1n, 2n])
  })

  it('is the only place the app writes "curve 2" for a deposit', () => {
    const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')
    expect(src('attest-service.ts').match(/TRUST_CURVE_ID/g)?.length).toBeGreaterThanOrEqual(3) // import + deposit + createTriple
    expect(src('intuition.ts')).not.toMatch(/\b1n,\s*\/\/ curveId/) // the hard-coded curve is gone from the deposit
    expect(src('on-chain-pricing.ts')).not.toMatch(/CURVE_ID\s*=/) // and from every price read
  })
})

describe('FeeProxy deposit on the given curve', () => {
  it('a Trust deposit carries curveId 2, the slippage preview is read on curve 2, and gas is explicit', async () => {
    approved(); resetFeeConfigCacheForTests()
    const { cfg, writeContract, readContract } = makeConfig()
    await depositToVault(cfg, TERM, parseEther('0.04'), undefined, TRUST_CURVE_ID)
    expect(writeContract).toHaveBeenCalledTimes(1)
    const req = writeContract.mock.calls[0][0]
    expect(req.address).toBe(FEE_PROXY_ADDRESS)
    expect(req.functionName).toBe('deposit')
    expect(req.args).toEqual([ACCOUNT, TERM, 2n, parseEther('0.038145') * 98n / 100n])
    expect(req.value).toBe(parseEther('0.041')) // 0.04 + 2.5%
    expect(req.gas).toBe(DEPOSIT_GAS)
    const preview = readContract.mock.calls.map((c) => c[0] as unknown as { functionName: string; args: readonly unknown[] }).find((c) => c.functionName === 'previewDeposit')
    expect(preview?.args).toEqual([TERM, 2n, parseEther('0.04')])
    vi.unstubAllGlobals()
  })

  it('every other deposit stays on the default curve', async () => {
    approved(); resetFeeConfigCacheForTests()
    const { cfg, writeContract } = makeConfig()
    await depositToVault(cfg, TERM, parseEther('0.04'))
    expect(writeContract.mock.calls[0][0].args[2]).toBe(1n)
    vi.unstubAllGlobals()
  })

  it('the budgets are 1.5× the measured use or more (452,128 for a first curve-2 deposit; 857,602 for a curve-2 triple)', () => {
    expect(DEPOSIT_GAS * 2n).toBeGreaterThanOrEqual(452_128n * 3n)
    expect(CREATE_TRIPLE_GAS * 2n).toBeGreaterThanOrEqual(857_602n * 3n)
  })
})

describe('FeeProxy createTriples on the given curve', () => {
  it('a new Trust triple carries curveId 2 and explicit gas', async () => {
    approved(); resetFeeConfigCacheForTests()
    const { cfg, writeContract } = makeConfig()
    const S = ('0x' + 'aa'.repeat(32)) as `0x${string}`, P = ('0x' + 'bb'.repeat(32)) as `0x${string}`, O = ('0x' + 'cc'.repeat(32)) as `0x${string}`
    await createTriple(cfg, S, P, O, parseEther('0.04'), TRUST_CURVE_ID)
    const req = writeContract.mock.calls[0][0]
    expect(req.address).toBe(FEE_PROXY_ADDRESS)
    expect(req.functionName).toBe('createTriples')
    expect(req.args).toEqual([ACCOUNT, [S], [P], [O], [parseEther('0.04')], 2n])
    expect(req.value).toBe(parseEther('0.042')) // 0.001 + 0.04 + 2.5% of the 0.04: the FeeProxy's getTotalCreationCost (Etap 14i)
    expect(req.gas).toBe(CREATE_TRIPLE_GAS)
    vi.unstubAllGlobals()
  })

  it('a triple that is not a Trust position stays on the default curve', async () => {
    approved(); resetFeeConfigCacheForTests()
    const { cfg, writeContract } = makeConfig()
    const X = ('0x' + 'dd'.repeat(32)) as `0x${string}`
    await createTriple(cfg, X, X, X, parseEther('0.001'))
    expect(writeContract.mock.calls[0][0].args[5]).toBe(1n)
    vi.unstubAllGlobals()
  })
})

describe('redeem', () => {
  it('goes straight to MultiVault on the position\'s curve, with no gas override', async () => {
    const { cfg, writeContract } = makeConfig()
    await redeemFromVault(cfg, TERM, 123n, ACCOUNT, TRUST_CURVE_ID)
    const req = writeContract.mock.calls[0][0]
    expect(req.address).toBe(MULTIVAULT)
    expect(req.functionName).toBe('redeem')
    expect(req.args).toEqual([ACCOUNT, TERM, 2n, 123n, 0n])
    expect(req.gas).toBeUndefined()
  })
})

describe('on-chain pricing takes the curve', () => {
  const client = () => {
    const readContract = vi.fn(async ({ functionName }: { functionName: string }) => (functionName.startsWith('preview') || functionName === 'getVault' ? [7n, 9n] as const : 7n))
    return { pub: { chain: { id: 13579 }, readContract } as unknown as PublicClient, readContract }
  }
  const argsOf = (readContract: ReturnType<typeof client>['readContract']) => (readContract.mock.calls[0][0] as unknown as { args: readonly unknown[] }).args

  it.each([
    ['getOnChainSharePrice', (p: PublicClient, c: bigint) => pricing.getOnChainSharePrice(p, ('0x' + (c === 1n ? 'a1' : 'a2').repeat(32)) as `0x${string}`, c), 1],
    ['previewDeposit', (p: PublicClient, c: bigint) => pricing.previewDeposit(p, TERM, c, 5n), 1],
    ['previewRedeem', (p: PublicClient, c: bigint) => pricing.previewRedeem(p, TERM, c, 5n), 1],
    ['convertToShares', (p: PublicClient, c: bigint) => pricing.convertToShares(p, TERM, c, 5n), 1],
    ['convertToAssets', (p: PublicClient, c: bigint) => pricing.convertToAssets(p, TERM, c, 5n), 1],
    ['getVaultState', (p: PublicClient, c: bigint) => pricing.getVaultState(p, ('0x' + (c === 1n ? 'b1' : 'b2').repeat(32)) as `0x${string}`, c), 1],
    ['getUserShares', (p: PublicClient, c: bigint) => pricing.getUserShares(p, ACCOUNT, TERM, c), 2],
    ['getMaxRedeem', (p: PublicClient, c: bigint) => pricing.getMaxRedeem(p, ACCOUNT, TERM, c), 2],
  ] as const)('%s reads the curve it is given', async (_name, read, curveArgIndex) => {
    for (const curve of [DEFAULT_CURVE_ID, TRUST_CURVE_ID]) {
      const { pub, readContract } = client()
      await read(pub, curve)
      expect(argsOf(readContract)[curveArgIndex]).toBe(curve)
    }
  })

  it('caches a price per curve: curve 1 and curve 2 of one term are two prices', async () => {
    const readContract = vi.fn(async ({ args }: { args: readonly unknown[] }) => (args[1] === 1n ? 100n : 200n))
    const pub = { chain: { id: 13579 }, readContract } as unknown as PublicClient
    const term = ('0x' + 'c7'.repeat(32)) as `0x${string}`
    expect(await pricing.getOnChainSharePrice(pub, term, 1n)).toBe(100n)
    expect(await pricing.getOnChainSharePrice(pub, term, 2n)).toBe(200n)
    expect(await pricing.getOnChainSharePrice(pub, term, 1n)).toBe(100n)
    expect(readContract).toHaveBeenCalledTimes(2)
  })
})
