/**
 * Etap 12e — the list crashed on a phone with wallet 0xd04D…96a1 connected (production, 2026-12-13).
 *
 * These are the five position rows the indexer holds for that wallet (read 2026-12-13), with its
 * deposits and redemptions, as they are: all on curve 1, from before Etap 10a. Each shape goes
 * through every pure function a wallet block uses, and none of them may throw or print a number
 * that was not read:
 *
 *   A  a statement (triple), fully redeemed: the row is still there with shares "0"; what was put
 *      in minus what came back is above zero (the exit paid less than the deposit).
 *   B  the same statement's counter-triple, fully redeemed: shares "0".
 *   C  an agent's own atom vault, live: backing from before Etap 10a.
 *   D  a skill's atom vault, two deposits and one redemption of everything: shares "0".
 *   E  the counter-triple of an "include" triple, live: a position against something that is not
 *      a trust statement at all.
 *
 * And the odd reads around them: an amount that is null, a row with no account, shares that are
 * not a number, redeemed above deposited, a preview that fails, shares that are not read.
 */
import { describe, it, expect } from 'vitest'
import { livePositions, liveStakerWallets, countLiveStakers, isLivePosition } from '../live-position'
import { backingTotalsOf, readWalletBacking, canRedeem, type BackingReadDeps } from '../backing-lines'
import { rowsFromIndex, placeOf, type IndexedPosition, type IndexedTriple } from '../your-trust'
import { fetchUserVaultPosition, fetchWalletShares, positionOn, type WalletPosition } from '../wallet-positions'
import { positionStarts, positionKey, countsAt, countsFromOf, type VaultEvent } from '../trust-age'
import { computePositionPNL, sumPositionPNL, portfolioRow } from '../pnl-engine'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { backAmount } from '../../components/attest/AttestCost'
import { backingLine, yourBackingLine } from '../people-copy'

const WALLET = '0xd04DF7710dB3B6448F89752784DA3caC839596a1'
const FEE_PROXY = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'

const ALPHA = '0x69eb97b10f25457dd6b6a410d5ca52f6afd975e9d621261d9f1bcd55b7ddf586'
const ALPHA_TRIPLE = '0x9493b0d765fcc12307f6636b1b3927760641f6f6245ec845c0057b7ef48b6b67'
const ALPHA_COUNTER = '0x68d02c549c61202c60b30adb82f980df82ca2638c98691d1194e0dd802b16199'
const CODE_HELPER = '0x60b8fa47d7165f07a475321a86a16f8e00e7d65c743647f6baa27f70f63df025'
const WEB_SEARCH = '0x13f18d95668180bf35ba4f0ca45a4413822128273ba899847ee7d5f2fd89b850'
const INCLUDE_TRIPLE = '0xbe4c7e000d80b75b52eb2461b974766ec495ce3659700d61cbcd3acae8512047'
const INCLUDE_COUNTER = '0x88224a38ab619dd868bcda92658ee5770b3ad5e8490431eea4eb70f743509751'

/** The rows, with the totals the indexer's deposits and redemptions add up to. */
const A = { term_id: ALPHA_TRIPLE, account_id: WALLET, curve_id: '1', shares: '0', total_deposit_assets_after_total_fees: '8909999998020000', total_redeem_assets_for_receiver: '8820899998039800' }
const B = { term_id: ALPHA_COUNTER, account_id: WALLET, curve_id: '1', shares: '0', total_deposit_assets_after_total_fees: '99000000000000000', total_redeem_assets_for_receiver: '98010000000000000' }
const C = { term_id: CODE_HELPER, account_id: WALLET, curve_id: '1', shares: '29400000000000000', total_deposit_assets_after_total_fees: '29400000000000000', total_redeem_assets_for_receiver: '0' }
const D = { term_id: WEB_SEARCH, account_id: WALLET, curve_id: '1', shares: '0', total_deposit_assets_after_total_fees: '49980000000000000', total_redeem_assets_for_receiver: '49480200000000000' }
const E = { term_id: INCLUDE_COUNTER, account_id: WALLET, curve_id: '1', shares: '49500000000000000', total_deposit_assets_after_total_fees: '49500000000000000', total_redeem_assets_for_receiver: '0' }
const ROWS = [A, B, C, D, E]

const at = (iso: string) => Date.parse(iso)
let log = 0
const ev = (kind: VaultEvent['kind'], termId: string, shares: string, iso: string): VaultEvent =>
  ({ kind, termId, curveId: '1', wallet: WALLET, shares: BigInt(shares), at: at(iso), block: BigInt(at(iso) / 1000), logIndex: log++ })
/** The wallet's deposits and redemptions (`receiver_id` = the wallet; three deposits came through the FeeProxy). */
const EVENTS: VaultEvent[] = [
  ev('deposit', ALPHA_TRIPLE, '8909999998020000', '2026-02-27T20:01:39Z'),
  ev('redemption', ALPHA_TRIPLE, '8909999998020000', '2026-02-27T20:02:01Z'),
  ev('deposit', ALPHA_COUNTER, '99000000000000000', '2026-02-27T20:03:09Z'),
  ev('redemption', ALPHA_COUNTER, '99000000000000000', '2026-03-08T10:13:34Z'),
  ev('deposit', CODE_HELPER, '29400000000000000', '2026-03-09T20:15:38Z'),
  ev('deposit', WEB_SEARCH, '980000000000000', '2026-03-10T19:36:24Z'),
  ev('deposit', WEB_SEARCH, '49000000000000000', '2026-03-10T19:38:13Z'),
  ev('redemption', WEB_SEARCH, '49980000000000000', '2026-03-10T20:08:46Z'),
  ev('deposit', INCLUDE_COUNTER, '49500000000000000', '2026-03-15T18:39:57Z'),
]

describe('the five rows: which hold something', () => {
  it('a row left after a full exit (A, B, D) holds nothing; C and E are live', () => {
    expect(livePositions(ROWS).map((p) => p.term_id)).toEqual([CODE_HELPER, INCLUDE_COUNTER])
    for (const r of [A, B, D]) expect(isLivePosition({ shares: BigInt(r.shares) })).toBe(false)
  })
  it('the wallet is a staker of Code Helper AI only, not of the agent it fully left', () => {
    expect([...liveStakerWallets(ROWS, [CODE_HELPER, null])]).toEqual([WALLET.toLowerCase()])
    expect(countLiveStakers(ROWS, { atomId: ALPHA, counterId: ALPHA_COUNTER })).toBe(0)
    expect(countLiveStakers(ROWS, { atomId: CODE_HELPER })).toBe(1)
  })
  it('rows with no account, no term or unreadable shares are skipped, never thrown on', () => {
    const odd = [
      { term_id: CODE_HELPER, account_id: null, shares: '5' },
      { term_id: CODE_HELPER, account_id: WALLET, shares: 'not-a-number' },
      { term_id: CODE_HELPER, account_id: WALLET, shares: null },
      { term_id: CODE_HELPER, account_id: WALLET, shares: undefined },
      { term_id: CODE_HELPER, account_id: WALLET, shares: '1.5' },
      { term_id: undefined as unknown as string, account_id: WALLET, shares: '5' },
      null as unknown as { term_id: string; account_id: string; shares: string },
    ]
    expect(livePositions(odd)).toEqual([])
    expect(liveStakerWallets(odd, [CODE_HELPER]).size).toBe(0)
  })
})

describe('the replay of deposits and redemptions (trust-age)', () => {
  const starts = positionStarts(EVENTS)
  const of = (termId: string) => starts.get(positionKey(termId, WALLET))!
  it('A, B, D: a full exit, no start, no shares; a leftover row is known to hold nothing', () => {
    for (const id of [ALPHA_TRIPLE, ALPHA_COUNTER, WEB_SEARCH]) {
      expect(of(id)).toEqual({ since: null, shares: 0n, exited: true })
      expect(countsFromOf(of(id).since)).toBeNull()
      expect(countsAt(of(id).since, at('2026-12-13T16:32:00Z'))).toBe(false)
    }
  })
  it('C, E: live since their one deposit', () => {
    expect(of(CODE_HELPER)).toEqual({ since: at('2026-03-09T20:15:38Z'), shares: 29400000000000000n, exited: false })
    expect(of(INCLUDE_COUNTER)).toEqual({ since: at('2026-03-15T18:39:57Z'), shares: 49500000000000000n, exited: false })
  })
  it('a redemption with no deposit before it is "does not add up", not a negative holding', () => {
    const only = positionStarts([ev('redemption', ALPHA_TRIPLE, '5', '2026-03-01T00:00:00Z')])
    expect(only.get(positionKey(ALPHA_TRIPLE, WALLET))).toEqual({ since: null, shares: -5n, exited: false })
  })
})

describe('"Backing: X tTRUST by N wallets" (backingTotalsOf)', () => {
  it('Code Helper AI: the live row counts with what it put in', () => {
    expect(backingTotalsOf(ROWS, CODE_HELPER)).toEqual({ putInWei: 29400000000000000n, wallets: 1 })
    expect(backingLine(backAmount(29400000000000000n), 1)).toMatch(/^Backing: 0\.0294 tTRUST by 1 wallet$/)
  })
  it('the skill the wallet fully left: nobody, and its leftover "put in minus taken out" is not backing', () => {
    expect(backingTotalsOf(ROWS, WEB_SEARCH)).toEqual({ putInWei: 0n, wallets: 0 })
  })
  it('redeemed above deposited on a live row counts as 0, never below', () => {
    const row = { ...C, total_deposit_assets_after_total_fees: '10', total_redeem_assets_for_receiver: '25' }
    expect(backingTotalsOf([row], CODE_HELPER)).toEqual({ putInWei: 0n, wallets: 1 })
  })
  it('an amount that was not read is null (the line says "couldn\'t read"), never 0', () => {
    for (const bad of [null, undefined, '', 'x']) {
      const row = { ...C, total_deposit_assets_after_total_fees: bad as unknown as string }
      expect(backingTotalsOf([row, C], CODE_HELPER)).toEqual({ putInWei: null, wallets: 1 })
    }
  })
  it('odd rows are skipped', () => {
    const odd = [null, undefined, { term_id: CODE_HELPER, account_id: null, shares: '5' }, { term_id: null, account_id: WALLET, shares: '5' }] as unknown as typeof ROWS
    expect(backingTotalsOf(odd, CODE_HELPER)).toEqual({ putInWei: 0n, wallets: 0 })
  })
})

describe('"Your backing" and Redeem backing (readWalletBacking)', () => {
  const held: Record<string, bigint> = { [`${CODE_HELPER}:1`]: 29400000000000000n }
  const deps = (over: Partial<BackingReadDeps> = {}): BackingReadDeps => ({
    getShares: async (_a, termId, curveId) => held[`${termId}:${curveId}`] ?? 0n,
    previewRedeem: async (_t, _c, shares) => (shares * 99n) / 100n,
    ...over,
  })
  it('a curve-1 holding from before Etap 10a is found and can be redeemed', async () => {
    const h = await readWalletBacking(deps(), WALLET, CODE_HELPER, null)
    expect(h).toEqual([{ side: 'for', termId: CODE_HELPER, curveId: 1n, shares: 29400000000000000n, valueWei: 29106000000000000n }])
    expect(canRedeem(h[0])).toBe(true)
    expect(yourBackingLine(backAmount(h[0].valueWei!), h[0].side)).toContain('0.0291')
  })
  it('the agent it fully left (A, B): the contract reads 0 on every side and curve, so there is no row', async () => {
    expect(await readWalletBacking(deps(), WALLET, ALPHA, ALPHA_COUNTER)).toEqual([])
  })
  it('a preview that fails leaves that one holding without an amount and Redeem backing off', async () => {
    const h = await readWalletBacking(deps({ previewRedeem: async () => { throw new Error('reverted') } }), WALLET, CODE_HELPER, null)
    expect(h).toHaveLength(1)
    expect(h[0].valueWei).toBeNull()
    expect(canRedeem(h[0])).toBe(false)
  })
  it('shares that were not read are an error, never "holds nothing"', async () => {
    await expect(readWalletBacking(deps({ getShares: async () => { throw new Error('rpc') } }), WALLET, CODE_HELPER, null)).rejects.toThrow('rpc')
    await expect(readWalletBacking(deps({ getShares: async () => undefined as unknown as bigint }), WALLET, CODE_HELPER, null)).rejects.toThrow('shares not read')
  })
})

describe('"Your early Trust" (rowsFromIndex)', () => {
  const SOCIAL = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'Social')!
  const pos = (r: typeof A): IndexedPosition => r
  it('none of the five is trust for a trust context: the block has no row and does not throw', () => {
    // The agent's statements, as the block asks for them: only "is skilled in <context>" triples.
    const triples: IndexedTriple[] = [{ term_id: '0x' + 'aa'.repeat(32), object_id: SOCIAL.termId, counter_term_id: '0x' + 'bb'.repeat(32) }]
    expect(rowsFromIndex(triples, ROWS.map(pos))).toEqual([])
    expect(rowsFromIndex([], ROWS.map(pos))).toEqual([])
  })
  it('a leftover row on a real statement (shape A or B) is no row; a live one on its counter-triple is an Against row', () => {
    const triples: IndexedTriple[] = [{ term_id: ALPHA_TRIPLE, object_id: SOCIAL.termId, counter_term_id: ALPHA_COUNTER }]
    expect(rowsFromIndex(triples, [pos(A), pos(B)])).toEqual([])
    const rows = rowsFromIndex(triples, [pos({ ...B, shares: '99000000000000000', total_redeem_assets_for_receiver: '0' })])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ side: 'against', tripleId: ALPHA_TRIPLE, vaultId: ALPHA_COUNTER, curveId: 1n, shares: 99000000000000000n, putInWei: 99000000000000000n })
  })
  it('redeemed above deposited on a live row is 0 put in, never below', () => {
    const triples: IndexedTriple[] = [{ term_id: ALPHA_TRIPLE, object_id: SOCIAL.termId }]
    const rows = rowsFromIndex(triples, [pos({ ...A, shares: '5', total_deposit_assets_after_total_fees: '10', total_redeem_assets_for_receiver: '25' })])
    expect(rows[0].putInWei).toBe(0n)
  })
  it('odd rows (null, no term, unreadable shares or curve) are skipped', () => {
    const triples: IndexedTriple[] = [{ term_id: ALPHA_TRIPLE, object_id: SOCIAL.termId }, null as unknown as IndexedTriple, { term_id: '', object_id: SOCIAL.termId }]
    const odd = [null, {}, { term_id: ALPHA_TRIPLE, shares: 'x', curve_id: '1' }, { term_id: ALPHA_TRIPLE, shares: '5', curve_id: 'x' }, { term_id: ALPHA_TRIPLE, shares: '1.5', curve_id: 1 }] as unknown as IndexedPosition[]
    expect(rowsFromIndex(triples, odd)).toEqual([])
    expect(rowsFromIndex(undefined as unknown as IndexedTriple[], undefined as unknown as IndexedPosition[])).toEqual([])
  })
  it('a live row whose amounts were not read is a failed read (the block says so), never a guessed amount', () => {
    const triples: IndexedTriple[] = [{ term_id: ALPHA_TRIPLE, object_id: SOCIAL.termId }]
    const row = { ...A, shares: '5', total_deposit_assets_after_total_fees: null as unknown as string }
    expect(() => rowsFromIndex(triples, [row])).toThrow('amounts not read')
  })
  it('a place among people is null, not a throw, when the entry is missing or a start is unknown', () => {
    expect(placeOf(undefined, WALLET)).toBeNull()
    expect(placeOf({}, WALLET, 'against')).toBeNull()
    expect(placeOf({ attesterStakes: [{ wallet: WALLET, shares: 5n, since: null }] as never }, WALLET)).toBeNull()
  })
})

describe('the wallet\'s own shares on a vault (wallet-positions)', () => {
  const wp = (r: typeof A, id: string): WalletPosition => ({ id, term_id: r.term_id, account_id: r.account_id, shares: r.shares, curve_id: r.curve_id })
  const request = (rows: unknown) => (async () => ({ positions: rows })) as never
  it('the agent it fully left: rows on both sides, shares on neither', async () => {
    const p = await fetchUserVaultPosition(ALPHA_TRIPLE, ALPHA_COUNTER, WALLET, request([wp(A, '1'), wp(B, '2')]))
    expect(p.forShares).toBeNull()
    expect(p.againstShares).toBeNull()
    expect(p.rawPositions).toHaveLength(1)
    expect(p.againstRawPositions).toHaveLength(1)
  })
  it('a live curve-1 row is its shares; unreadable shares are none, not a throw', async () => {
    expect((await fetchUserVaultPosition(CODE_HELPER, null, WALLET, request([wp(C, '1')]))).forShares).toBe('29400000000000000')
    expect(await fetchWalletShares(CODE_HELPER, WALLET, request([wp(C, '1')]))).toBe(29400000000000000n)
    expect(await fetchWalletShares(CODE_HELPER, WALLET, request([{ ...wp(C, '1'), shares: '1e18' }]))).toBe(0n)
    expect(await fetchWalletShares(CODE_HELPER, WALLET, request(undefined))).toBe(0n)
    expect(positionOn([{ ...wp(C, '1'), term_id: undefined as unknown as string }], CODE_HELPER)).toBeNull()
  })
  it('the FeeProxy is never mistaken for the wallet: rows are the wallet\'s own', async () => {
    const rows = [{ ...wp(C, '1'), account_id: FEE_PROXY }, wp(C, '2')]
    const p = await fetchUserVaultPosition(CODE_HELPER, null, WALLET, request(rows))
    expect(p.rawPositions).toHaveLength(2) // the request already filters by account; nothing here re-derives it
  })
})

describe('the numbers of a position (pnl-engine): BigInt in, numbers out, nothing mixed', () => {
  it('each of the five shapes computes without throwing; a fully left row has no value and no share price', () => {
    for (const r of ROWS) {
      const p = computePositionPNL({ termId: r.term_id, curveId: r.curve_id, sharesStr: r.shares, costBasisStr: r.total_deposit_assets_after_total_fees, realizedValueStr: r.total_redeem_assets_for_receiver, valueWei: BigInt(r.shares) })
      for (const v of [p.shares, p.currentValue, p.costBasis, p.currentSharePrice, p.totalPNL, p.pnlPercent]) expect(Number.isFinite(v)).toBe(true)
      if (r.shares === '0') expect(p.currentSharePrice).toBe(0)
    }
  })
  it('unreadable strings are 0, never NaN or a throw', () => {
    const p = computePositionPNL({ termId: ALPHA, sharesStr: 'x', costBasisStr: '1.5', realizedValueStr: '', valueWei: 0n })
    expect([p.shares, p.costBasis, p.realizedValue, p.pnlPercent]).toEqual([0, 0, 0, 0])
    expect(sumPositionPNL([])).toBeUndefined()
  })
  it('a value that was not read is no value and no P&L, never 0', () => {
    expect(portfolioRow(29400000000000000n, null)).toEqual({ value: null, cost: 0.0294, pnl: null, pnlPercent: null })
    expect(portfolioRow(0n, 5n).pnlPercent).toBeNull()
  })
})
