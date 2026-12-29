/**
 * Etap 14 — a person's public record (/profile/[address]): what a wallet said, and when.
 * "This is a record, not a rank.": no amount, no gain, no score, no place among people, and the
 * record enters no tier, gate or weight.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { recordOf, readPublicRecord, type RecordRow } from '../public-record'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { itemOfAddress } from '../item-address'
import { COUNTS_AFTER_MS } from '../trust-age'
import { PublicRecordView } from '../../components/people/PublicRecord'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const WALLET = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const CODING = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'AI / Coding')!
const SOCIAL = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'Social')!
const LUDA = { term_id: '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a', label: 'Agent:INTU: Luda - a companion', type: 'TextObject', data: 'x' }
const ARP = itemOfAddress('github.com/intuition-box/ARP')
const ARP_ATOM = { term_id: ARP.atomId, label: ARP.address, type: 'Thing', data: ARP.atomUri }

const T1 = '0x' + 'a1'.repeat(32), C1 = '0x' + 'a2'.repeat(32)
const T2 = '0x' + 'b1'.repeat(32), C2 = '0x' + 'b2'.repeat(32)
const T3 = '0x' + 'c1'.repeat(32), C3 = '0x' + 'c2'.repeat(32)
const T4 = '0x' + 'd1'.repeat(32), C4 = '0x' + 'd2'.repeat(32)
const term = (t: string, c: string, subject: typeof LUDA, ctx: { termId: string; label: string }) =>
  ({ triple: { term_id: t, counter_term_id: c, subject, object: { term_id: ctx.termId, label: ctx.label } } })

let n = 0
const day = (d: number) => Date.UTC(2026, 11, d)
const ev = (vault: string, t: ReturnType<typeof term>, shares: string, ms: number, curve = '1'): RecordRow =>
  ({ id: String(n++), term_id: vault, curve_id: curve, shares, created_at: new Date(ms).toISOString(), block_number: String(ms / 1000), log_index: '0', term: t })

const LUDA_CODING = term(T1, C1, LUDA, CODING)
const LUDA_SOCIAL = term(T2, C2, LUDA, SOCIAL)
const ARP_CODING = term(T3, C3, ARP_ATOM, CODING)
const COOKING = term(T4, C4, LUDA, { termId: '0x' + '33'.repeat(32), label: 'Cooking' })
const NOW = day(14)

describe('recordOf', () => {
  const deposits = [
    ev(T1, LUDA_CODING, '10', day(1)),
    ev(C2, LUDA_SOCIAL, '5', day(2)),
    ev(T3, ARP_CODING, '7', day(10), '2'),
    ev(T1, LUDA_CODING, '4', day(3), '2'), // a second deposit while held: the same stretch
    ev(T4, COOKING, '1', day(1)),
  ]
  const redemptions = [ev(C2, LUDA_SOCIAL, '5', day(5))]
  const got = recordOf(deposits, redemptions, NOW)

  it('one line per stretch the wallet held one side of a statement of the eight contexts', () => {
    expect(got.map((e) => [e.subject.name, e.context.label, e.side])).toEqual([
      ['github.com/intuition-box/ARP', 'AI / Coding', 'trust'],
      ['Luda', 'Social', 'against'],
      ['Luda', 'AI / Coding', 'trust'],
    ])
  })
  it('since, redeemed on, counts and counts from', () => {
    const [arp, social, coding] = got
    expect(coding).toMatchObject({ since: day(1), redeemedAt: null, counts: true, countsFrom: null })
    expect(social).toMatchObject({ since: day(2), redeemedAt: day(5), counts: false, countsFrom: null })
    expect(arp).toMatchObject({ since: day(10), redeemedAt: null, counts: false, countsFrom: day(10) + COUNTS_AFTER_MS })
    expect(arp.subject).toMatchObject({ kind: 'tool', href: `/check/${ARP.atomId}` })
    expect(coding.subject.kind).toBe('agent')
  })
  it('a statement taken back and said again is two lines, each with its own dates', () => {
    const again = recordOf([ev(T1, LUDA_CODING, '3', day(1)), ev(T1, LUDA_CODING, '2', day(8))], [ev(T1, LUDA_CODING, '3', day(4))], NOW)
    expect(again.map((e) => [e.since, e.redeemedAt])).toEqual([[day(8), null], [day(1), day(4)]])
  })
  it('rows that do not add up keep the statement and drop its dates (never guessed)', () => {
    const odd = recordOf([ev(T1, LUDA_CODING, '1', day(1))], [ev(T1, LUDA_CODING, '5', day(2))], NOW)
    expect(odd).toHaveLength(1)
    expect(odd[0]).toMatchObject({ since: null, redeemedAt: null, counts: false })
  })
  it('a line carries no amount', () => {
    for (const e of got) expect(Object.keys(e).sort()).toEqual(['context', 'counts', 'countsFrom', 'key', 'redeemedAt', 'side', 'since', 'subject', 'tripleId'])
  })
})

describe('readPublicRecord', () => {
  it('asks for the checksummed wallet on statements "is skilled in", both tables', async () => {
    const asked: Array<{ q: string; v: Record<string, unknown> }> = []
    const request = (async (q: string, v: Record<string, unknown>) => {
      asked.push({ q, v })
      if (q.includes('deposits_aggregate')) return { deposits_aggregate: { aggregate: { count: 1 } } }
      if (q.includes('redemptions_aggregate')) return { redemptions_aggregate: { aggregate: { count: 0 } } }
      if (q.includes('deposits(')) return { deposits: [ev(T1, LUDA_CODING, '10', day(1))] }
      return { redemptions: [] }
    }) as never
    const got = await readPublicRecord(WALLET.toLowerCase(), NOW, request)
    expect(got).toHaveLength(1)
    for (const a of asked) expect(a.v.wallet).toBe(WALLET)
    expect(asked.some((a) => a.q.includes('receiver_id'))).toBe(true)
  })
  it('a failed read throws: never an empty record', async () => {
    await expect(readPublicRecord(WALLET, NOW, (async () => { throw new Error('down') }) as never)).rejects.toThrow()
  })
})

describe('the page', () => {
  const entries = recordOf([ev(T1, LUDA_CODING, '10', day(1)), ev(C2, LUDA_SOCIAL, '5', day(2))], [ev(C2, LUDA_SOCIAL, '5', day(5))], NOW)
  const html = renderToStaticMarkup(createElement(PublicRecordView, { address: WALLET, entries }))
  const esc = (s: string) => s.replace(/'/g, '&#x27;')

  it('says it is a record, not a rank, and what the page is for', () => {
    expect(copy.RECORD_NOT_RANK).toBe('This is a record, not a rank.')
    expect(html).toContain(copy.RECORD_NOT_RANK)
    expect(html).toContain('data-page-purpose')
    expect(html.match(/<h1/g)).toHaveLength(1)
  })
  it('each line: name, kind, context, side, since, redeemed on', () => {
    expect(html.match(/data-testid="record-line"/g)).toHaveLength(2)
    expect(html).toContain('Luda')
    expect(html).toContain('>Agent<')
    expect(html).toContain('>Trust<')
    expect(html).toContain('>Against<')
    expect(html).toContain('redeemed on Dec 5, 2026')
    expect(html).toContain('since Dec 1, 2026')
  })
  it('no amount, no gain, no score, no place', () => {
    // Etap 17: this wallet is the one that owns AgentScore, and its record says so. The product's name is not a score.
    expect(html).toContain('data-testid="builder-mark"')
    expect(html.replace(/builds AgentScore/g, '')).not.toMatch(/tTRUST|\b\d+(st|nd|rd|th) of\b|score|%/i)
  })
  it('a failed read says so; an empty record says what to do next', () => {
    expect(renderToStaticMarkup(createElement(PublicRecordView, { address: WALLET, entries: null }))).toContain(esc(copy.RECORD_UNREAD))
    const empty = renderToStaticMarkup(createElement(PublicRecordView, { address: WALLET, entries: [] }))
    expect(empty).toContain(esc(copy.RECORD_EMPTY))
    expect(empty).toContain('href="/agents"')
  })
  it('your own record links to You', () => {
    expect(renderToStaticMarkup(createElement(PublicRecordView, { address: WALLET, entries, own: true }))).toContain('href="/profile"')
  })
})

describe('the record enters nothing', () => {
  it('no tier, gate, stats or weight reads it', () => {
    for (const f of ['lib/agent-tier.ts', 'lib/trust-gate.ts', 'lib/gate-any-id.ts', 'lib/agent-profile.ts', 'lib/evaluator-score.ts', 'lib/api-data.ts']) {
      expect(code(f)).not.toMatch(/public-record/)
    }
  })
  it('the record and its page show no amount', () => {
    for (const f of ['lib/public-record.ts', 'components/people/PublicRecord.tsx', 'app/profile/[address]/page.tsx']) {
      expect(code(f)).not.toMatch(/previewRedeem|putIn|tTRUST|weiTo|formatEther/)
    }
  })
  it('every name in a People block links to the person\'s record', () => {
    expect(code('components/trust/PeopleBlock.tsx')).toContain('href={`/profile/${p.wallet}`}')
  })
})
