/**
 * Etap 10a — being early, read from the contract before a person signs (thesis P7).
 *
 * The trust dialog shows two amounts: "If you redeem right away" and "If everyone before you
 * redeems first". Both come from the contract (a simulated deposit, then its own answers); any
 * failed read leaves no number and a disabled button. The "Rewards of being early" line lives in
 * the person's own dialog and nowhere else.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { decodeFunctionData, encodeFunctionResult, stringToHex, type Abi } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import { previewEarlyTrust } from '../early-trust'
import { getMultiVaultAddress } from '../intuition'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_CURVE_ID } from '../curves'
import type { AttestPlan } from '../attest-service'
import { EarlyTrustLines, canSignTrust, nthPerson, type EarlyState } from '../../components/attest/EarlyTrust'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const MV = MultiVaultAbi as Abi
const MULTIVAULT = getMultiVaultAddress(13579)
const REGISTRY = '0x2AFC4949Dd3664219AA2c20133771658E93892A1'
const ME = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C' as const
const AGENT = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a' as const
const TRIPLE = '0x8e7d947179f66267300ba40378dc9b0816a2046fe9d39cc88c1dad60919ee428' as const
const SOCIAL = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'Social')!
const STAKE = 40_000_000_000_000_000n // 0.04 tTRUST

// What the contract answers in this test: the measured shares of a first 0.04 Trust, and round
// amounts for the rest (gross 0.04 → net 0.039204 is the vault's 1.99% on a redemption).
const SHARES = 38_144_961_881_037_875n
const NET_NOW = 39_204_000_000_000_000n
const GROSS_NOW = 40_000_000_000_000_000n
const BOTTOM_GROSS = 33_160_000_000_000_000n
const TRIPLE_COST = 1_000_000_000_000_000n
const ATOM_COST = 2_000_000_000_000_000n

interface SimCall { from: string; to: string; value: string; data: `0x${string}` }
type Over = Partial<{ revert: string; simulateFails: boolean; registryFails: boolean; shares: bigint }>

function fakeClient(over: Over = {}) {
  const sims: SimCall[][] = []
  const request = vi.fn(async ({ method, params }: { method: string; params: [{ blockStateCalls: Array<{ calls: SimCall[]; stateOverrides: Record<string, { balance: string }> }> }, string] }) => {
    expect(method).toBe('eth_simulateV1')
    if (over.simulateFails) throw new Error('rpc down')
    const calls = params[0].blockStateCalls[0].calls
    sims.push(calls)
    return [{
      calls: calls.map((c) => {
        const { functionName } = decodeFunctionData({ abi: MV, data: c.data })
        if (functionName === over.revert) return { status: '0x0', returnData: '0x' }
        const result = functionName === 'deposit' ? (over.shares ?? SHARES)
          : functionName === 'previewRedeem' ? [NET_NOW, SHARES]
          : functionName === 'convertToAssets' ? GROSS_NOW
          : [TRIPLE] // createAtoms / createTriples: bytes32[]
        return { status: '0x1', returnData: encodeFunctionResult({ abi: MV, functionName, result: result as never }) }
      }),
    }]
  })
  const readContract = vi.fn(async ({ address, functionName }: { address: string; functionName: string; args?: readonly unknown[] }) => {
    if (address === REGISTRY) { if (over.registryFails) throw new Error('rpc down'); return BOTTOM_GROSS }
    if (functionName === 'getBondingCurveConfig') return { registry: REGISTRY, defaultCurveId: 1n }
    if (functionName === 'getTripleCost') return TRIPLE_COST
    if (functionName === 'getAtomCost') return ATOM_COST
    throw new Error(`unexpected read ${functionName}`)
  })
  const client = { chain: { id: 13579 }, request, readContract, getBlockNumber: vi.fn(async () => 9_586_704n) }
  return { client: client as never, request, readContract, sims }
}

const plan = (p: AttestPlan['path'], missing = p === 'create_atoms_and_triple' ? [SOCIAL] : []): AttestPlan => ({ path: p, tripleId: TRIPLE, missingAtoms: missing })
const decode = (c: SimCall) => decodeFunctionData({ abi: MV, data: c.data })

describe('the two amounts come from the contract', () => {
  it('the triple exists: the deposit on the trust curve, simulated from the person\'s own address; then the contract\'s answers', async () => {
    const { client, sims, readContract, request } = fakeClient()
    const out = await previewEarlyTrust(client, ME, AGENT, SOCIAL, plan('deposit'), STAKE)

    // 1. the deposit alone, for its shares; 2. the same deposit, then previewRedeem and convertToAssets in that state.
    expect(sims.map((s) => s.map((c) => decode(c).functionName))).toEqual([['deposit'], ['deposit', 'previewRedeem', 'convertToAssets']])
    const deposit = sims[0][0]
    expect(deposit.from).toBe(ME)
    expect(deposit.to).toBe(MULTIVAULT)
    expect(BigInt(deposit.value)).toBe(STAKE)
    expect(decode(deposit).args).toEqual([ME, TRIPLE, TRUST_CURVE_ID, 0n])
    expect(TRUST_CURVE_ID).toBe(2n)
    expect(decode(sims[1][1]).args).toEqual([TRIPLE, 2n, SHARES])
    // Every read sits on the same block.
    expect(request.mock.calls.every(([r]) => r.params[1] === '0x' + 9_586_704n.toString(16))).toBe(true)
    // The bottom of the curve: the curve contract's own previewRedeem(shares, totalShares = shares, totalAssets = 0, curve 2).
    const bottom = readContract.mock.calls.find(([c]) => c.address === REGISTRY)![0]
    expect(bottom).toMatchObject({ functionName: 'previewRedeem', args: [SHARES, SHARES, 0n, 2n], blockNumber: 9_586_704n })

    expect(out.shares).toBe(SHARES)
    expect(out.redeemRightAwayWei).toBe(NET_NOW) // the vault's own previewRedeem, after its fees
    expect(out.redeemAfterOthersWei).toBe(BOTTOM_GROSS * NET_NOW / GROSS_NOW) // the same fees on the bottom amount
    expect(out.redeemAfterOthersWei).toBe(32_500_116_000_000_000n)
    expect(out.blockNumber).toBe(9_586_704n)
  })

  it('a new triple, and a new context atom first: created inside the simulation, in the app\'s order', async () => {
    const { client, sims } = fakeClient()
    await previewEarlyTrust(client, ME, AGENT, SOCIAL, plan('create_triple'), STAKE)
    expect(sims[0].map((c) => decode(c).functionName)).toEqual(['createTriples', 'deposit'])
    expect(decode(sims[0][0]).args).toEqual([[AGENT], [IS_SKILLED_IN.termId], [SOCIAL.termId], [TRIPLE_COST]])
    expect(BigInt(sims[0][0].value)).toBe(TRIPLE_COST)

    const b = fakeClient()
    await previewEarlyTrust(b.client, ME, AGENT, SOCIAL, plan('create_atoms_and_triple'), STAKE)
    expect(b.sims[1].map((c) => decode(c).functionName)).toEqual(['createAtoms', 'createTriples', 'deposit', 'previewRedeem', 'convertToAssets'])
    expect(decode(b.sims[0][0]).args).toEqual([[stringToHex(SOCIAL.payload)], [ATOM_COST]])
  })

  it('any failed read throws: there is never a number that was not read', async () => {
    const run = (over: Over, stake = STAKE) => previewEarlyTrust(fakeClient(over).client, ME, AGENT, SOCIAL, plan('deposit'), stake)
    await expect(run({ simulateFails: true })).rejects.toThrow()
    await expect(run({ registryFails: true })).rejects.toThrow()
    await expect(run({ revert: 'deposit' })).rejects.toThrow(/reverted/)
    await expect(run({ revert: 'previewRedeem' })).rejects.toThrow(/reverted/)
    await expect(run({ shares: 0n })).rejects.toThrow()
    await expect(run({}, 0n)).rejects.toThrow()
  })

  it('a simulation only: the module has no way to send anything', () => {
    const src = code('lib/early-trust.ts')
    expect(src).not.toMatch(/writeContract|sendTransaction|sendRawTransaction|walletClient|WriteConfig|FEE_PROXY|privateKey/)
    expect(src).toMatch(/eth_simulateV1/)
  })
})

describe('the dialog: two amounts, or no number', () => {
  const lines = (early: EarlyState | null, nth: number | null = null) => renderToStaticMarkup(createElement(EarlyTrustLines, { early, nth }))
  const ok: EarlyState = { status: 'ok', redeemRightAwayWei: 39_203_999_998_039_796n, redeemAfterOthersWei: 32_454_000_000_000_000n }

  it('read: the rule, the person\'s place, and both amounts with Intuition\'s words', () => {
    const html = lines(ok, 4)
    expect(html).toContain('You’d be the 4th person. ')
    expect(html).toContain('Rewards of being early: if more people trust it after you, your Trust can grow. If people before you redeem, it shrinks.')
    expect(html).toMatch(/data-testid="early-right-away">.*If you redeem right away.*0\.0392 tTRUST/)
    expect(html).toMatch(/data-testid="early-after-others">.*If everyone before you redeems first.*0\.0325 tTRUST/)
  })
  it('the people here were not read → no place is claimed; the amounts stay', () => {
    const html = lines(ok, null)
    expect(html).not.toContain('You’d be')
    expect(html).toContain('0.0392 tTRUST')
  })
  it('reading, or failed → no amount on screen; failed offers a retry', () => {
    for (const state of [{ status: 'reading' }, { status: 'failed' }] as EarlyState[]) {
      const html = lines(state, 4)
      expect(html, state.status).not.toMatch(/\d\.\d+ tTRUST/)
      expect(html).not.toContain('data-testid="early-right-away"')
    }
    const failed = lines({ status: 'failed' })
    expect(failed).toContain('We couldn’t read this right now. Try again in a minute.')
    expect(failed).toContain('data-testid="early-retry"')
    expect(lines(null)).toBe('')
  })
  it('the sign rule: the cost read, both amounts read, the right network', () => {
    expect(canSignTrust(true, ok, false)).toBe(true)
    expect(canSignTrust(true, null, false)).toBe(false)
    expect(canSignTrust(true, { status: 'reading' }, false)).toBe(false)
    expect(canSignTrust(true, { status: 'failed' }, false)).toBe(false)
    expect(canSignTrust(false, ok, false)).toBe(false)
    expect(canSignTrust(true, ok, true)).toBe(false)
    const dialog = code('components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/disabled=\{!domain \|\| !stakeWei \|\| !usedIt \|\| !!blocked \|\| !sideRead \|\| belowMinimum \|\| enough\.status !== 'enough' \|\| !canSignTrust\(!!preview, early, wrongNetwork\)\}/)
    expect(dialog).toMatch(/\.catch\(\(\) => \{ if \(!cancelled\) setEarly\(\{ status: 'failed' \}\) \}\)/)
  })
  it('the person\'s place: the people already here plus one; nothing when they were not read or the wallet is one of them', () => {
    expect(nthPerson([], ME)).toBe(1)
    expect(nthPerson(['0xa', '0xb', '0xc'], ME)).toBe(4)
    expect(nthPerson(['0xa', ME.toLowerCase()], ME)).toBeNull()
    expect(nthPerson(null, ME)).toBeNull()
    expect(nthPerson(['0xa'], undefined)).toBeNull()
  })
  it('"You count toward its tier from": only for a wallet that was not here, past the dust floor, with the block\'s time', () => {
    expect(copy.youCountFrom(Date.UTC(2026, 11, 13))).toBe('You count toward its tier from Dec 13.')
    const dialog = code('components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/if \(newHere && stakeWei >= DUST_FLOOR_DEPOSIT_WEI\)/)
    expect(dialog).toMatch(/Number\(b\.timestamp\) \* 1000 \+ COUNTS_AFTER_MS/)
    expect(dialog).toMatch(/\.catch\(\(\) => null\)/)
    expect(dialog).toMatch(/\{result\.countsFrom !== null && \(/)
  })
})

describe('"Rewards of being early" appears only in the person\'s own dialog', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f)
    return statSync(p).isDirectory() ? (f === '__tests__' ? [] : files(p)) : /\.(ts|tsx)$/.test(f) ? [p] : []
  })
  const all = files(SRC).map((p) => ({ file: path.relative(SRC, p).split(path.sep).join('/'), text: readFileSync(p, 'utf8') }))

  it('the words are written once, in the copy', () => {
    expect(all.filter((f) => /rewards of being early/i.test(f.text)).map((f) => f.file)).toEqual(['lib/people-copy.ts'])
  })
  it('only the dialog\'s own view uses the line and the two amounts, and only the trust dialog draws that view', () => {
    const uses = (re: RegExp) => all.filter((f) => f.file !== 'lib/people-copy.ts' && re.test(f.text)).map((f) => f.file).sort()
    expect(uses(/\bEARLY_RULE\b/)).toEqual(['components/attest/EarlyTrust.tsx'])
    expect(uses(/\bEARLY_RIGHT_AWAY\b|\bEARLY_AFTER_OTHERS\b|\byoudBeNth\b/)).toEqual(['components/attest/EarlyTrust.tsx'])
    expect(uses(/\bEarlyTrustLines\b/)).toEqual(['components/attest/AttestButton.tsx', 'components/attest/EarlyTrust.tsx'])
    expect(uses(/\bpreviewEarlyTrust\b/)).toEqual(['components/attest/AttestButton.tsx', 'lib/early-trust.ts'])
  })
  it('never on a card, a badge, the builder\'s block, the share image or a machine surface', () => {
    const elsewhere = all.filter((f) => /components\/(agents|builder|landing|check|shared|profile)\/|app\/api\/|app\/llms\.txt\/|app\/check\/|lib\/(trust-gate|api-data|agent-card|agent-surface|badge)/.test(f.file))
    expect(elsewhere.length).toBeGreaterThan(20)
    for (const f of elsewhere) {
      expect(f.text, f.file).not.toMatch(/EARLY_RULE|EARLY_RIGHT_AWAY|EARLY_AFTER_OTHERS|youdBeNth|EarlyTrustLines|previewEarlyTrust|being early/i)
    }
  })
})
