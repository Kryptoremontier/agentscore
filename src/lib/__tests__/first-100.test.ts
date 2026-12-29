/**
 * Etap 14h — "First 100": the first hundred wallets whose first Trust or Against came to count get
 * a permanent mark with their number. The rule (lib/first-100.ts), the API's one field, the words.
 */

import { describe, it, expect } from 'vitest'
import { FIRST_HUNDRED, firstHundredOf, firstMarkOf, first100Field, type FirstRow } from '../first-100'
import { getFirstHundred, firstHundredWire } from '../first-100-data'
import { COUNTS_AFTER_MS } from '../trust-age'
import { DUST_FLOOR_WEI } from '../agent-tier'
import { firstMark, firstOnTheWay } from '../people-copy'
import { withGateLabels } from '../gate-labels'

const DAY = 24 * 60 * 60 * 1000
const T0 = Date.parse('2026-10-01T00:00:00Z')
const wallet = (n: number) => `0x${n.toString(16).padStart(40, '0')}`
const VAULT_A = '0x' + 'a1'.repeat(32)
const VAULT_B = '0x' + 'b2'.repeat(32)
const FLOOR = DUST_FLOOR_WEI
let block = 1000
/** A row at `day` days after T0 (fractions allowed); blocks follow time. */
function row(w: string, day: number, shares: bigint, assets: bigint = FLOOR, term = VAULT_A): FirstRow {
  const at = T0 + day * DAY
  return { term_id: term, receiver_id: w, shares: shares.toString(), assets: assets.toString(), created_at: new Date(at).toISOString(), block_number: String(Math.round(day * 10_000) + (block++ % 7)), log_index: 0 }
}
const now = (day: number) => T0 + day * DAY

describe('the rule', () => {
  it('a statement held for the counting days gives the mark; one day short does not, and is "on the way"', () => {
    const deposits = [row(wallet(1), 0, 100n), row(wallet(2), 3, 100n)]
    const at9 = firstHundredOf(deposits, [], now(9))
    expect(at9.holders.map((h) => [h.wallet, h.number])).toEqual([[wallet(1), 1]])
    expect(at9.holders[0].countedAt).toBe(T0 + COUNTS_AFTER_MS)
    expect(at9.pending).toEqual([{ wallet: wallet(2), countsFrom: T0 + 3 * DAY + COUNTS_AFTER_MS }])
    expect(firstMarkOf(at9, wallet(2))).toEqual({ state: 'pending', countsFrom: T0 + 3 * DAY + COUNTS_AFTER_MS })
    // A day later the second one counts too, and takes the next number.
    const at11 = firstHundredOf(deposits, [], now(11))
    expect(at11.holders.map((h) => h.number)).toEqual([1, 2])
    expect(at11.pending).toEqual([])
  })

  it('the mark stays after a redeem, and the number does not move', () => {
    const deposits = [row(wallet(1), 0, 100n), row(wallet(2), 1, 100n)]
    const before = firstHundredOf(deposits, [], now(20))
    const after = firstHundredOf(deposits, [row(wallet(1), 12, 100n)], now(20))
    expect(after.holders.map((h) => [h.wallet, h.number])).toEqual(before.holders.map((h) => [h.wallet, h.number]))
    expect(firstMarkOf(after, wallet(1))).toEqual({ state: 'holder', number: 1 })
  })

  it('a statement redeemed before it counted gives nothing; coming back starts again', () => {
    const deposits = [row(wallet(1), 0, 100n), row(wallet(1), 6, 100n)]
    const redemptions = [row(wallet(1), 5, 100n)]
    // Held 5 days, left, came back on day 6: on day 10 nothing has been held for the counting days.
    const at10 = firstHundredOf(deposits, redemptions, now(10))
    expect(at10.holders).toEqual([])
    expect(at10.pending).toEqual([{ wallet: wallet(1), countsFrom: T0 + 6 * DAY + COUNTS_AFTER_MS }])
    expect(firstHundredOf(deposits, redemptions, now(14)).holders.map((h) => h.countedAt)).toEqual([T0 + 6 * DAY + COUNTS_AFTER_MS])
  })

  it('Against counts as Trust does (a counter-triple is another vault), and more statements earn nothing', () => {
    const deposits = [row(wallet(1), 0, 100n, FLOOR, VAULT_B), row(wallet(2), 1, 100n), row(wallet(2), 2, 100n, FLOOR, VAULT_B), row(wallet(2), 3, 500n, FLOOR * 9n)]
    const got = firstHundredOf(deposits, [], now(30))
    expect(got.holders.map((h) => [h.wallet, h.number])).toEqual([[wallet(1), 1], [wallet(2), 2]])
  })

  it('a wallet is placed by the moment its first statement came to count, not by how much or how often', () => {
    // Wallet 3 put in the most and said the most, but came third.
    const deposits = [row(wallet(3), 2, 100n, FLOOR * 100n), row(wallet(3), 2.1, 100n, FLOOR, VAULT_B), row(wallet(1), 0, 100n), row(wallet(2), 1, 100n)]
    expect(firstHundredOf(deposits, [], now(30)).holders.map((h) => h.wallet)).toEqual([wallet(1), wallet(2), wallet(3)])
  })

  it('under the dust floor nothing counts; it counts from the deposit that takes it past the floor (or from the counting days, whichever is later)', () => {
    const dust = [row(wallet(1), 0, 10n, FLOOR / 10n)]
    expect(firstHundredOf(dust, [], now(60))).toEqual({ holders: [], pending: [] })
    // Topped up on day 20: held since day 0, past the floor from day 20, so it counts on day 20.
    const topped = [...dust, row(wallet(1), 20, 90n, FLOOR)]
    const got = firstHundredOf(topped, [], now(60))
    expect(got.holders.map((h) => h.countedAt)).toEqual([T0 + 20 * DAY])
    // And a wallet that came later with a full amount, counting on day 9, is ahead of it.
    const both = firstHundredOf([...topped, row(wallet(2), 2, 100n)], [], now(60))
    expect(both.holders.map((h) => h.wallet)).toEqual([wallet(2), wallet(1)])
  })

  it(`only the first ${FIRST_HUNDRED} get a number; then nobody is "on the way"`, () => {
    const deposits = Array.from({ length: FIRST_HUNDRED + 5 }, (_, i) => row(wallet(i + 1), i * 0.01, 100n))
    const got = firstHundredOf([...deposits, row(wallet(9999), 25, 100n)], [], now(30))
    expect(got.holders).toHaveLength(FIRST_HUNDRED)
    expect(got.holders[FIRST_HUNDRED - 1]).toMatchObject({ wallet: wallet(FIRST_HUNDRED), number: FIRST_HUNDRED })
    expect(firstMarkOf(got, wallet(FIRST_HUNDRED + 1))).toEqual({ state: 'none' })
    expect(got.pending).toEqual([])
    // With room left, the newcomer is on the way.
    expect(firstHundredOf([...deposits.slice(0, 3), row(wallet(9999), 25, 100n)], [], now(30)).pending.map((p) => p.wallet)).toEqual([wallet(9999)])
  })

  it('rows that do not add up give no mark from that vault (never guessed), and the FeeProxy is nobody', () => {
    const feeProxy = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'
    const deposits = [row(wallet(1), 0, 100n), row(feeProxy, 0, 100n), { ...row(wallet(2), 0, 100n), block_number: null }]
    const redemptions = [row(wallet(1), 3, 500n)] // took out more than the rows say it held
    expect(firstHundredOf(deposits, redemptions, now(30), new Set([feeProxy.toLowerCase()]))).toEqual({ holders: [], pending: [] })
    // A creation row with no shares changes nothing.
    expect(firstHundredOf([row(wallet(1), 0, 0n, 0n)], [], now(30)).holders).toEqual([])
  })

  it('wallets are matched whatever their letter case', () => {
    const got = firstHundredOf([row('0xAbCdEf0000000000000000000000000000000001', 0, 100n)], [], now(30))
    expect(firstMarkOf(got, '0xabcdef0000000000000000000000000000000001')).toEqual({ state: 'holder', number: 1 })
    expect(firstMarkOf(got, null)).toEqual({ state: 'none' })
  })
})

describe('the read', () => {
  it('a failed read is null, never an empty list', async () => {
    expect(await getFirstHundred(now(30), async () => { throw new Error('indexer down') })).toBeNull()
    const ok = await getFirstHundred(now(30), async () => ({ deposits: [row(wallet(1), 0, 100n)], redemptions: [] }))
    expect(ok?.holders.map((h) => h.number)).toEqual([1])
    expect(firstHundredWire(ok!, now(30))).toEqual({ holders: [{ wallet: wallet(1), number: 1 }], pending: [], readAt: new Date(now(30)).toISOString() })
  })
})

describe('the API field', () => {
  const first = firstHundredOf([row(wallet(1), 0, 100n), row(wallet(2), 28, 100n)], [], now(30))
  it('a number, false, or null when the marks were not read', () => {
    expect(first100Field(first, wallet(1))).toBe(1)
    expect(first100Field(first, wallet(2))).toBe(false) // on the way is not a mark
    expect(first100Field(first, wallet(3))).toBe(false)
    expect(first100Field(null, wallet(1))).toBeNull()
  })
  it('the gate answer: one key added after the older keys of each people entry, nothing else moved', async () => {
    const person = (w: string) => ({ name: null, wallet: w, side: 'trust' as const, context: 'AI / Coding', since: null, counts: true, countsFrom: null })
    const answer = { decision: 'allow' as const, subject: null, agentId: null, reason: 'r', people: [person(wallet(1)), person(wallet(3))], peopleYouTrust: { count: 1, people: [person(wallet(1))], against: 0 } }
    const labelled = await withGateLabels(answer, async () => first) as unknown as { decision: string; reason: string; people: Array<Record<string, unknown>>; peopleYouTrust: { people: Array<Record<string, unknown>> } }
    expect(labelled.people.map((p) => p.first100)).toEqual([1, false])
    expect(labelled.peopleYouTrust.people.map((p) => p.first100)).toEqual([1])
    for (const p of labelled.people) expect(Object.keys(p)).toEqual([...Object.keys(person('')), 'first100', 'buildsAgentScore'])
    expect(labelled.decision).toBe('allow')
    expect(labelled.reason).toBe('r')
    // Not read: null on every entry, and the answer is otherwise the same.
    const unread = await withGateLabels(answer, async () => null) as unknown as typeof labelled
    expect(unread.people.map((p) => p.first100)).toEqual([null, null])
    // Nobody listed: the marks are not even asked for.
    let asked = 0
    await withGateLabels({ ...answer, people: [], peopleYouTrust: null }, async () => { asked++; return first })
    expect(asked).toBe(0)
  })
})

describe('the words', () => {
  it('the mark and the line for a wallet on the way', () => {
    expect(firstMark(FIRST_HUNDRED, 7)).toBe(`First ${FIRST_HUNDRED} · #7`)
    expect(firstOnTheWay(FIRST_HUNDRED, Date.parse('2026-12-23T12:00:00Z'))).toMatch(new RegExp(`^On the way to First ${FIRST_HUNDRED} · counts from Dec 23$`))
  })
})
