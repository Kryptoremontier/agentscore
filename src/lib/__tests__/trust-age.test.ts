/**
 * Etap 10a, commit 3: a position counts after 7 days (thesis §6 P3 + P7, plan §5.5 rule 5).
 *
 * - Start = the first deposit after the wallet's last full exit, on every curve together, replayed
 *   from the indexer's `deposits` / `redemptions` — never the position row's `created_at`.
 * - A younger person is on the page from the first minute, with "counts from <date>", and is not in
 *   the tier, the gate or agentsEstablished.
 * - A start that could not be established never counts (fail closed); a failed history read fails the read.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { positionStarts, positionKey, countsAt, countsFromOf, COUNTS_AFTER_DAYS, COUNTS_AFTER_MS, type VaultEvent } from '../trust-age'
import { STABLE_AFTER_DAYS } from '../composite-trust'
import { aggregateAttestations, fetchAttestations, type AttesterPosition, type RawAttestation } from '../attestation-reader'
import { summarizeAttesters, countedAttesters, personCountsFrom } from '../agent-profile'
import { calculateAgentTier } from '../agent-tier'
import { decideTrustGate, DEFAULT_GATE_POLICY } from '../trust-gate'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { tierNote, countsFromLine, dayOf, COUNTS_AFTER_RULE, TIER_TOOLTIP } from '../people-copy'
import { installFakeHasura } from './fake-hasura'

const DAY = 86_400_000
const NOW = Date.parse('2026-12-06T12:00:00Z')
const AGENT = '0x' + 'a7'.repeat(32)
const T = '0x' + 'b7'.repeat(32)
const ctx = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const CODING = ctx('AI / Coding'), SOCIAL = ctx('Social')
const W = (n: number) => `0x${String(n).padStart(40, '0')}`
const KEPT = 39_600_000_000_000_000n // what the vault keeps of 0.04
const ev = (kind: VaultEvent['kind'], wallet: string, shares: bigint, at: number, block: number, curveId = '2', logIndex = 0): VaultEvent =>
  ({ kind, termId: T, curveId, wallet, shares, at, block: BigInt(block), logIndex })
const pos = (wallet: string, since: number | null, putInWei = KEPT): AttesterPosition => ({ wallet, shares: 38_000_000_000_000_000n, putInWei, since })
const triple = (support: AttesterPosition[], domain = CODING, tripleId = 't'): RawAttestation =>
  ({ tripleId, agentId: AGENT, agentName: 'Agent', domainTermId: domain.termId, supportPositions: support, opposePositions: [] })
const daysAgo = (d: number) => NOW - d * DAY
const META = { dataAgeSeconds: 0, dataReadAt: '2026-12-06T12:00:00.000Z' }

describe('the 7 days are the stability constant the backing score already had', () => {
  it('one constant', () => {
    expect(COUNTS_AFTER_DAYS).toBe(7)
    expect(COUNTS_AFTER_DAYS).toBe(STABLE_AFTER_DAYS)
    expect(COUNTS_AFTER_MS).toBe(7 * DAY)
    expect(readFileSync(join(__dirname, '..', 'composite-trust.ts'), 'utf8')).toMatch(/isStable: stableDays >= STABLE_AFTER_DAYS/)
  })
  it('7 full days: counts at exactly 7 days, not a second before; an unknown start never counts', () => {
    const since = daysAgo(7)
    expect(countsAt(since, NOW)).toBe(true)
    expect(countsAt(since + 1000, NOW)).toBe(false)
    expect(countsAt(null, NOW)).toBe(false)
    expect(countsAt(undefined, NOW)).toBe(false)
    expect(countsFromOf(since)).toBe(NOW)
    expect(countsFromOf(null)).toBeNull()
  })
})

describe('the start of a position: the first deposit after the last full exit', () => {
  const start = (events: VaultEvent[], w = W(1)) => positionStarts(events).get(positionKey(T, w))

  it('one deposit: that deposit', () => {
    expect(start([ev('deposit', W(1), 10n, 1000, 1)])).toEqual({ since: 1000, shares: 10n, exited: false })
  })
  it('a top-up does not restart the clock', () => {
    expect(start([ev('deposit', W(1), 10n, 1000, 1), ev('deposit', W(1), 5n, 9000, 9)])).toEqual({ since: 1000, shares: 15n, exited: false })
  })
  it('a partial redeem does not restart it either', () => {
    expect(start([ev('deposit', W(1), 10n, 1000, 1), ev('redemption', W(1), 4n, 5000, 5)])).toEqual({ since: 1000, shares: 6n, exited: false })
  })
  it('a full exit and a new deposit: the clock starts at the new deposit, not at the row\'s first day', () => {
    const s = start([ev('deposit', W(1), 10n, 1000, 1), ev('redemption', W(1), 10n, 5000, 5), ev('deposit', W(1), 7n, 8000, 8)])
    expect(s).toEqual({ since: 8000, shares: 7n, exited: false })
  })
  it('a full exit: nothing held, no start', () => {
    expect(start([ev('deposit', W(1), 10n, 1000, 1), ev('redemption', W(1), 10n, 5000, 5)])).toEqual({ since: null, shares: 0n, exited: true })
  })
  it('every curve together: leaving curve 1 while holding curve 2 is not an exit', () => {
    const s = start([
      ev('deposit', W(1), 10n, 1000, 1, '1'),
      ev('deposit', W(1), 6n, 2000, 2, '2'),
      ev('redemption', W(1), 10n, 3000, 3, '1'),
    ])
    expect(s).toEqual({ since: 1000, shares: 6n, exited: false })
  })
  it('moving from curve 1 to curve 2 with a gap is an exit: the clock restarts', () => {
    const s = start([ev('deposit', W(1), 10n, 1000, 1, '1'), ev('redemption', W(1), 10n, 3000, 3, '1'), ev('deposit', W(1), 6n, 4000, 4, '2')])
    expect(s).toEqual({ since: 4000, shares: 6n, exited: false })
  })
  it('order is the chain\'s (block, log index), not the rows\' order', () => {
    const s = start([ev('deposit', W(1), 7n, 8000, 8), ev('redemption', W(1), 10n, 5000, 5), ev('deposit', W(1), 10n, 1000, 1)])
    expect(s).toEqual({ since: 8000, shares: 7n, exited: false })
    const sameBlock = start([ev('deposit', W(1), 7n, 5000, 5, '2', 3), ev('redemption', W(1), 10n, 5000, 5, '2', 2), ev('deposit', W(1), 10n, 1000, 1)])
    expect(sameBlock).toEqual({ since: 5000, shares: 7n, exited: false })
  })
  it('a redemption without its deposit: the rows do not add up, no start', () => {
    expect(start([ev('redemption', W(1), 4n, 5000, 5), ev('deposit', W(1), 10n, 6000, 6)])?.since).toBeNull()
  })
  it('a creation row with no shares changes nothing; wallets are case-insensitive and kept apart', () => {
    const A = '0xAbCd000000000000000000000000000000000001'
    const m = positionStarts([ev('deposit', A, 0n, 500, 0), ev('deposit', A.toLowerCase(), 10n, 1000, 1), ev('deposit', W(2), 3n, 2000, 2)])
    expect(m.get(positionKey(T, A))).toEqual({ since: 1000, shares: 10n, exited: false })
    expect(m.get(positionKey(T, W(2)))).toEqual({ since: 2000, shares: 3n, exited: false })
  })
})

describe('a younger person is shown, and does not count', () => {
  it('three people, one of them 3 days old: on the list, Established not Verified, and it says from when', () => {
    const entries = aggregateAttestations([triple([pos(W(1), daysAgo(30)), pos(W(2), daysAgo(8)), pos(W(3), daysAgo(3))])])
    expect(entries[0].distinctAttesters).toBe(3) // the header counts everyone who is here
    const people = summarizeAttesters(entries, NOW)
    expect(people).toHaveLength(3)
    expect(countedAttesters(people).map((p) => p.wallet)).toEqual([W(1), W(2)])
    const young = people.find((p) => p.wallet === W(3))!
    expect(young).toMatchObject({ totalStake: KEPT, countedStake: 0n, pending: [{ domain: 'AI / Coding', wei: KEPT, countsFrom: daysAgo(3) + 7 * DAY }] })
    expect(personCountsFrom(young)).toBe(NOW + 4 * DAY)
    expect(personCountsFrom(people[0])).toBeUndefined() // already counts

    const tier = calculateAgentTier(people, [])
    expect(tier).toMatchObject({ tier: 'trusted', attesters: 2, attestedWei: 2n * KEPT, attestersPending: 1, pending: { tier: 'verified', from: NOW + 4 * DAY } })
    expect(tierNote(tier, 3)).toBe('3 people trust it · Verified from Dec 10')
  })

  it('three people who all came today: Unverified now, "3 people trust it · Verified from Dec 13"', () => {
    const entries = aggregateAttestations([triple([pos(W(1), NOW - 3_600_000), pos(W(2), NOW - 1_800_000), pos(W(3), NOW - 60_000)])])
    const tier = calculateAgentTier(summarizeAttesters(entries, NOW), [])
    expect(tier).toMatchObject({ tier: 'unverified', attesters: 0, attestersPending: 3 })
    // Verified needs the third person: the date is the day the LAST of the three turns 7 days old.
    expect(tier.pending).toEqual({ tier: 'verified', from: NOW - 60_000 + 7 * DAY })
    expect(tierNote(tier, 3)).toBe('3 people trust it · Verified from Dec 13')
    // …and a week later the same rows are Verified, with nothing waiting.
    const later = calculateAgentTier(summarizeAttesters(entries, NOW + 7 * DAY), [])
    expect(later).toMatchObject({ tier: 'verified', attesters: 3, attestersPending: 0, pending: null })
    expect(tierNote(later, 3)).toBeNull()
  })

  it('an old and a young person: Established from the day the young one counts; a young person alone is promised nothing', () => {
    const tier = calculateAgentTier(summarizeAttesters(aggregateAttestations([triple([pos(W(1), daysAgo(30)), pos(W(2), daysAgo(1))])]), NOW), [])
    expect(tier).toMatchObject({ tier: 'unverified', attesters: 1, attestersPending: 1, pending: { tier: 'trusted', from: NOW + 6 * DAY } })
    expect(tierNote(tier, 3)).toBe('2 people trust it · Established from Dec 12')
    const alone = calculateAgentTier(summarizeAttesters(aggregateAttestations([triple([pos(W(1), daysAgo(1))])]), NOW), [])
    expect(alone).toMatchObject({ tier: 'unverified', attesters: 0, attestersPending: 1, pending: null })
    expect(tierNote(alone, 3)).toBe('0 of 3 people needed to verify · 1 person not counted yet')
  })

  it('an old person who adds a second trust context today still counts, with the old amount only', () => {
    const entries = aggregateAttestations([triple([pos(W(1), daysAgo(30))], CODING, 'a'), triple([pos(W(1), daysAgo(0))], SOCIAL, 'b')])
    const [p] = summarizeAttesters(entries, NOW)
    expect(p).toMatchObject({ totalStake: 2n * KEPT, countedStake: KEPT, pending: [{ domain: 'Social', wei: KEPT, countsFrom: NOW + 7 * DAY }] })
    expect(personCountsFrom(p)).toBeUndefined()
    expect(calculateAgentTier([p], [])).toMatchObject({ attesters: 1, attestedWei: KEPT, attestersPending: 0 })
  })

  it('a start that could not be read: shown, never counted, no date promised', () => {
    const entries = aggregateAttestations([triple([pos(W(1), daysAgo(30)), pos(W(2), daysAgo(30)), pos(W(3), null)])])
    const people = summarizeAttesters(entries, NOW)
    const unknown = people.find((p) => p.wallet === W(3))!
    expect(unknown).toMatchObject({ countedStake: 0n, pending: [{ countsFrom: null }] })
    expect(personCountsFrom(unknown)).toBeNull()
    expect(countsFromLine(null)).toBe('not counted yet')
    const tier = calculateAgentTier(people, [])
    expect(tier).toMatchObject({ tier: 'trusted', attesters: 2, attestersPending: 1, pending: null })
    expect(tierNote(tier, 3)).toBe('2 of 3 people needed to verify · 1 person not counted yet')
    // far in the future it still does not count: only a start that was read can
    expect(calculateAgentTier(summarizeAttesters(entries, NOW + 365 * DAY), []).attesters).toBe(2)
  })

  it('below the dust floor nobody waits for anything: no "counts from"', () => {
    const [p] = summarizeAttesters(aggregateAttestations([triple([pos(W(1), daysAgo(1), 4_950_000_000_000_000n)])]), NOW)
    expect(p.countedStake).toBe(0n)
    expect(p.pending).toBeUndefined()
    expect(personCountsFrom(p)).toBeUndefined()
  })

  it('the gate: a young person is not a yes, is reported as pending, and the reason says so', () => {
    const attested = aggregateAttestations([triple([pos(W(1), daysAgo(30)), pos(W(2), daysAgo(2))])])
    const byTier = decideTrustGate({ status: 'found', attested }, DEFAULT_GATE_POLICY, META, NOW)
    expect(byTier).toMatchObject({ decision: 'deny', tier: 'unverified', peopleVouching: 1, peoplePending: 1 })
    expect(byTier.reason).toContain('1 more person trusts it and does not count yet. A person counts toward the tier once they have trusted it for 7 days.')
    expect(byTier.areas).toEqual([{ area: 'AI / Coding', people: 1, tTrust: '0.0396' }])
    const byPeople = decideTrustGate({ status: 'found', attested }, { minPeople: 2, area: 'AI / Coding' }, META, NOW)
    expect(byPeople).toMatchObject({ decision: 'deny', peopleVouching: 1, peoplePending: 1 })
    // a week later, the same rows: allow, nobody pending, the old sentence
    const later = decideTrustGate({ status: 'found', attested }, DEFAULT_GATE_POLICY, META, NOW + 7 * DAY)
    expect(later).toMatchObject({ decision: 'allow', tier: 'trusted', peopleVouching: 2, peoplePending: 0 })
    expect(later.reason).not.toContain('not count yet')
  })

  it('the words: one rule sentence, a date in UTC', () => {
    expect(COUNTS_AFTER_RULE).toBe('A person counts once they have trusted it for 7 days.')
    expect(TIER_TOOLTIP).toContain(COUNTS_AFTER_RULE)
    expect(dayOf(Date.parse('2026-12-06T23:59:59Z'))).toBe('Dec 6')
    expect(countsFromLine(Date.parse('2026-12-13T00:00:01Z'))).toBe('counts from Dec 13')
  })
})

describe('the read: the start comes from deposits and redemptions, not from the position row', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const tripleRow = { term_id: T, counter_term_id: null, subject: { term_id: AGENT, label: 'Agent' }, object: { term_id: CODING.termId } }
  const position = (wallet: string, shares: string, created_at = '2026-01-01T00:00:00+00:00', curve = '2') =>
    ({ id: `${T}-${curve}-${wallet}`, term_id: T, account_id: wallet, curve_id: curve, shares, created_at, total_deposit_assets_after_total_fees: '39600000000000000', total_redeem_assets_for_receiver: '0' })
  const hist = (wallet: string, shares: string, created_at: string, block: number, curve = '2') =>
    ({ id: `0xtx${block}-1`, term_id: T, curve_id: curve, receiver_id: wallet, sender_id: '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41', shares, created_at, block_number: String(block), log_index: '1' })
  const fake = (positions: unknown[], deposits: unknown[], redemptions: unknown[] = [], fail?: (q: string) => 'errors' | undefined) => installFakeHasura({
    tables: [
      { match: (q) => q.includes('GetAttestationTriple'), field: 'triples', rows: [tripleRow] },
      { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: positions },
      { match: (q) => q.includes('VaultDeposits'), field: 'deposits', rows: deposits },
      { match: (q) => q.includes('VaultRedemptions'), field: 'redemptions', rows: redemptions },
    ],
    fail: fail ? (q) => fail(q) : undefined,
  })

  it('reads both tables for the vault, by the wallet whose shares change (receiver_id), every curve', async () => {
    const h = fake([position(W(1), '100')], [hist(W(1), '100', '2026-11-01T10:00:00+00:00', 10)])
    const [e] = await fetchAttestations({ subjectId: AGENT })
    expect(e.attesterStakes[0].since).toBe(Date.parse('2026-11-01T10:00:00Z'))
    const dq = h.rowCalls('deposits')[0], rq = h.rowCalls('redemptions')[0]
    for (const c of [dq, rq]) {
      expect(c.query).toMatch(/where: \{ term_id: \{ _in: \$vaultIds \} \}/)
      expect(c.query).toMatch(/receiver_id/)
      expect(c.query).not.toMatch(/sender_id/)
      expect(c.variables.vaultIds).toEqual([T])
    }
  })

  it('left and came back: the position row is from January, the person counts from the new deposit', async () => {
    fake(
      [position(W(1), '70', '2026-01-01T00:00:00+00:00')],
      [hist(W(1), '100', '2026-01-01T00:00:00+00:00', 10), hist(W(1), '70', '2026-12-04T12:00:00+00:00', 30)],
      [hist(W(1), '100', '2026-12-01T00:00:00+00:00', 20)],
    )
    const entries = await fetchAttestations({ subjectId: AGENT })
    expect(entries[0].attesterStakes[0].since).toBe(Date.parse('2026-12-04T12:00:00Z'))
    const [p] = summarizeAttesters(entries, NOW)
    expect(p.countedStake).toBe(0n)
    expect(personCountsFrom(p)).toBe(Date.parse('2026-12-11T12:00:00Z'))
    expect(countsFromLine(personCountsFrom(p)!)).toBe('counts from Dec 11')
  })

  it('a curve-1 person from before Etap 10a and a curve-2 person from yesterday, side by side', async () => {
    fake(
      [position(W(1), '39600000000000000', '2026-08-01T00:00:00+00:00', '1'), position(W(2), '38144961881037875', '2026-12-05T12:00:00+00:00', '2')],
      [hist(W(1), '39600000000000000', '2026-08-01T00:00:00+00:00', 10, '1'), hist(W(2), '38144961881037875', '2026-12-05T12:00:00+00:00', 20, '2')],
    )
    const entries = await fetchAttestations({ subjectId: AGENT })
    expect(entries[0].distinctAttesters).toBe(2)
    const people = summarizeAttesters(entries, NOW)
    expect(countedAttesters(people).map((p) => p.wallet)).toEqual([W(1)])
    expect(calculateAgentTier(people, [])).toMatchObject({ tier: 'unverified', attesters: 1, attestersPending: 1, pending: { tier: 'trusted', from: Date.parse('2026-12-12T12:00:00Z') } })
  })

  // Etap 11: before, this wallet was listed and did not count. A row left over after a full exit is
  // not a position (the contract reads 0 there), so nobody is listed: one wallet, one side needs it.
  it('the position row says shares, the history says it left (a stale indexer row): not a position, nobody is listed', async () => {
    fake(
      [position(W(1), '989021833830227', '2026-02-09T11:20:47+00:00')],
      [hist(W(1), '989021833830227', '2026-02-09T11:20:47+00:00', 9022147)],
      [hist(W(1), '989021833830227', '2026-02-09T11:20:50+00:00', 9022148)],
    )
    const entries = await fetchAttestations({ subjectId: AGENT })
    expect(entries).toEqual([])
    expect(countedAttesters(summarizeAttesters(entries, NOW))).toHaveLength(0)
  })

  it('a live position with no deposit row at all: no start, not counted', async () => {
    fake([position(W(1), '100')], [])
    const entries = await fetchAttestations({ subjectId: AGENT })
    expect(entries[0].attesterStakes[0].since).toBeNull()
  })

  it('a failed history read fails the read: never people without their dates', async () => {
    fake([position(W(1), '100')], [hist(W(1), '100', '2026-11-01T10:00:00+00:00', 10)], [], (q) => (q.includes('VaultRedemptions') ? 'errors' : undefined))
    await expect(fetchAttestations({ subjectId: AGENT })).rejects.toThrow()
    fake([position(W(1), '100')], [{ ...hist(W(1), '100', '2026-11-01T10:00:00+00:00', 10), created_at: null }])
    await expect(fetchAttestations({ subjectId: AGENT })).rejects.toThrow(/not read/)
  })

  it('nobody holds anything: no history request is made', async () => {
    const h = fake([position(W(1), '0')], [])
    expect(await fetchAttestations({ subjectId: AGENT })).toEqual([])
    expect(h.rowCalls('deposits')).toHaveLength(0)
    expect(h.rowCalls('redemptions')).toHaveLength(0)
  })
})

describe('agentsEstablished: a young person does not make an agent Established', () => {
  it('the North Star reads the same tier', () => {
    const src = readFileSync(join(__dirname, '..', 'north-star.ts'), 'utf8')
    expect(src).toMatch(/out\.set\(id, agentTierOf\(\[\.\.\.list\]\)\)/) // Etap 11: the tier of both sides, one call, over the list's own entries
    const young = aggregateAttestations([triple([pos(W(1), daysAgo(1)), pos(W(2), daysAgo(2))])])
    expect(calculateAgentTier(summarizeAttesters(young, NOW), []).tier).toBe('unverified')
    expect(calculateAgentTier(summarizeAttesters(young, NOW + 7 * DAY), []).tier).toBe('trusted')
  })
})
