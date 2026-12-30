/**
 * Etap 12 — two honest warnings (plan §9 Etap 11 point 6, §5.8):
 *  - "The share price is X% below its peak: early holders have redeemed." from the indexer's price history (curve 2);
 *  - "One wallet holds X% of this side." from getDiversityDiagnostic, on tTRUST put in (never shares).
 * Each only when true; a failed read is no line (null), never a zero; never part of the count, the tier or the gate.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  belowPeakPercent, belowPeakWarnings, oneWalletWarnings, warningsFor,
  BELOW_PEAK_MIN_PERCENT, ONE_WALLET_MIN_FRACTION,
} from '../honest-warnings'
import { getHonestWarnings, sideHistoriesOf, readPriceHistory, PRICE_HISTORY_QUERY } from '../honest-warnings-data'
import { belowPeakLine, oneWalletLine, WORDS_NOT_ON_AGENT_SCREENS } from '../people-copy'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import type { AttestedEntry, PersonStake } from '../attestation-reader'

const E18 = 10n ** 18n
const E16 = 10n ** 16n
const D0 = CANONICAL_DOMAINS_REGISTRY[0]
const D1 = CANONICAL_DOMAINS_REGISTRY[1]
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`
const stake = (i: number, wei: bigint, shares = 1n): PersonStake => ({ wallet: W(i), shares, putInWei: wei, since: 0 })
const entry = (domain = D0, trust: PersonStake[] = [], against: PersonStake[] = []) =>
  ({ domain, attesterStakes: trust, againstStakes: against }) as unknown as AttestedEntry

describe('the share price below its peak', () => {
  it('whole percent, rounded down, only when below by at least 1%', () => {
    expect(BELOW_PEAK_MIN_PERCENT).toBe(1)
    expect(belowPeakPercent(100n * E16, 38n * E16)).toBe(62)
    expect(belowPeakPercent(1000n, 995n)).toBeNull() // 0.5%: not said
    expect(belowPeakPercent(1000n, 990n)).toBe(1)
    expect(belowPeakPercent(E18, E18)).toBeNull() // at its peak: nothing to say
    expect(belowPeakPercent(null, E18)).toBeNull() // no history on curve 2: nothing to say
    expect(belowPeakPercent(E18, null)).toBeNull()
    expect(belowPeakPercent(0n, 0n)).toBeNull()
  })
  it('one warning per side that is below, with its place', () => {
    const w = belowPeakWarnings([
      { area: 'AI / Coding', side: 'trust', peak: 2n * E18, last: E18 },
      { area: 'AI / Coding', side: 'against', peak: E18, last: E18 },
      { area: 'Social', side: 'against', peak: 4n * E18, last: E18 },
    ])
    expect(w).toEqual([
      { kind: 'below-peak', area: 'AI / Coding', side: 'trust', percent: 50 },
      { kind: 'below-peak', area: 'Social', side: 'against', percent: 75 },
    ])
  })
})

describe('one wallet holds most of a side', () => {
  it('more than half, with at least two people there', () => {
    expect(ONE_WALLET_MIN_FRACTION).toBe(0.5)
    const w = oneWalletWarnings([entry(D0, [stake(1, 62n * E16), stake(2, 38n * E16)])])
    expect(w).toEqual([{ kind: 'one-wallet', area: D0.label, side: 'trust', percent: 62 }])
  })
  it('exactly half, or one person alone: not said', () => {
    expect(oneWalletWarnings([entry(D0, [stake(1, E16 * 5n), stake(2, E16 * 5n)])])).toEqual([])
    expect(oneWalletWarnings([entry(D0, [stake(1, E18)])])).toEqual([])
  })
  it('tTRUST put in, never shares: a curve-2 early person with many shares and the same deposit holds half', () => {
    // Same 0.04 put in; the first one got 10x the shares on curve 2. By shares that is 91%; by tTRUST 50%.
    expect(oneWalletWarnings([entry(D0, [stake(1, 4n * E16, 1000n), stake(2, 4n * E16, 100n)])])).toEqual([])
  })
  it('each side on its own, each context on its own', () => {
    const w = oneWalletWarnings([
      entry(D0, [stake(1, E16), stake(2, E16), stake(3, E16)], [stake(4, 9n * E16), stake(5, E16)]),
      entry(D1, [stake(6, 3n * E16), stake(7, E16)]),
    ])
    expect(w).toEqual([
      { kind: 'one-wallet', area: D0.label, side: 'against', percent: 90 },
      { kind: 'one-wallet', area: D1.label, side: 'trust', percent: 75 },
    ])
    expect(warningsFor(w, D0.label, 'against')).toHaveLength(1)
    expect(warningsFor(w, D0.label, 'trust')).toHaveLength(0)
  })
})

describe('the read', () => {
  const ok = { prices: async () => [{ area: D0.label, side: 'trust' as const, peak: 2n * E18, last: E18 }], attestations: async () => [entry(D0, [stake(1, 9n * E16), stake(2, E16)])] }
  it('both warnings together', async () => {
    const r = await getHonestWarnings('0xabc', ok)
    expect(r!.warnings.map((w) => [w.kind, w.percent])).toEqual([['below-peak', 50], ['one-wallet', 90]])
    expect(typeof r!.readAt).toBe('string')
  })
  it('a failed read on either part is null (no line at all), never a zero', async () => {
    expect(await getHonestWarnings('0xabc', { ...ok, prices: async () => { throw new Error('down') } })).toBeNull()
    expect(await getHonestWarnings('0xabc', { ...ok, attestations: async () => { throw new Error('down') } })).toBeNull()
  })
  it('nothing true: an empty list, not a line', async () => {
    expect((await getHonestWarnings('0xabc', { prices: async () => [], attestations: async () => [] }))!.warnings).toEqual([])
  })
  it('the indexer rows: each side, curve 2 only, a side not read throws', async () => {
    expect(PRICE_HISTORY_QUERY).toContain('curve_id: { _eq: $curve }')
    const rows = [{
      term_id: '0x1', counter_term_id: '0x2', object_id: D0.termId,
      term: { peak: { aggregate: { max: { share_price: '2000' } } }, last: [{ share_price: '1000' }] },
      counter_term: { peak: { aggregate: { max: { share_price: null } } }, last: [] },
    }]
    expect(sideHistoriesOf(rows)).toEqual([
      { area: D0.label, side: 'trust', peak: 2000n, last: 1000n },
      { area: D0.label, side: 'against', peak: null, last: null },
    ])
    expect(() => sideHistoriesOf([{ ...rows[0], term: { peak: rows[0].term.peak, last: null as unknown as [] } }])).toThrow()
    let vars: Record<string, unknown> | undefined
    const req = async <T,>(_q: string, v?: Record<string, unknown>) => { vars = v; return { triples: rows } as T }
    await readPriceHistory('0xsubject', req)
    expect(vars).toMatchObject({ subject: '0xsubject', curve: '2' })
    await expect(readPriceHistory('0xs', async <T,>() => ({}) as T)).rejects.toThrow()
  })
})

describe('words, and never part of the count', () => {
  it('the two sentences', () => {
    expect(belowPeakLine(62)).toBe('The share price is 62% below its peak: early holders have redeemed.')
    expect(oneWalletLine(62)).toBe('One wallet holds 62% of this side.')
    for (const s of [belowPeakLine(1), oneWalletLine(1)]) for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(s.toLowerCase()).not.toContain(w.toLowerCase())
  })
  it('the tier, the gate, the reader and the stats do not import the warnings', () => {
    const lib = join(__dirname, '..')
    for (const f of ['agent-tier.ts', 'trust-gate.ts', 'gate-any-id.ts', 'attestation-reader.ts', 'agent-profile.ts', 'north-star.ts', 'api-data.ts']) {
      expect(readFileSync(join(lib, f), 'utf8'), f).not.toMatch(/honest-warnings/)
    }
  })
  it('the card and the dialog show them; nothing else in lib reads them', () => {
    const root = join(__dirname, '..', '..')
    expect(readFileSync(join(root, 'components', 'check', 'CheckResultCard.tsx'), 'utf8')).toContain('warnings={warnings?.warnings}')
    expect(readFileSync(join(root, 'components', 'trust', 'PeopleBlock.tsx'), 'utf8')).toContain('<HonestWarningLines warnings={warnings} showWhere />')
    expect(readFileSync(join(root, 'components', 'attest', 'AttestButton.tsx'), 'utf8')).toContain('HonestWarningLines')
    const readers = readdirSync(join(root, 'lib')).filter((f) => f.endsWith('.ts') && !f.startsWith('honest-warnings'))
      .filter((f) => readFileSync(join(root, 'lib', f), 'utf8').includes('honest-warnings'))
    expect(readers).toEqual([])
  })
})
