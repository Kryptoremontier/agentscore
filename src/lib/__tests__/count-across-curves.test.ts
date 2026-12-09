/**
 * Etap 10a, commit 2: a person is a person on any curve (thesis P3 + P7, plan §5.5).
 *
 * - A person = a wallet with live shares on any curve of an attestation triple. Positions made
 *   before Etap 10a are on curve 1, new ones on curve 2; a wallet on both is one person.
 * - A person's amount = tTRUST put in minus taken out, summed across curves. Never shares: on
 *   curve 2 a share is not a tTRUST.
 * - The tier's threshold is in tTRUST put in.
 * - One dust floor, 0.01 tTRUST per trust context, next to the ladder. Past it the amount decides nothing.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  aggregateAttestations, attesterPositionOf, fetchAttestations,
  type RawAttestation, type AttesterPosition,
} from '../attestation-reader'
import { summarizeAttesters, countedAttesters } from '../agent-profile'
import {
  calculateAgentTier, AGENT_TIER_LADDER, DUST_FLOOR_WEI, DUST_FLOOR_DEPOSIT_WEI, isPastDustFloor, DEFAULT_TRUST_WEI,
} from '../agent-tier'
import { decideTrustGate, DEFAULT_GATE_POLICY } from '../trust-gate'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { rowsFromIndex } from '../your-trust'
import { installFakeHasura } from './fake-hasura'

const AGENT = '0x' + 'a9'.repeat(32)
const ctx = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const CODING = ctx('AI / Coding'), SOCIAL = ctx('Social'), CRYPTO = ctx('Crypto / Onchain')
const W = (n: number) => `0x${String(n).padStart(40, '0')}`
const E = (t: string) => BigInt(Math.round(Number(t) * 1e6)) * 10n ** 12n // tTRUST → wei, 6 decimals
const pos = (wallet: string, shares: bigint, putInWei: bigint): AttesterPosition => ({ wallet, shares, putInWei, since: 0 })
const triple = (domain = CODING, support: AttesterPosition[] = [], oppose: AttesterPosition[] = [], tripleId = 't'): RawAttestation =>
  ({ tripleId, agentId: AGENT, agentName: 'Agent', domainTermId: domain.termId, supportPositions: support, opposePositions: oppose })
const tierOf = (raw: RawAttestation[]) => calculateAgentTier(summarizeAttesters(aggregateAttestations(raw)), [])
const META = { dataAgeSeconds: 0, dataReadAt: '2026-12-06T00:00:00.000Z' }

// What 0.04 tTRUST becomes on curve 2 (testnet 13579, SLOPE 2e18, OFFSET 5e17; plan §7.6): every
// deposit keeps 0.0396 tTRUST, and the k-th person's shares are S(k) − S(k−1), S(k) = √(0.0396k + 0.25) − 0.5.
const KEPT = E('0.0396')
const sharesOfNth = (k: number) => {
  const S = (n: number) => Math.sqrt(0.0396 * n + 0.25) - 0.5
  return BigInt(Math.round((S(k) - S(k - 1)) * 1e12)) * 10n ** 6n
}

describe('a person is a wallet with live shares on any curve', () => {
  it('a curve-1 row and a curve-2 row of one wallet on one triple are one person, with one amount', () => {
    const [e] = aggregateAttestations([triple(CODING, [
      pos(W(1), E('0.0396'), E('0.0396')),        // curve 1, before Etap 10a
      pos(W(1), sharesOfNth(1), E('0.0396')),     // curve 2
    ])])
    expect(e.distinctAttesters).toBe(1)
    expect(e.attesters).toEqual([W(1)])
    expect(e.attesterStakes[0].putInWei).toBe(E('0.0792'))
    expect(e.totalStake).toBe(E('0.0792'))
    expect(e.positionCount).toBe(2)
    expect(summarizeAttesters([e])).toHaveLength(1)
  })

  it('a person only on curve 2 counts like a person only on curve 1', () => {
    const one = tierOf([triple(CODING, [pos(W(1), E('0.0396'), KEPT), pos(W(2), E('0.0396'), KEPT)])])
    const two = tierOf([triple(CODING, [pos(W(1), sharesOfNth(1), KEPT), pos(W(2), sharesOfNth(2), KEPT)])])
    expect(one.tier).toBe('trusted')
    expect(two).toMatchObject({ tier: 'trusted', attesters: 2, attestedWei: one.attestedWei })
  })

  it('a wallet that left curve 1 and is on curve 2 is live; what it took out is taken off its amount', () => {
    // The live row of 2026-10-01: put in 0.00495, took out 0.0049005, 0 shares. Then 0.04 on curve 2.
    const [e] = aggregateAttestations([triple(SOCIAL, [
      pos(W(1), 0n, 4_950_000_000_000_000n - 4_900_500_000_000_000n),
      pos(W(1), sharesOfNth(1), KEPT),
    ])])
    expect(e.distinctAttesters).toBe(1)
    expect(e.positionCount).toBe(1) // one live row
    expect(e.attesterStakes[0].putInWei).toBe(KEPT + 49_500_000_000_000n)
  })

  it('no shares on any curve → not a person, whatever the rows say they once put in', () => {
    expect(aggregateAttestations([triple(SOCIAL, [pos(W(1), 0n, 49_500_000_000_000n), pos(W(1), 0n, 0n)])])).toEqual([])
  })

  it('a wallet that took out more than it put in still holds shares: shown, amount 0, not counted', () => {
    // Curve 2: put in 0.0396, later redeemed half its shares for 0.045 (others had joined).
    const entries = aggregateAttestations([triple(CODING, [pos(W(1), sharesOfNth(1) / 2n, KEPT - E('0.045'))])])
    expect(entries[0].distinctAttesters).toBe(1)
    expect(entries[0].attesterStakes[0].putInWei).toBe(0n)
    expect(entries[0].totalStake).toBe(0n)
    const people = summarizeAttesters(entries)
    expect(people).toHaveLength(1)
    expect(countedAttesters(people)).toHaveLength(0)
  })
})

describe('the tier counts tTRUST put in, not shares', () => {
  it('the 9th, 10th and 11th person on curve 2 (0.04 each) hold about 0.075 shares together and give Verified', () => {
    const late = [9, 10, 11].map((k, i) => pos(W(i + 1), sharesOfNth(k), KEPT))
    const shares = late.reduce((s, p) => s + p.shares, 0n)
    expect(Number(shares) / 1e18).toBeCloseTo(0.0751, 3)                       // ≈ 0.075 shares
    expect(shares).toBeLessThan(AGENT_TIER_LADDER.verified.minAttestedWei)      // the old rule (shares) would stop at Established
    const tier = tierOf([triple(CODING, late)])
    expect(tier).toMatchObject({ tier: 'verified', attesters: 3, attestedWei: 3n * KEPT }) // 3 × 0.0396 = 0.1188 tTRUST
  })

  it('the default trust (0.04) still reaches each rung with its minimum people, on curve 2 and with the entry fee', () => {
    expect(DEFAULT_TRUST_WEI).toBe(E('0.04'))
    const people = (n: number, kept: bigint) => [triple(CODING, Array.from({ length: n }, (_, i) => pos(W(i + 1), sharesOfNth(i + 1), kept)))]
    for (const kept of [E('0.0396'), E('0.0392')]) { // 1% protocol fee; 2% with the entry fee
      expect(tierOf(people(1, kept)).tier).toBe('unverified')
      expect(tierOf(people(2, kept)).tier).toBe('trusted')
      expect(tierOf(people(3, kept)).tier).toBe('verified')
    }
  })

  it('money never counts: one wallet with 100 tTRUST is one person, Unverified', () => {
    expect(tierOf([triple(CODING, [pos(W(1), E('60'), E('100'))])])).toMatchObject({ tier: 'unverified', attesters: 1 })
  })

  it('positions made before Etap 10a count exactly as before (the live rows of 2026-12-06: shares = tTRUST put in)', () => {
    const KRYPTO = '0x139219107C1eBE569f543C581b3B807Cf6740006'
    const luda = aggregateAttestations([
      triple(ctx('Knowledge / Productivity'), [pos(KRYPTO, 30_690_000_000_000_000n, 30_690_000_000_000_000n)], [], 'kp'),
      triple(CODING, [pos(KRYPTO, 9_900_000_000_000_000n, 9_900_000_000_000_000n)], [], 'ai'),
      triple(SOCIAL, [pos('0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C', 0n, 49_500_000_000_000n)], [], 'so'), // redeemed 2026-11-23
    ])
    expect(luda.map((e) => [e.domain.label, e.distinctAttesters, e.totalStake])).toEqual([
      ['Knowledge / Productivity', 1, 30_690_000_000_000_000n],
      ['AI / Coding', 1, 9_900_000_000_000_000n],
    ])
    const people = summarizeAttesters(luda)
    expect(people).toEqual([{ wallet: KRYPTO, domains: ['Knowledge / Productivity', 'AI / Coding'], totalStake: 40_590_000_000_000_000n, countedStake: 40_590_000_000_000_000n }])
    expect(calculateAgentTier(people, [])).toMatchObject({ tier: 'unverified', attesters: 1, attestedWei: 40_590_000_000_000_000n })
    // Captain Dackie: one person, from a 0.01 deposit (0.0099 kept) — still one person.
    const dackie = summarizeAttesters(aggregateAttestations([triple(CRYPTO, [pos(KRYPTO, 9_900_000_000_000_000n, 9_900_000_000_000_000n)])]))
    expect(countedAttesters(dackie)).toHaveLength(1)
  })
})

describe('one dust floor: 0.01 tTRUST, next to the ladder', () => {
  it('is a 0.01 tTRUST deposit; on the amount put in that is 0.0098 (the vault keeps 98–99%)', () => {
    expect(DUST_FLOOR_DEPOSIT_WEI).toBe(E('0.01'))
    expect(DUST_FLOOR_WEI).toBe(E('0.0098'))
    expect(isPastDustFloor(E('0.0099'))).toBe(true)   // a 0.01 deposit, 1% protocol fee (measured)
    expect(isPastDustFloor(E('0.0098'))).toBe(true)   // …and with the 1% entry fee (measured)
    expect(isPastDustFloor(E('0.00495'))).toBe(false) // a 0.005 deposit
    expect(isPastDustFloor(0n)).toBe(false)
  })

  it('below the floor a person is shown and does not count: not for the tier, not for the gate', () => {
    const raw = [triple(CODING, [pos(W(1), E('0.0396'), KEPT), pos(W(2), E('0.0396'), KEPT), pos(W(3), E('0.00495'), E('0.00495'))])]
    const entries = aggregateAttestations(raw)
    expect(entries[0].distinctAttesters).toBe(3)                       // all three are on the page
    const people = summarizeAttesters(entries)
    expect(people).toHaveLength(3)
    expect(countedAttesters(people).map((p) => p.wallet)).toEqual([W(1), W(2)])
    expect(calculateAgentTier(people, [])).toMatchObject({ tier: 'trusted', attesters: 2, attestedWei: 2n * KEPT })
    const gate = decideTrustGate({ status: 'found', attested: entries }, { minPeople: 3 }, META)
    expect(gate).toMatchObject({ decision: 'deny', peopleVouching: 2 })
    expect(gate.areas).toEqual([{ area: 'AI / Coding', people: 2, tTrust: '0.0792' }])
  })

  it('the floor is per trust context: 0.005 in each of three contexts is not a person', () => {
    const raw = [CODING, SOCIAL, CRYPTO].map((d, i) => triple(d, [pos(W(1), E('0.00495'), E('0.00495'))], [], `t${i}`))
    const people = summarizeAttesters(aggregateAttestations(raw))
    expect(people[0]).toMatchObject({ totalStake: 3n * E('0.00495'), countedStake: 0n })
    expect(decideTrustGate({ status: 'found', attested: aggregateAttestations(raw) }, DEFAULT_GATE_POLICY, META)).toMatchObject({ decision: 'deny', peopleVouching: 0, areas: [] })
  })

  it('past the floor the amount decides nothing: 0.01 and 100 tTRUST are one person each', () => {
    const small = tierOf([triple(CODING, [pos(W(1), E('0.0099'), E('0.0099')), pos(W(2), E('0.0099'), E('0.0099'))])])
    const big = tierOf([triple(CODING, [pos(W(1), E('99'), E('99')), pos(W(2), E('99'), E('99'))])])
    expect(small.attesters).toBe(2)
    expect(big.attesters).toBe(2)
    expect(small.tier).toBe('unverified') // 0.0198 tTRUST: under the rung's 0.05, which is the ladder's rule, not the floor's
    expect(big.tier).toBe('trusted')
  })

  it('MIN_STAKE = 0.1 stays only in the backing score', () => {
    const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')
    expect(src('api-data.ts')).toMatch(/const MIN_STAKE = 0\.1\b/)
    for (const f of ['agent-tier.ts', 'attestation-reader.ts', 'agent-profile.ts', 'trust-gate.ts', 'north-star.ts']) {
      expect(src(f), f).not.toMatch(/(const|let|var) MIN_STAKE\b/)
    }
    expect(src('agent-tier.ts').indexOf('DUST_FLOOR_DEPOSIT_WEI')).toBeGreaterThan(src('agent-tier.ts').indexOf('AGENT_TIER_LADDER = {'))
  })
})

describe('the read: every curve, the amounts from the indexer, never guessed', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const T = '0x' + 'b1'.repeat(32)
  const tripleRow = { term_id: T, counter_term_id: null, subject: { term_id: AGENT, label: 'Agent' }, object: { term_id: CODING.termId } }
  const fake = (positions: unknown[]) => installFakeHasura({ tables: [
    { match: (q) => q.includes('GetAttestationTriple'), field: 'triples', rows: [tripleRow] },
    { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: positions },
  ] })
  const row = (wallet: string, curve: string, shares: string, deposited: string, redeemed = '0') =>
    ({ id: `${T}-${curve}-${wallet}`, term_id: T, account_id: wallet, curve_id: curve, shares, total_deposit_assets_after_total_fees: deposited, total_redeem_assets_for_receiver: redeemed })

  it('asks for the curve and both amount columns, and filters on the term only (so every curve comes back)', async () => {
    const h = fake([row(W(1), '1', '39600000000000000', '39600000000000000')])
    await fetchAttestations({ subjectId: AGENT })
    const q = h.rowCalls('positions')[0].query
    expect(q).toMatch(/curve_id/)
    expect(q).toMatch(/total_deposit_assets_after_total_fees/)
    expect(q).toMatch(/total_redeem_assets_for_receiver/)
    expect(q).toMatch(/where: \{ term_id: \{ _in: \$vaultIds \} \}/) // no curve filter
  })

  it('a curve-1 person and a curve-2 person side by side: two people, amounts in tTRUST put in', async () => {
    fake([
      row(W(1), '1', '39600000000000000', '39600000000000000'),
      row(W(2), '2', String(sharesOfNth(1)), '39600000000000000'),
      row(W(1), '2', String(sharesOfNth(2)), '39600000000000000'), // W(1) again, now on curve 2
    ])
    const [e] = await fetchAttestations({ subjectId: AGENT })
    expect(e.distinctAttesters).toBe(2)
    expect(Object.fromEntries(e.attesterStakes.map((a) => [a.wallet, a.putInWei]))).toEqual({ [W(1)]: 2n * KEPT, [W(2)]: KEPT })
    expect(e.totalStake).toBe(3n * KEPT)
    expect(calculateAgentTier(summarizeAttesters([e]), []).tier).toBe('trusted')
  })

  it('a row whose amounts the indexer did not return fails the read: never a person with a guessed amount', async () => {
    fake([{ id: 'x', term_id: T, account_id: W(1), curve_id: '2', shares: '5', total_deposit_assets_after_total_fees: null, total_redeem_assets_for_receiver: '0' }])
    await expect(fetchAttestations({ subjectId: AGENT })).rejects.toThrow(/amounts not read/)
    expect(() => attesterPositionOf({ term_id: T, account_id: W(1), shares: 'not-a-number' })).toThrow()
  })
})

describe('"Your trust" rows: one per curve, each with what it put in', () => {
  const T = ('0x' + 'c1'.repeat(32)) as `0x${string}`
  const triples = [{ term_id: T, object_id: SOCIAL.termId }]
  it('a wallet on curve 1 and on curve 2 of one triple has two rows; the amount is put in minus taken out', () => {
    const rows = rowsFromIndex(triples, [
      { term_id: T, curve_id: '1', shares: '30690000000000000', total_deposit_assets_after_total_fees: '30690000000000000', total_redeem_assets_for_receiver: '0' },
      { term_id: T, curve_id: '2', shares: '19072480940518937', total_deposit_assets_after_total_fees: '39600000000000000', total_redeem_assets_for_receiver: '21000000000000000' },
    ])
    expect(rows.map((r) => [r.curveId, r.shares, r.putInWei])).toEqual([
      [1n, 30_690_000_000_000_000n, 30_690_000_000_000_000n],
      [2n, 19_072_480_940_518_937n, 18_600_000_000_000_000n],
    ])
  })
  it('a live row without readable amounts is a failed read, not a row with a guess', () => {
    expect(() => rowsFromIndex(triples, [{ term_id: T, curve_id: '2', shares: '5' } as never])).toThrow(/amounts not read/)
  })
})
