/**
 * Etap 10a — a position's value comes from the contract (previewRedeem), not shares × price.
 *
 * The fixtures are a read-only simulation on testnet 13579, block 9,587,169
 * (scripts/simulate-early-trust.ts): three people trust with 0.04 tTRUST each on curve 2.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { toFunctionSelector, getAbiItem, type Abi } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import {
  computePositionPNL, sumPositionPNL, calculateWalletPNL, readPositionValues, fetchPositionPNL, portfolioRow, PREVIEW_REDEEM_ABI,
} from '../pnl-engine'
import { getMultiVaultAddress } from '../intuition'

const code = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const TERM = '0x54c64639c1f937890f5f67e65e9bcc708c5c6cce7cb9118c705c235c1fc94f75'
const OTHER = '0x8e7d947179f66267300ba40378dc9b0816a2046fe9d39cc88c1dad60919ee428'
const WEI = 10n ** 18n

// Measured (block 9,587,169): the vault's share price once three people are in, and two of them.
const SHARE_PRICE = 1_214_578_116_053_504_392n
const FIRST = { shares: 38_144_961_881_037_875n, previewRedeem: 44_426_247_843_282_908n }
const THIRD = { shares: 33_529_526_516_364_130n, previewRedeem: 39_203_999_999_999_998n }
/** What the vault kept of each 0.04 tTRUST deposit (its 1% fee). */
const COST = 39_600_000_000_000_000n

const byPrice = (shares: bigint) => Number(shares * SHARE_PRICE / WEI) / 1e18
const pnlOf = (p: { shares: bigint; previewRedeem: bigint }, curveId = '2') => computePositionPNL({
  termId: TERM, curveId, sharesStr: p.shares.toString(), costBasisStr: COST.toString(), realizedValueStr: '0', valueWei: p.previewRedeem,
})

describe('the value is what the contract pays, not shares × price', () => {
  it('on curve 2 the two methods differ', () => {
    const first = pnlOf(FIRST)
    expect(first.currentValue).toBeCloseTo(0.044426247843282908, 15)
    expect(byPrice(FIRST.shares)).toBeCloseTo(0.046330035938403721, 15)
    // shares × price says 4.3% more than the contract would pay.
    expect(byPrice(FIRST.shares) / first.currentValue).toBeGreaterThan(1.04)
    expect(first.unrealizedPNL).toBeCloseTo(0.004826247843282908, 15)
    expect(first.isProfit).toBe(true)
    expect(first.curveId).toBe('2')
  })
  it('and can disagree about profit: the 3rd of 3 is "up" by price and down by what a redeem pays', () => {
    const third = pnlOf(THIRD)
    expect(byPrice(THIRD.shares)).toBeGreaterThan(Number(COST) / 1e18) // 0.040724 > 0.0396: a "profit" nobody could take out
    expect(third.currentValue).toBeLessThan(third.costBasis)           // 0.039204 < 0.0396
    expect(third.isProfit).toBe(false)
    expect(third.pnlPercent).toBeCloseTo(-1, 6) // the vault's 1% on the way out
  })
  it('one share is worth currentValue / shares, so shares × currentSharePrice is the value', () => {
    const first = pnlOf(FIRST)
    expect(first.shares * first.currentSharePrice).toBeCloseTo(first.currentValue, 15)
    expect(first.currentSharePrice).toBeLessThan(Number(SHARE_PRICE) / 1e18) // below the price of the next share
  })
  it('the engine has no input for a share price and reads none from the indexer', () => {
    const src = code('pnl-engine.ts')
    expect(src).not.toMatch(/current_share_price|sharePriceStr|total_assets|total_shares/)
    expect(src).toMatch(/const currentValue = weiToFloat\(raw\.valueWei\)/)
    expect(src).toMatch(/curve_id/)
    // The batch reader (the evaluator leaderboard) passes the contract's value too.
    const batch = code('evaluator-data.ts')
    expect(batch).not.toMatch(/current_share_price|sharePriceStr/)
    expect(batch).toMatch(/readPositionValues\(positions\.map/)
  })
})

describe('reading the value', () => {
  const ok = (wei: bigint) => ({ status: 'success' as const, result: [wei, 1n] as const })
  const failed = { status: 'failure' as const, error: new Error('reverted') }

  it('previewRedeem(term, the position\'s own curve, its shares) on MultiVault, for every position', async () => {
    const multicall = vi.fn(async ({ contracts }: { contracts: unknown[] }) => contracts.map((_, i) => ok(BigInt(i + 1))))
    const client = { chain: { id: 13579 }, multicall } as never
    const out = await readPositionValues([
      { termId: TERM, curveId: '1', shares: 5n },
      { termId: TERM, curveId: '2', shares: FIRST.shares },
      { termId: OTHER, curveId: 2n, shares: 7n },
    ], client)
    expect(out).toEqual([1n, 2n, 3n])
    const { contracts, allowFailure } = multicall.mock.calls[0][0] as unknown as { contracts: Array<{ address: string; functionName: string; args: unknown[] }>; allowFailure: boolean }
    expect(allowFailure).toBe(true)
    expect(contracts.map((c) => c.args)).toEqual([[TERM, 1n, 5n], [TERM, 2n, FIRST.shares], [OTHER, 2n, 7n]])
    expect(contracts.every((c) => c.address === getMultiVaultAddress(13579) && c.functionName === 'previewRedeem')).toBe(true)
  })
  it('the one-function ABI is MultiVault\'s previewRedeem', () => {
    const real = getAbiItem({ abi: MultiVaultAbi as Abi, name: 'previewRedeem' })
    expect(toFunctionSelector(PREVIEW_REDEEM_ABI[0])).toBe(toFunctionSelector(real as never))
    expect(toFunctionSelector(PREVIEW_REDEEM_ABI[0])).toBe('0x2db27075')
    expect((real as unknown as { outputs: unknown[] }).outputs).toHaveLength(2)
  })
  it('a read that fails is null — for that position only; a failed request is null for its positions', async () => {
    const one = { chain: { id: 13579 }, multicall: vi.fn(async () => [ok(9n), failed]) } as never
    expect(await readPositionValues([{ termId: TERM, curveId: '2', shares: 1n }, { termId: OTHER, curveId: '2', shares: 1n }], one)).toEqual([9n, null])
    const down = { chain: { id: 13579 }, multicall: vi.fn(async () => { throw new Error('rpc down') }) } as never
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await readPositionValues([{ termId: TERM, curveId: '2', shares: 1n }], down)).toEqual([null])
    warn.mockRestore()
  })
  it('nothing held, or no vault id → no read and no value', async () => {
    const multicall = vi.fn(async () => [])
    expect(await readPositionValues([{ termId: TERM, curveId: '2', shares: 0n }, { termId: 'not-an-id', curveId: '2', shares: 1n }], { chain: { id: 13579 }, multicall } as never)).toEqual([null, null])
    expect(multicall).not.toHaveBeenCalled()
  })
})

describe('a wallet\'s PNL', () => {
  const fetchRows = (rows: unknown[]) => vi.spyOn(globalThis, 'fetch').mockResolvedValue({ json: async () => ({ data: { positions: rows } }) } as never)
  const rowOf = (term: string, curve: string, shares: bigint) => ({ term_id: term, curve_id: curve, shares: shares.toString(), total_deposit_assets_after_total_fees: COST.toString(), total_redeem_assets_for_receiver: '0' })

  it('one entry per term: a person\'s curve-1 and curve-2 positions on it add up', async () => {
    const spy = fetchRows([rowOf(TERM, '1', 10n ** 16n), rowOf(TERM, '2', FIRST.shares), rowOf(OTHER, '2', THIRD.shares)])
    const multicall = vi.fn(async () => [{ status: 'success', result: [10n ** 16n, 1n] }, { status: 'success', result: [FIRST.previewRedeem, 1n] }, { status: 'success', result: [THIRD.previewRedeem, 1n] }])
    const out = await fetchPositionPNL('0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C', [TERM, OTHER], { chain: { id: 13579 }, multicall } as never)
    spy.mockRestore()
    expect(out.map((p) => p.termId)).toEqual([TERM, OTHER])
    expect(out[0].curveId).toBe('') // summed across curves
    expect(out[0].currentValue).toBeCloseTo(0.01 + 0.044426247843282908, 15)
    expect(out[0].costBasis).toBeCloseTo(2 * 0.0396, 15)
    expect(out[1].curveId).toBe('2')
    expect(out[1].isProfit).toBe(false)
  })
  it('a value that was not read → that term has no PNL (never one from a price)', async () => {
    const spy = fetchRows([rowOf(TERM, '1', 10n ** 16n), rowOf(TERM, '2', FIRST.shares), rowOf(OTHER, '2', THIRD.shares)])
    const multicall = vi.fn(async () => [{ status: 'success', result: [10n ** 16n, 1n] }, { status: 'failure', error: new Error('x') }, { status: 'success', result: [THIRD.previewRedeem, 1n] }])
    const out = await fetchPositionPNL('0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C', [TERM, OTHER], { chain: { id: 13579 }, multicall } as never)
    spy.mockRestore()
    expect(out.map((p) => p.termId)).toEqual([OTHER])
  })
  it('summing: shares, value, cost and realized add; one row is itself; none is nothing', () => {
    const a = pnlOf(FIRST), b = pnlOf(THIRD, '1')
    expect(sumPositionPNL([])).toBeUndefined()
    expect(sumPositionPNL([a])).toBe(a)
    const s = sumPositionPNL([a, b])!
    expect(s.currentValue).toBeCloseTo(a.currentValue + b.currentValue, 15)
    expect(s.costBasis).toBeCloseTo(a.costBasis + b.costBasis, 15)
    expect(s.totalPNL).toBeCloseTo(a.totalPNL + b.totalPNL, 15)
    expect(s.shares * s.currentSharePrice).toBeCloseTo(s.currentValue, 15)
    const w = calculateWalletPNL([a, b])
    expect(w.totalPNL).toBeCloseTo(s.totalPNL, 15)
    expect(w.profitablePositions).toBe(1)
  })
})

describe('the profile\'s P&L tab', () => {
  it('a row: the contract\'s value against what was put in; not read → no value and no P&L', () => {
    const third = portfolioRow(COST, THIRD.previewRedeem)
    expect(third.value).toBeCloseTo(0.039203999999999998, 15)
    expect(third.cost).toBeCloseTo(0.0396, 15)
    expect(third.pnl).toBeLessThan(0)
    expect(third.pnlPercent).toBeCloseTo(-1, 6)
    expect(portfolioRow(COST, null)).toEqual({ value: null, cost: 0.0396, pnl: null, pnlPercent: null })
    expect(portfolioRow(0n, 5n).pnlPercent).toBeNull() // nothing put in: no percentage
  })
  it('reads previewRedeem on each position\'s own curve; no curve model, no shares × price', () => {
    const tab = readFileSync(path.join(__dirname, '..', '..', 'components', 'profile', 'PnLTab.tsx'), 'utf8')
    expect(tab).toMatch(/readPositionValues\(positions\.map/)
    expect(tab).toMatch(/curveId: p\.curveId/)
    expect(tab).not.toMatch(/bonding-curve|getBuyCost|getSellProceeds|getCurrentPrice|getSharePriceFloat|DEFAULT_CURVE_ID|sharesNum \* /)
    const hook = readFileSync(path.join(__dirname, '..', '..', 'hooks', 'useUserProfile.ts'), 'utf8')
    expect(hook).toMatch(/term_id curve_id shares updated_at/)
    expect(hook).toMatch(/putInOf\(wei\(pos\.total_deposit_assets_after_total_fees\), wei\(pos\.total_redeem_assets_for_receiver\)\)/)
  })
})
