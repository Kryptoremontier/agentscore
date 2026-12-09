/**
 * Etap 11, commit 1: both sides of a statement (thesis §4 rule 6, plan §5.5).
 *
 * - The counter-vault is read exactly as the vault: every curve, tTRUST put in, the same start.
 * - ONE WALLET, ONE SIDE: live shares on both sides of one triple, on any curves → on neither list,
 *   and on `bothSides` so a screen can say so. The contract stops this only on one curve.
 * - Per trust context: people for, people against, pending on each side.
 * - A row the indexer left after a full exit is not a position (the contract reads 0 there).
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  aggregateAttestations, attesterPositionOf, fetchAttestations, withPeopleFor, applyStarts,
  type RawAttestation, type AttesterPosition,
} from '../attestation-reader'
import { summarizeAttesters, summarizeAgainst, bothSidesOf, peopleOf, countedAttesters, computeModalStatSummary } from '../agent-profile'
import { positionStarts, positionKey, type VaultEvent } from '../trust-age'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { installFakeHasura } from './fake-hasura'

const AGENT = '0x' + 'b7'.repeat(32)
const ctx = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const CODING = ctx('AI / Coding'), SOCIAL = ctx('Social')
const W = (n: number) => `0x${String(n).padStart(40, '0')}`
const E = (t: string) => BigInt(Math.round(Number(t) * 1e6)) * 10n ** 12n
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 9, 12)
const OLD = NOW - 30 * DAY
const YOUNG = NOW - 2 * DAY
const pos = (wallet: string, shares: bigint, putInWei: bigint, since: number | null = OLD): AttesterPosition => ({ wallet, shares, putInWei, since })
const triple = (domain = CODING, support: AttesterPosition[] = [], oppose: AttesterPosition[] = []): RawAttestation =>
  ({ tripleId: `t-${domain.label}`, agentId: AGENT, agentName: 'Agent', domainTermId: domain.termId, supportPositions: support, opposePositions: oppose })
const KEPT = E('0.0396')
/** What 0.0396 tTRUST is in curve-2 shares for the first person (testnet 13579, plan §7.6). */
const C2 = 38_144_961_881_037_875n

describe('the counter-vault is read like the vault', () => {
  it('people against: distinct wallets, amounts in tTRUST put in, summed across curves', () => {
    const [e] = aggregateAttestations([triple(CODING, [pos(W(1), KEPT, KEPT)], [
      pos(W(2), KEPT, KEPT),   // curve 1
      pos(W(2), C2, KEPT),     // curve 2, the same wallet
      pos(W(3), C2, KEPT),
    ])])
    expect(e.distinctAttesters).toBe(1)
    expect(e.distinctAgainst).toBe(2)
    expect(e.againstStakes.map((a) => [a.wallet, a.putInWei])).toEqual([[W(2), 2n * KEPT], [W(3), KEPT]])
    expect(e.opposeStake).toBe(3n * KEPT)
    expect(e.bothSides).toEqual([])
  })

  it('a wallet with no shares left on the counter-vault is not a person against', () => {
    const [e] = aggregateAttestations([triple(CODING, [pos(W(1), KEPT, KEPT)], [pos(W(2), 0n, 0n)])])
    expect(e.distinctAgainst).toBe(0)
    expect(e.againstStakes).toEqual([])
  })

  it('a statement with people only against is an entry; a caller that lists what people trust drops it', () => {
    const entries = aggregateAttestations([triple(CODING, [], [pos(W(2), C2, KEPT)])])
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ distinctAttesters: 0, attesters: [], totalStake: 0n, distinctAgainst: 1 })
    expect(withPeopleFor(entries)).toEqual([])
    // The header's "trust contexts" counts what somebody trusts it for.
    expect(computeModalStatSummary({ attested: entries, reportCount: 0, backerCount: 0, backerVaultWei: 0n, signals: 0 })).toMatchObject({ attesters: 0, domains: 0 })
  })

  it('nobody live on either side: no entry', () => {
    expect(aggregateAttestations([triple(CODING, [pos(W(1), 0n, 0n)], [pos(W(2), 0n, 0n)])])).toEqual([])
  })
})

describe('one wallet, one side', () => {
  it('Trust on curve 1 and Against on curve 2 of one triple: the wallet counts on neither side', () => {
    const [e] = aggregateAttestations([triple(CODING,
      [pos(W(1), KEPT, KEPT), pos(W(9), KEPT, KEPT)],   // W(9) trusts it on curve 1, before Etap 10a
      [pos(W(9), C2, KEPT), pos(W(2), C2, KEPT)],       // … and is against it on curve 2
    )])
    expect(e.attesters).toEqual([W(1)])
    expect(e.againstStakes.map((a) => a.wallet)).toEqual([W(2)])
    expect(e.bothSides).toEqual([{ wallet: W(9), forWei: KEPT, againstWei: KEPT }])
    // Its money is in neither sum.
    expect(e.totalStake).toBe(KEPT)
    expect(e.opposeStake).toBe(KEPT)
    const people = peopleOf([e], NOW)
    expect(people.for.map((p) => p.wallet)).toEqual([W(1)])
    expect(people.against.map((p) => p.wallet)).toEqual([W(2)])
    expect(people.bothSides).toEqual([{ wallet: W(9), domains: ['AI / Coding'] }])
  })

  it('the other way round, and both rows on one side: still neither', () => {
    const [e] = aggregateAttestations([triple(CODING,
      [pos(W(9), C2, KEPT)],
      [pos(W(9), KEPT, KEPT), pos(W(9), C2, KEPT)],
    )])
    expect(e.distinctAttesters).toBe(0)
    expect(e.distinctAgainst).toBe(0)
    expect(e.bothSides).toEqual([{ wallet: W(9), forWei: KEPT, againstWei: 2n * KEPT }])
  })

  it('letter case does not make two wallets', () => {
    const A = '0xAbCdEf0000000000000000000000000000000001'
    const [e] = aggregateAttestations([triple(CODING, [pos(A, KEPT, KEPT)], [pos(A.toLowerCase(), C2, KEPT)])])
    expect(e.bothSides.map((b) => b.wallet)).toEqual([A])
    expect(e.distinctAttesters + e.distinctAgainst).toBe(0)
  })

  it('the rule is per statement: both sides for one trust context, and still a person for another', () => {
    const entries = aggregateAttestations([
      triple(CODING, [pos(W(9), KEPT, KEPT)], [pos(W(9), C2, KEPT)]),
      triple(SOCIAL, [pos(W(9), C2, KEPT)]),
    ])
    const people = peopleOf(entries, NOW)
    expect(people.for).toMatchObject([{ wallet: W(9), domains: ['Social'], countedStake: KEPT }])
    expect(people.against).toEqual([])
    expect(people.bothSides).toEqual([{ wallet: W(9), domains: ['AI / Coding'] }])
  })

  it('a person who trusts it for one context and is against it for another counts once on each side', () => {
    const entries = aggregateAttestations([
      triple(CODING, [pos(W(5), C2, KEPT)]),
      triple(SOCIAL, [], [pos(W(5), C2, KEPT)]),
    ])
    const people = peopleOf(entries, NOW)
    expect(countedAttesters(people.for).map((p) => p.wallet)).toEqual([W(5)])
    expect(countedAttesters(people.against).map((p) => p.wallet)).toEqual([W(5)])
    expect(people.bothSides).toEqual([])
  })

  // Real rows, testnet 13579, read 2026-12-09 (indexer `positions`; `getShares` on MultiVault
  // 0x2Ece…AB91 agrees on both): wallet 0xEfC8…9948 on `end0xiii — has totem — Foundation`, triple
  // 0xc3d3…91b2, counter 0x3ffb…aad3. The contract let it hold both sides because they are on
  // different curves.
  it('a real wallet from testnet: for on curve 1, against on curve 2 of one triple', () => {
    const REAL = '0xEfC86f5FAbe767daac9358D0ba2dfD9AC7d29948'
    const forRow = attesterPositionOf({ term_id: '0xc3d3ca0a7eeae10f7a5e2546fba69d0479d20787eb30384c99c5091cca2391b2', account_id: REAL, curve_id: '1', shares: '2970000000000000', total_deposit_assets_after_total_fees: '2970000000000000', total_redeem_assets_for_receiver: '0' })!
    const againstRow = attesterPositionOf({ term_id: '0x3ffbc2d5c99bd281b3271abf9cc6aa35cb0d1745dd96dbbbde4e4c6f77beaad3', account_id: REAL, curve_id: '2', shares: '1976095048355911', total_deposit_assets_after_total_fees: '1980000000000000', total_redeem_assets_for_receiver: '0' })!
    const [e] = aggregateAttestations([triple(CODING, [forRow], [againstRow])])
    expect(e.distinctAttesters).toBe(0)
    expect(e.distinctAgainst).toBe(0)
    expect(e.bothSides).toEqual([{ wallet: REAL, forWei: 2_970_000_000_000_000n, againstWei: 1_980_000_000_000_000n }])
  })
})

describe('7 days and the dust floor, on both sides', () => {
  it('a person against counts after 7 days and is pending before that, like a person who trusts', () => {
    const entries = aggregateAttestations([triple(CODING,
      [pos(W(1), C2, KEPT, OLD), pos(W(2), C2, KEPT, YOUNG)],
      [pos(W(3), C2, KEPT, OLD), pos(W(4), C2, KEPT, YOUNG), pos(W(5), C2, KEPT, null)],
    )])
    const against = summarizeAgainst(entries, NOW)
    expect(against).toHaveLength(3) // everyone live is listed
    expect(countedAttesters(against).map((p) => p.wallet)).toEqual([W(3)])
    const young = against.find((p) => p.wallet === W(4))!
    expect(young).toMatchObject({ countedStake: 0n, pending: [{ domain: 'AI / Coding', wei: KEPT, countsFrom: YOUNG + 7 * DAY }] })
    // A start that could not be read: shown, and promised no date.
    expect(against.find((p) => p.wallet === W(5))!.pending).toEqual([{ domain: 'AI / Coding', wei: KEPT, countsFrom: null }])
    // The other side is unchanged by any of it.
    expect(countedAttesters(summarizeAttesters(entries, NOW)).map((p) => p.wallet)).toEqual([W(1)])
    // … and a week later all four dated people count.
    expect(countedAttesters(summarizeAgainst(entries, NOW + 7 * DAY))).toHaveLength(2)
  })

  it('dust against is shown and never counts, whatever its age', () => {
    const entries = aggregateAttestations([triple(CODING, [], [pos(W(3), E('0.001'), E('0.00099'), OLD)])])
    const [p] = summarizeAgainst(entries, NOW)
    expect(p).toMatchObject({ wallet: W(3), countedStake: 0n })
    expect(p.pending ?? []).toEqual([])
  })

  it('an entry stored before Etap 11 has no against side: nobody against, never a throw', () => {
    const [e] = aggregateAttestations([triple(CODING, [pos(W(1), KEPT, KEPT)])])
    const old = { ...e } as Partial<typeof e>
    delete old.againstStakes; delete old.bothSides; delete old.distinctAgainst
    expect(summarizeAgainst([old as typeof e], NOW)).toEqual([])
    expect(bothSidesOf([old as typeof e])).toEqual([])
  })
})

describe('a row left over after a full exit is not a position', () => {
  const T = '0x' + '1c'.repeat(32)
  const ev = (kind: VaultEvent['kind'], wallet: string, shares: bigint, block: number, curveId = '2'): VaultEvent =>
    ({ kind, termId: T, curveId, wallet, shares, at: block * 1000, block: BigInt(block), logIndex: 1 })

  it('the replay says when a wallet has left: its deposits and redemptions add up and end in a redemption', () => {
    const starts = positionStarts([ev('deposit', W(1), 10n, 1), ev('redemption', W(1), 10n, 2), ev('deposit', W(2), 5n, 3), ev('redemption', W(3), 4n, 4)])
    expect(starts.get(positionKey(T, W(1)))).toEqual({ since: null, shares: 0n, exited: true })
    expect(starts.get(positionKey(T, W(2)))).toEqual({ since: 3000, shares: 5n, exited: false })
    // A redemption without its deposit: the rows do not add up, so nothing is concluded from them.
    expect(starts.get(positionKey(T, W(3)))!.exited).toBe(false)
  })

  it('applyStarts empties the left-over row; a wallet with no history keeps its row and gets no start', () => {
    const rows = [pos(W(1), 10n, 0n, null), pos(W(4), 7n, 7n, null)]
    const byVault = new Map([[T, rows]])
    applyStarts(byVault, positionStarts([ev('deposit', W(1), 10n, 1), ev('redemption', W(1), 10n, 2)]), [T])
    expect(rows[0]).toMatchObject({ shares: 0n, since: null })
    expect(rows[1]).toMatchObject({ shares: 7n, since: null })
  })
})

describe('the read: both sides of one triple, every curve', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const T = '0x' + '2d'.repeat(32)
  const C = '0x' + '3e'.repeat(32)
  const tripleRow = { term_id: T, counter_term_id: C, subject: { term_id: AGENT, label: 'Agent' }, object: { term_id: CODING.termId } }
  const row = (vault: string, wallet: string, curve: string, shares: string, deposited: string, redeemed = '0') =>
    ({ id: `${vault}-${curve}-${wallet}`, term_id: vault, account_id: wallet, curve_id: curve, shares, total_deposit_assets_after_total_fees: deposited, total_redeem_assets_for_receiver: redeemed })
  const hist = (vault: string, wallet: string, curve: string, shares: string, created_at: string, block: number) =>
    ({ id: `0xtx${block}-1`, term_id: vault, curve_id: curve, receiver_id: wallet, sender_id: '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41', shares, created_at, block_number: String(block), log_index: '1' })
  const fake = (positions: unknown[], deposits: unknown[], redemptions: unknown[] = []) => installFakeHasura({ tables: [
    { match: (q) => q.includes('GetAttestationTriple'), field: 'triples', rows: [tripleRow] },
    { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: positions },
    { match: (q) => q.includes('VaultDeposits'), field: 'deposits', rows: deposits },
    { match: (q) => q.includes('VaultRedemptions'), field: 'redemptions', rows: redemptions },
  ] })

  it('asks for the positions and the history of the vault and of its counter-vault', async () => {
    const h = fake(
      [row(T, W(1), '2', String(C2), String(KEPT)), row(C, W(2), '2', String(C2), String(KEPT))],
      [hist(T, W(1), '2', String(C2), '2026-11-01T00:00:00+00:00', 10), hist(C, W(2), '2', String(C2), '2026-12-08T00:00:00+00:00', 20)],
    )
    const [e] = await fetchAttestations({ subjectId: AGENT })
    expect(h.rowCalls('positions')[0].variables.vaultIds).toEqual(expect.arrayContaining([T, C]))
    expect(h.rowCalls('deposits')[0].variables.vaultIds).toEqual(expect.arrayContaining([T, C]))
    expect(e.attesterStakes).toEqual([{ wallet: W(1), shares: C2, putInWei: KEPT, since: Date.parse('2026-11-01T00:00:00Z') }])
    expect(e.againstStakes).toEqual([{ wallet: W(2), shares: C2, putInWei: KEPT, since: Date.parse('2026-12-08T00:00:00Z') }])
    // The person against since yesterday is pending; the person for since November counts.
    expect(countedAttesters(summarizeAgainst([e], NOW))).toHaveLength(0)
    expect(summarizeAgainst([e], NOW)[0].pending).toEqual([{ domain: 'AI / Coding', wei: KEPT, countsFrom: Date.parse('2026-12-15T00:00:00Z') }])
    expect(countedAttesters(summarizeAttesters([e], NOW))).toHaveLength(1)
  })

  it('for on curve 1 and against on curve 2 from one wallet, as the indexer returns them: on neither side', async () => {
    fake(
      [row(T, W(9), '1', String(KEPT), String(KEPT)), row(C, W(9), '2', String(C2), String(KEPT)), row(C, W(2), '2', '24300000000000000', String(KEPT))],
      [hist(T, W(9), '1', String(KEPT), '2026-08-01T00:00:00+00:00', 5), hist(C, W(9), '2', String(C2), '2026-11-01T00:00:00+00:00', 10), hist(C, W(2), '2', '24300000000000000', '2026-11-02T00:00:00+00:00', 11)],
    )
    const [e] = await fetchAttestations({ subjectId: AGENT })
    expect(e.attesterStakes).toEqual([])
    expect(e.againstStakes.map((a) => a.wallet)).toEqual([W(2)])
    expect(e.bothSides).toEqual([{ wallet: W(9), forWei: KEPT, againstWei: KEPT }])
  })

  // The first person against on curve 2 must open the other side and leave it (plan §7.6): 0.001 in,
  // redeem, then Against. Shaped as the live rows of wallet 0xEfC8…9948 on `Andy Beal — has totem —
  // Basketball` (testnet 13579, 2026-12-09): the indexer still shows shares on the vault's curve-2
  // row, the contract's getShares there is 0, and the wallet's real position is on the counter-vault.
  it('the first person against, with the row the indexer left on the other side: a person against, not "on both sides"', async () => {
    fake(
      [
        row(T, W(7), '2', '989021833830227', '989999998019998', '980099998039796'),
        row(C, W(7), '2', '2961231110305435', '2970000000000000'),
      ],
      [hist(T, W(7), '2', '989021833830227', '2026-02-09T11:20:47+00:00', 9022147), hist(C, W(7), '2', '2961231110305435', '2026-02-09T11:21:00+00:00', 9022150)],
      [hist(T, W(7), '2', '989021833830227', '2026-02-09T11:20:50+00:00', 9022148)],
    )
    const [e] = await fetchAttestations({ subjectId: AGENT })
    expect(e.bothSides).toEqual([])
    expect(e.attesterStakes).toEqual([])
    expect(e.againstStakes).toEqual([{ wallet: W(7), shares: 2_961_231_110_305_435n, putInWei: 2_970_000_000_000_000n, since: Date.parse('2026-02-09T11:21:00Z') }])
  })
})
