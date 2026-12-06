import { describe, it, expect } from 'vitest'
import {
  resolveReportCategory,
  aggregateReports,
  aggregateBackers,
  summarizeAttesters,
  profileSections,
  computeModalStatSummary,
  type RawReportRow,
  type PositionRow,
} from '../agent-profile'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'

const KNOWLEDGE = '0x8a0e3710014141458ee303a6cc504704ee3da370450d7f5cd5a898186a2f66e4'
const CRYPTO = '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'
const W1 = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const W2 = '0x048f2ed104c2B979d8fdFDA692C682cDCCcCE71b'
const AGENT = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
const COUNTER = '0x2fa8f846b504ad6e3bd24f2282c53bb194eb667354bacbd6cf054686ac19823f'

const att = (agentId: string, domain: string, positions: Array<[string, bigint]>): RawAttestation => ({
  tripleId: `t-${agentId}-${domain}`,
  agentId,
  agentName: 'A',
  domainTermId: domain,
  supportPositions: positions.map(([wallet, shares]) => ({ wallet, shares, putInWei: shares, since: 0 })),
  opposePositions: [],
})

describe('attestation-reader — per-attester stake (agent-filtered aggregation)', () => {
  it('sums a wallet\'s positions into one attesterStakes row, aligned with attesters', () => {
    const [e] = aggregateAttestations([att(AGENT, CRYPTO, [[W1, 5n], [W1.toLowerCase(), 7n], [W2, 1n]])])
    expect(e.distinctAttesters).toBe(2)
    expect(e.attesters).toEqual([W1, W2])
    expect(e.attesterStakes).toEqual([{ wallet: W1, shares: 12n, putInWei: 12n, since: 0 }, { wallet: W2, shares: 1n, putInWei: 1n, since: 0 }])
    expect(e.totalStake).toBe(13n)
  })
})

describe('summarizeAttesters — according to WHOM, across domains', () => {
  it('dedups a wallet across domains and lists every domain it attested', () => {
    const entries = aggregateAttestations([
      att(AGENT, CRYPTO, [[W1, 10n]]),
      att(AGENT, KNOWLEDGE, [[W1.toLowerCase(), 4n], [W2, 20n]]),
    ])
    const s = summarizeAttesters(entries)
    expect(s).toHaveLength(2)
    expect(s[0]).toEqual({ wallet: W2, domains: ['Knowledge / Productivity'], totalStake: 20n, countedStake: 0n }) // 20 wei: shown, below the dust floor
    // first-seen casing is preserved; identity is case-insensitive
    expect(s[1].wallet.toLowerCase()).toBe(W1.toLowerCase())
    expect([...s[1].domains].sort()).toEqual(['Crypto / Onchain', 'Knowledge / Productivity'])
    expect(s[1].totalStake).toBe(14n)
  })

  it('returns [] for no attestations', () => {
    expect(summarizeAttesters([])).toEqual([])
  })
})

describe('summarizeAttesters — only live stakes count (a wallet that sold out is not an attester)', () => {
  it('drops a 0-share stake even from entries not built by aggregateAttestations', () => {
    const [e] = aggregateAttestations([att(AGENT, CRYPTO, [[W1, 10n]])])
    const handBuilt = { ...e, attesterStakes: [...e.attesterStakes, { wallet: W2, shares: 0n, putInWei: 0n, since: 0 }] }
    const s = summarizeAttesters([handBuilt])
    expect(s.map((a) => a.wallet)).toEqual([W1])
  })

  it('a wallet live in one domain and sold out of another: 1 attester, only the live domain listed', () => {
    const entries = aggregateAttestations([
      att(AGENT, CRYPTO, [[W1, 10n]]),
      att(AGENT, KNOWLEDGE, [[W1, 0n], [W2, 0n]]),
    ])
    const s = summarizeAttesters(entries)
    expect(s).toEqual([{ wallet: W1, domains: ['Crypto / Onchain'], totalStake: 10n, countedStake: 0n }])
    // …and the sold-out domain is not "attested" at all: no entry, so no domain count either.
    expect(computeModalStatSummary({ attested: entries, reportCount: 0, backerCount: 0, backerVaultWei: 0n, signals: 0 }).domains).toBe(1)
  })
})

describe('live attester counts — testnet 2026-09-26, exact rows (is skilled in → canonical bucket)', () => {
  // Every attestation triple on testnet that day: 3 `is skilled in` triples whose object is a
  // canonical bucket (the other 70 `is skilled in` triples point elsewhere and are skipped):
  //   Captain Dackie → Crypto / Onchain         0xe8565630…  1 position, W1, 0.0099 tTRUST
  //   Luda           → Knowledge / Productivity 0x54c64639…  1 position, W1, 0.02079 tTRUST
  //   9ytshade.eth   → Social                   0x15bbaeb6…  no positions (never staked)
  // OPEN CLAW has no attestation triple. Same values the live modal printed (npm run shots).
  const DACKIE = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
  const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
  const NINE_YT = '0xff7efa59887f0adc377c7712ef547b9df7004efd64895f16f9f9ff3d9c67ca01'
  const SOCIAL = '0x9c7db27885e2e35f9a2f674943f61b02f321ea22d91dd48dea6d82647f884a91'
  const SOLD_OUT = '0x5555555555555555555555555555555555555555'
  const stats = (attested: ReturnType<typeof aggregateAttestations>) =>
    computeModalStatSummary({ attested, reportCount: 0, backerCount: 0, backerVaultWei: 0n, signals: 0 })

  it('Captain Dackie: 1 attester, 0.0099 tTRUST — and still 1 with a sold-out wallet on the same triple', () => {
    const live = stats(aggregateAttestations([att(DACKIE, CRYPTO, [[W1, 9_900_000_000_000_000n]])]))
    expect(live.attesters).toBe(1)
    expect(live.tTrustAttestedWei).toBe(9_900_000_000_000_000n)
    const withSoldOut = stats(aggregateAttestations([att(DACKIE, CRYPTO, [[W1, 9_900_000_000_000_000n], [SOLD_OUT, 0n]])]))
    expect(withSoldOut).toEqual(live)
  })

  it('Luda: 1 attester, 0.02079 tTRUST attested', () => {
    const s = stats(aggregateAttestations([att(LUDA, KNOWLEDGE, [[W1, 20_790_000_000_000_000n]])]))
    expect(s.attesters).toBe(1)
    expect(s.domains).toBe(1)
    expect(s.tTrustAttestedWei).toBe(20_790_000_000_000_000n)
  })

  it('OPEN CLAW: 0 attesters (no attestation triple)', () => {
    expect(stats(aggregateAttestations([])).attesters).toBe(0)
  })

  it('9ytshade.eth: a triple with no position is 0 attesters and 0 domains, not a phantom attested domain', () => {
    const s = stats(aggregateAttestations([att(NINE_YT, SOCIAL, [])]))
    expect(s.attesters).toBe(0)
    expect(s.domains).toBe(0)
  })
})

describe('resolveReportCategory', () => {
  it('reads the canonical form from the object label', () => {
    expect(resolveReportCategory('reported for', 'Phishing')).toBe('Phishing')
  })
  it('reads the testnet-era form from the predicate suffix', () => {
    expect(resolveReportCategory('reported_for_prompt_injection', 'some reason text')).toBe('Prompt injection')
  })
  it('never returns an empty category', () => {
    expect(resolveReportCategory(null, null)).toBe('Unspecified')
  })
})

describe('aggregateReports — who + how much, newest first', () => {
  const row = (id: string, created: string, objectLabel: string, creator = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'): RawReportRow => ({
    term_id: id,
    created_at: created,
    creator_id: creator,
    predicate: { term_id: '0x51f1', label: 'reported for' },
    object: { term_id: '0xobj', label: objectLabel },
  })
  const pos = (term: string, wallet: string, shares: string): PositionRow => ({ term_id: term, account_id: wallet, shares })

  it('attributes the report to the first staker, not the FeeProxy creator, and sums stake', () => {
    const out = aggregateReports([row('r1', '2026-08-11T21:57:35Z', 'Phishing')], [pos('r1', W2, '5'), pos('r1', W1, '3')])
    expect(out).toHaveLength(1)
    expect(out[0].reporter).toBe(W2)
    expect(out[0].stakeWei).toBe(8n)
    expect(out[0].category).toBe('Phishing')
  })

  it('falls back to creator_id when the triple has no positions', () => {
    const out = aggregateReports([row('r1', '2026-08-11T21:57:35Z', 'Scam', W1)], [])
    expect(out[0].reporter).toBe(W1)
    expect(out[0].stakeWei).toBe(0n)
  })

  it('sorts newest first', () => {
    const out = aggregateReports([row('old', '2026-07-01T00:00:00Z', 'Scam'), row('new', '2026-08-01T00:00:00Z', 'Spam')], [])
    expect(out.map((r) => r.tripleId)).toEqual(['new', 'old'])
  })

  it('empty state: no rows → []', () => {
    expect(aggregateReports([], [])).toEqual([])
  })
})

describe('aggregateBackers — staking on the agent is NOT attesting competence', () => {
  const pos = (term: string, wallet: string, shares: string): PositionRow => ({ term_id: term, account_id: wallet, shares })

  it('splits support (own vault) and oppose (counter-vault) per wallet, dedup case-insensitive', () => {
    const out = aggregateBackers(
      [pos(AGENT, W1, '10'), pos(AGENT, W1.toLowerCase(), '5'), pos(COUNTER, W2, '4'), pos(AGENT, W2, '1')],
      AGENT,
      COUNTER,
    )
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({ wallet: W1, supportShares: 15n, opposeShares: 0n })
    expect(out[1]).toMatchObject({ wallet: W2, supportShares: 1n, opposeShares: 4n })
  })

  it('ignores positions on unrelated vaults (e.g. an attestation triple) and zero-share rows', () => {
    const out = aggregateBackers([pos('0xsomeTriple', W1, '99'), pos(AGENT, W2, '0')], AGENT, null)
    expect(out).toEqual([])
  })

  it('OPEN CLAW shape: one real backer, no attestations → backer kept, not dropped', () => {
    const out = aggregateBackers([pos(AGENT, W1, '335060865858275579')], AGENT, null)
    expect(out).toHaveLength(1)
    expect(out[0].supportShares).toBe(335060865858275579n)
  })
})

describe('computeModalStatSummary — Etap 4b modal, attestation unit primary / vault secondary', () => {
  // Real fixtures (verified live) — not invented numbers. signals_aggregate checked live
  // 2026-09-16 for these exact term_ids: Dackie 0, Luda 1, OPEN CLAW 13.
  const DACKIE = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
  const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
  const OPEN_CLAW = '0x0d579846f21a66f35efafb2339d182e27560ec9f9d8ea64f7f1d9929d20a2d7d'

  it('Captain Dackie: 1 attester, 1 domain, 0.0099 tTRUST attested, 0 reports, 0 signals', () => {
    const attested = aggregateAttestations([att(DACKIE, CRYPTO, [[W1, 9_900_000_000_000_000n]])]) // 0.0099 tTRUST
    const summary = computeModalStatSummary({
      attested,
      reportCount: 0,
      backerCount: 0,
      backerVaultWei: 0n,
      signals: 0,
    })
    expect(summary.attesters).toBe(1)
    expect(summary.domains).toBe(1)
    expect(summary.tTrustAttestedWei).toBe(9_900_000_000_000_000n)
    expect(summary.reports).toBe(0)
    expect(summary.signals).toBe(0)
  })

  it('Luda: attesters come from her attestation row, Backers/signals come from the vault (independent numbers)', () => {
    const attested = aggregateAttestations([att(LUDA, KNOWLEDGE, [[W1, 1_000_000_000_000_000n]])])
    const summary = computeModalStatSummary({
      attested,
      reportCount: 0,
      backerCount: 1,
      backerVaultWei: 1_000_000_000_000_000n, // 0.0010 tTRUST vault stake — a DIFFERENT number from the attestation stake
      signals: 1, // real live count on her vault term_id
    })
    expect(summary.attesters).toBe(1)
    expect(summary.domains).toBe(1)
    expect(summary.backerCount).toBe(1)
    expect(summary.backerVaultWei).toBe(1_000_000_000_000_000n)
    expect(summary.signals).toBe(1)
  })

  it('OPEN CLAW: 13 signals on the vault (real live count) pass through untouched — proves the field is not silently zeroed', () => {
    const attested = aggregateAttestations([att(OPEN_CLAW, CRYPTO, [[W1, 1n]])])
    const summary = computeModalStatSummary({
      attested,
      reportCount: 0,
      backerCount: 1,
      backerVaultWei: 335_060_865_858_275_579n,
      signals: 13,
    })
    expect(summary.signals).toBe(13)
  })

  it('3 distinct attesters across 2 domains, one wallet attesting both -> 3 attesters, 2 domains (distinct-wallet count, not row count)', () => {
    const attested = aggregateAttestations([
      att(DACKIE, CRYPTO, [[W1, 10n], [W2, 5n]]),
      att(DACKIE, KNOWLEDGE, [[W2, 3n], [W2.toLowerCase(), 2n], ['0x9999999999999999999999999999999999999a', 1n]]),
    ])
    const summary = computeModalStatSummary({
      attested,
      reportCount: 2,
      backerCount: 4,
      backerVaultWei: 20n,
      signals: 6,
    })
    // 3 distinct wallets total (W1, W2, the third) even though there are 2 domain rows
    // and W2 appears in both — this is the "distinct-wallet count, not row count" guarantee.
    expect(summary.attesters).toBe(3)
    expect(summary.domains).toBe(2)
    expect(summary.tTrustAttestedWei).toBe(21n) // 10+5 (domain 1) + 3+2+1 (domain 2, W2's two positions merged)
    expect(summary.reports).toBe(2)
    expect(summary.backerCount).toBe(4)
    expect(summary.signals).toBe(6)
  })

  it('no attestations, no backers, no signals -> all zeros, never throws', () => {
    const summary = computeModalStatSummary({ attested: [], reportCount: 0, backerCount: 0, backerVaultWei: 0n, signals: 0 })
    expect(summary).toEqual({
      attesters: 0,
      domains: 0,
      tTrustAttestedWei: 0n,
      reports: 0,
      backerCount: 0,
      backerVaultWei: 0n,
      signals: 0,
    })
  })
})

describe('profileSections — ATTESTED > DECLARED > REPORTS hierarchy', () => {
  it('always orders attested first, declared second, reports last', () => {
    expect(profileSections({ attestedCount: 3, declaredCount: 2, reportCount: 1 }).order).toEqual(['attested', 'declared', 'reports'])
  })
  it('zero attestations → attested empty state (be the first), reports empty line', () => {
    const p = profileSections({ attestedCount: 0, declaredCount: 0, reportCount: 0 })
    expect(p.attestedEmpty).toBe(true)
    expect(p.declaredHidden).toBe(true)
    expect(p.reportsEmpty).toBe(true)
  })
  it('declared is hidden (not an empty state) for non-cohort agents; attested empty state still shows', () => {
    const p = profileSections({ attestedCount: 0, declaredCount: 0, reportCount: 2 })
    expect(p.declaredHidden).toBe(true)
    expect(p.attestedEmpty).toBe(true)
    expect(p.reportsEmpty).toBe(false)
  })
})
