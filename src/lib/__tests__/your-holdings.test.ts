/**
 * Etap 14 — "You" (/profile): everything a wallet said and everything it holds, in one place, each
 * with a way to redeem it. Nobody is left with a locked deposit.
 *
 * The five rows of Etap 12e (wallet 0xd04D…96a1, `etap12e-position-shapes.test.ts`), with the term
 * data the indexer gives them: each lands in its block or is correctly absent. Then every other
 * shape a wallet can hold, the reads (a failed one is never data) and the page's words.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  classifyHoldings, putInOf, subjectOf, readHoldingAmounts, stillHeld, canRedeemHolding, readHoldingsIndex, readStatementStarts,
  type IndexedHolding, type AmountReadDeps, type Holding, type HoldingAmounts,
} from '../your-holdings'
import { kindOfItem, parseKindFilter } from '../shown-kind'
import { itemOfAddress } from '../item-address'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_PREDICATE_TERM_ID } from '../gql-filters'
import { YouView, type YouViewProps, type YouRead } from '../../components/you/YouPage'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const WALLET = '0xd04DF7710dB3B6448F89752784DA3caC839596a1'
const ALPHA = '0x69eb97b10f25457dd6b6a410d5ca52f6afd975e9d621261d9f1bcd55b7ddf586'
const ALPHA_TRIPLE = '0x9493b0d765fcc12307f6636b1b3927760641f6f6245ec845c0057b7ef48b6b67'
const ALPHA_COUNTER = '0x68d02c549c61202c60b30adb82f980df82ca2638c98691d1194e0dd802b16199'
const CODE_HELPER = '0x60b8fa47d7165f07a475321a86a16f8e00e7d65c743647f6baa27f70f63df025'
const WEB_SEARCH = '0x13f18d95668180bf35ba4f0ca45a4413822128273ba899847ee7d5f2fd89b850'
const INCLUDE_TRIPLE = '0xbe4c7e000d80b75b52eb2461b974766ec495ce3659700d61cbcd3acae8512047'
const INCLUDE_COUNTER = '0x88224a38ab619dd868bcda92658ee5770b3ad5e8490431eea4eb70f743509751'
const INCLUDE_PRED = '0x' + '11'.repeat(32)

const atom = (term_id: string, label: string, type = 'TextObject', data: string | null = label) => ({ term_id, label, type, data })
const ALPHA_ATOM = atom(ALPHA, 'Agent:INTU: Alpha Agent - test', 'TextObject')
const CODE_HELPER_ATOM = atom(CODE_HELPER, 'Agent:INTU: Code Helper AI - helps with code')
const WEB_SEARCH_ATOM = atom(WEB_SEARCH, 'Skill:INTU: Web Search Tool - finds things')
const CODING = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'AI / Coding')!
const SOCIAL = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'Social')!

const triple = (term_id: string, counter: string, subject: ReturnType<typeof atom>, pred: { term_id: string; label: string }, object: { term_id: string; label: string }) =>
  ({ type: 'Triple', triple: { term_id, counter_term_id: counter, subject, predicate: pred, object } })
const counterOf = (t: ReturnType<typeof triple>) => ({ ...t, type: 'CounterTriple' })

const row = (term_id: string, shares: string, term: IndexedHolding['term'], dep = shares, red = '0', curve = '1'): IndexedHolding =>
  ({ term_id, curve_id: curve, shares, total_deposit_assets_after_total_fees: dep, total_redeem_assets_for_receiver: red, term })

const TRUSTWORTHY_PRED = { term_id: TRUST_PREDICATE_TERM_ID, label: 'is trustworthy' }
const ALPHA_T = triple(ALPHA_TRIPLE, ALPHA_COUNTER, ALPHA_ATOM, TRUSTWORTHY_PRED, { term_id: '0x' + '22'.repeat(32), label: 'AI Agent' })
const INCLUDE_T = triple(INCLUDE_TRIPLE, INCLUDE_COUNTER, CODE_HELPER_ATOM, { term_id: INCLUDE_PRED, label: 'include' }, { term_id: WEB_SEARCH, label: WEB_SEARCH_ATOM.label })

/** The five rows of Etap 12e as the indexer has them (read 2026-12-13), with their terms. */
const A = row(ALPHA_TRIPLE, '0', ALPHA_T, '8909999998020000', '8820899998039800')
const B = row(ALPHA_COUNTER, '0', counterOf(ALPHA_T), '99000000000000000', '98010000000000000')
const C = row(CODE_HELPER, '29400000000000000', { type: 'Atom', atom: CODE_HELPER_ATOM })
const D = row(WEB_SEARCH, '0', { type: 'Atom', atom: WEB_SEARCH_ATOM }, '49980000000000000', '49480200000000000')
const E = row(INCLUDE_COUNTER, '49500000000000000', counterOf(INCLUDE_T))
const ROWS = [A, B, C, D, E]

describe('the five rows of Etap 12e: each in its block or correctly absent', () => {
  const got = classifyHoldings(ROWS)
  const all = [...got.said, ...got.backing, ...got.archive]

  it('A, B and D were fully redeemed: they hold nothing and are on no block', () => {
    for (const r of [A, B, D]) expect(all.find((h) => h.vaultId === r.term_id)).toBeUndefined()
    expect(all).toHaveLength(2)
  })
  it('C, Code Helper AI\'s own vault, is backing an agent, for it, with its name and card', () => {
    expect(got.backing).toHaveLength(1)
    const c = got.backing[0]
    expect(c.vaultId).toBe(CODE_HELPER)
    expect(c.side).toBe('for')
    expect(c.curveId).toBe(1n)
    expect(c.subject).toMatchObject({ id: CODE_HELPER, name: 'Code Helper AI', kind: 'agent', href: `/check/${CODE_HELPER}` })
    expect(c.putInWei).toBe(29_400_000_000_000_000n)
  })
  it('E, against "Code Helper AI include Web Search Tool", is an older claim in the archive, against', () => {
    expect(got.archive).toHaveLength(1)
    const e = got.archive[0]
    expect(e).toMatchObject({ block: 'archive', archiveKind: 'claim', side: 'against', vaultId: INCLUDE_COUNTER, tripleId: INCLUDE_TRIPLE, href: '/claims' })
    expect(e.label).toBe('Code Helper AI include Web Search Tool')
  })
  it('nothing was said: the wallet has no statement of the eight contexts', () => {
    expect(got.said).toEqual([])
  })
  it('the chain has the last word: a row it says is empty is gone, one it could not read stays with no number', async () => {
    const deps: AmountReadDeps = {
      getShares: async (_a, refs) => refs.map((r) => (r.vaultId === CODE_HELPER ? 0n : null)),
      previewRedeem: async () => { throw new Error('not asked') },
    }
    const amounts = await readHoldingAmounts(deps, WALLET, all)
    expect(stillHeld(all, amounts).map((h) => h.vaultId)).toEqual([INCLUDE_COUNTER])
    expect(amounts.get(got.archive[0].key)).toEqual({ shares: null, valueWei: null })
    expect(canRedeemHolding(amounts.get(got.archive[0].key))).toBe(false)
  })
})

describe('every other shape a wallet holds', () => {
  const LUDA = atom('0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a', 'Agent:INTU: Luda - a companion')
  const skilled = { term_id: IS_SKILLED_IN.termId, label: 'is skilled in' }
  const S1 = triple('0x' + 'a1'.repeat(32), '0x' + 'a2'.repeat(32), LUDA, skilled, { term_id: CODING.termId, label: CODING.label })
  const S2 = triple('0x' + 'b1'.repeat(32), '0x' + 'b2'.repeat(32), LUDA, skilled, { term_id: SOCIAL.termId, label: SOCIAL.label })
  const ARP = itemOfAddress('github.com/intuition-box/ARP')
  const ARP_ATOM = { term_id: ARP.atomId, label: ARP.address, type: 'Thing', data: ARP.atomUri }
  const S3 = triple('0x' + 'c1'.repeat(32), '0x' + 'c2'.repeat(32), ARP_ATOM as ReturnType<typeof atom>, skilled, { term_id: CODING.termId, label: CODING.label })
  const OFF = triple('0x' + 'd1'.repeat(32), '0x' + 'd2'.repeat(32), LUDA, skilled, { term_id: '0x' + '33'.repeat(32), label: 'Cooking' })
  const FORGE = atom('0x' + 'e1'.repeat(32), 'json object', 'JsonObject', JSON.stringify({ type: 'IntuitionProject', name: 'Forge One' }))
  const THING = atom('0x' + 'f1'.repeat(32), 'some page somebody pinned', 'Thing', 'ipfs://x')
  const rows: IndexedHolding[] = [
    row(S1.triple.term_id, '5', S1, '5', '0', '2'),
    row(S1.triple.counter_term_id!, '3', counterOf(S1), '3', '0', '2'),
    row(S2.triple.term_id, '4', S2, '4', '0', '1'),
    row(S3.triple.term_id, '7', S3, '7', '0', '2'),
    row(ARP.atomId, '9', { type: 'Atom', atom: ARP_ATOM as ReturnType<typeof atom> }),
    row(ALPHA_TRIPLE, '6', ALPHA_T),
    row(ALPHA_COUNTER, '2', counterOf(ALPHA_T)),
    row(OFF.triple.term_id, '1', OFF),
    row(WEB_SEARCH, '8', { type: 'Atom', atom: WEB_SEARCH_ATOM }),
    row(FORGE.term_id, '1', { type: 'Atom', atom: FORGE }),
    row(THING.term_id, '1', { type: 'Atom', atom: THING }),
    row('0x' + '99'.repeat(32), '1', null),
  ]
  const got = classifyHoldings(rows)

  it('"is skilled in" one of the eight contexts is a statement: Trust on the triple, Against on its counter-triple', () => {
    expect(got.said.map((h) => [h.subject?.name, h.context?.label, h.side, String(h.curveId)])).toEqual([
      ['github.com/intuition-box/ARP', 'AI / Coding', 'for', '2'],
      ['Luda', CODING.label, 'for', '2'],
      ['Luda', CODING.label, 'against', '2'],
      ['Luda', SOCIAL.label, 'for', '1'],
    ].sort((a, b) => (a[0]!.toLowerCase() < b[0]!.toLowerCase() ? -1 : a[0]!.toLowerCase() > b[0]!.toLowerCase() ? 1 : 0)))
    for (const h of got.said) expect(h.tripleId).not.toBeNull()
    expect(got.said.find((h) => h.side === 'against')!.tripleId).toBe(S1.triple.term_id)
  })
  it('a tool named by its address is a tool, on its card', () => {
    const arp = got.said.find((h) => h.subject?.id === ARP.atomId)!
    expect(arp.subject).toMatchObject({ kind: 'tool', href: `/check/${ARP.atomId}` })
    expect(got.backing.find((h) => h.vaultId === ARP.atomId)?.subject?.kind).toBe('tool')
  })
  it('"is trustworthy" (for and against) and an agent\'s own atom are backing', () => {
    expect(got.backing.map((h) => [h.subject?.name, h.side])).toEqual([
      ['Alpha Agent', 'for'], ['Alpha Agent', 'against'], ['github.com/intuition-box/ARP', 'for'],
    ])
  })
  it('older skills, claims, IntuForge and the rest of Intuition are the archive, each with its kind', () => {
    const kinds = got.archive.map((h) => [h.archiveKind, h.label])
    expect(kinds).toContainEqual(['skill', 'Web Search Tool'])
    expect(kinds).toContainEqual(['claim', 'Luda is skilled in Cooking'])
    expect(kinds).toContainEqual(['forge', 'Forge One'])
    expect(kinds).toContainEqual(['other', 'some page somebody pinned'])
    expect(kinds).toContainEqual(['other', '0x99999999…'])
    expect(got.archive.find((h) => h.archiveKind === 'skill')!.href).toBe(`/skills?open=${WEB_SEARCH}`)
    expect(got.archive.find((h) => h.archiveKind === 'forge')!.href).toBe(`/explore/intuforge/${FORGE.term_id}`)
  })
  it('every live row is in exactly one block: none is left out', () => {
    const keys = [...got.said, ...got.backing, ...got.archive].map((h) => h.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toHaveLength(rows.length)
  })
  it('an atom somebody said "is skilled in" about is an agent even without the Agent: label', () => {
    const bare = atom('0x' + '44'.repeat(32), 'Plain Name')
    expect(subjectOf(bare, new Set())).toBeNull()
    expect(subjectOf(bare, new Set([bare.term_id]))).toMatchObject({ kind: 'agent', name: 'Plain Name' })
  })
})

describe('what a row put in', () => {
  it('put in minus taken out, never below zero; unread is null', () => {
    expect(putInOf({ total_deposit_assets_after_total_fees: '10', total_redeem_assets_for_receiver: '3' })).toBe(7n)
    expect(putInOf({ total_deposit_assets_after_total_fees: '3', total_redeem_assets_for_receiver: '10' })).toBe(0n)
    expect(putInOf({ total_deposit_assets_after_total_fees: null, total_redeem_assets_for_receiver: '0' })).toBeNull()
    expect(putInOf({ total_deposit_assets_after_total_fees: 'x', total_redeem_assets_for_receiver: '0' })).toBeNull()
  })
})

describe('reads', () => {
  it('the amounts are previewRedeem on the shares the chain has; a failed preview is no number and no Redeem', async () => {
    const got = classifyHoldings([C, E])
    const all = [...got.backing, ...got.archive]
    const deps: AmountReadDeps = {
      getShares: async (_a, refs) => refs.map(() => 10n),
      previewRedeem: async (refs) => refs.map((r) => (r.vaultId === CODE_HELPER ? 9n : null)),
    }
    const amounts = await readHoldingAmounts(deps, WALLET, all)
    expect(amounts.get(got.backing[0].key)).toEqual({ shares: 10n, valueWei: 9n })
    expect(canRedeemHolding(amounts.get(got.backing[0].key))).toBe(true)
    expect(amounts.get(got.archive[0].key)).toEqual({ shares: 10n, valueWei: null })
    expect(canRedeemHolding(amounts.get(got.archive[0].key))).toBe(false)
  })
  it('a failed index read throws (never an empty list)', async () => {
    await expect(readHoldingsIndex(WALLET, async () => { throw new Error('indexer down') })).rejects.toThrow()
  })
  it('the index read asks for the checksummed wallet with shares above zero', async () => {
    const asked: Array<Record<string, unknown>> = []
    const request = (async (q: string, v: Record<string, unknown>) => {
      asked.push(v)
      if (q.includes('positions_aggregate')) return { positions_aggregate: { aggregate: { count: 1 } } }
      if (q.includes('YourHoldingsAgents')) return { triples: [] }
      return { positions: [C] }
    }) as never
    const got = await readHoldingsIndex(WALLET.toLowerCase(), request)
    expect(asked[0].wallet).toBe(WALLET)
    expect(got.holdings.backing.map((h) => h.vaultId)).toEqual([CODE_HELPER])
    expect(got.truncated).toBe(false)
  })
  it('since when: the first deposit after the last full exit, per statement vault', async () => {
    const h = classifyHoldings([row('0x' + 'a1'.repeat(32), '5', triple('0x' + 'a1'.repeat(32), '0x' + 'a2'.repeat(32), atom('0x' + '55'.repeat(32), 'Agent:INTU: X'), { term_id: IS_SKILLED_IN.termId, label: 'is skilled in' }, { term_id: CODING.termId, label: CODING.label }))]).said
    const starts = await readStatementStarts(WALLET, h, async (ids) => [
      { kind: 'deposit', termId: ids[0], curveId: '1', wallet: WALLET, shares: 5n, at: 1000, block: 1n, logIndex: 0 },
    ])
    expect(starts.get(h[0].vaultId.toLowerCase())).toBe(1000)
  })
})

describe('kinds on screen', () => {
  it('agent, tool or skill: unknown is a tool', () => {
    expect(kindOfItem({ kind: 'github-repo', group: 'coding-agents' })).toBe('agent')
    expect(kindOfItem({ kind: 'github-skill', group: null })).toBe('skill')
    expect(kindOfItem({ kind: 'github-repo', group: 'skills' })).toBe('skill')
    expect(kindOfItem({ kind: 'mcp-server', group: 'mcp' })).toBe('tool')
    expect(kindOfItem({ kind: 'website', group: null })).toBe('tool')
  })
  it('the filter reads singular and plural, and anything else is all', () => {
    expect(parseKindFilter('agents')).toBe('agent')
    expect(parseKindFilter('tool')).toBe('tool')
    expect(parseKindFilter('Skills')).toBe('skill')
    expect(parseKindFilter('nope')).toBe('all')
    expect(parseKindFilter(undefined)).toBe('all')
  })
})

describe('the page (YouView)', () => {
  const base: Omit<YouViewProps, 'read'> = { address: WALLET, now: Date.UTC(2026, 11, 14), openKey: null, preview: null, pending: false, wrongNetwork: false, error: null, done: null }
  const render = (read: YouRead, over: Partial<YouViewProps> = {}) => renderToStaticMarkup(createElement(YouView, { ...base, ...over, read }))
  const okRead = (holdings = classifyHoldings(ROWS), amounts: YouRead extends infer R ? R extends { status: 'ok'; amounts: infer A } ? A : never : never = null): YouRead =>
    ({ status: 'ok', holdings, truncated: false, amounts, starts: new Map() })

  it('an empty wallet is told what to do, with a link to /check', () => {
    const html = render(okRead({ said: [], backing: [], archive: [] }, new Map()))
    expect(html).toContain('data-testid="you-empty"')
    expect(html).toContain(copy.YOU_EMPTY.replace(/'/g, '&#x27;'))
    expect(html).toContain('href="/check"')
    expect(copy.YOU_EMPTY).toBe('You haven’t said anything yet: check something you used, then say whether it worked.') // one sentence (Etap 14 Run B)
  })
  it('a failed read says so and shows no number', () => {
    const html = render({ status: 'failed' })
    expect(html).toContain(copy.YOU_UNREAD.replace(/'/g, '&#x27;'))
    expect(html).not.toMatch(/\d+(\.\d+)?\s*tTRUST/)
  })
  it('the evaluator wallet: one backing row (Code Helper AI) and one archive row, both with Redeem', () => {
    const got = classifyHoldings(ROWS)
    const amounts = new Map<string, HoldingAmounts>([
      [got.backing[0].key, { shares: 29_400_000_000_000_000n, valueWei: 28_876_055_135_615_543n }],
      [got.archive[0].key, { shares: 49_500_000_000_000_000n, valueWei: 48_000_000_000_000_000n }],
    ])
    const html = render(okRead(got, amounts))
    expect(html.match(/data-testid="you-row"/g)).toHaveLength(2)
    expect(html).toContain('data-block="backing"')
    expect(html).toContain('data-block="archive"')
    expect(html).toContain('Code Helper AI')
    expect(html).toContain('data-testid="you-said-none"')
    expect((html.match(/data-testid="you-redeem-open"/g) ?? []).length).toBe(2)
    expect(html).not.toMatch(/data-testid="you-redeem-open"[^>]*disabled/)
    expect(html).toContain(`href="/profile/${WALLET}"`)
  })
  it('the contract read failed: no number anywhere, every Redeem is off', () => {
    const html = render(okRead(classifyHoldings(ROWS), 'failed' as never))
    expect(html).toContain('data-testid="you-amounts-unread"')
    expect(html).not.toMatch(/\d+(\.\d+)?\s*tTRUST/)
    const buttons = html.match(/<button[^>]*data-testid="you-redeem-open"[^>]*>/g) ?? []
    expect(buttons.length).toBe(2)
    for (const b of buttons) expect(b).toContain('disabled')
  })
  it('one row\'s preview failed: that row has no number and its Redeem is off', () => {
    const got = classifyHoldings(ROWS)
    const amounts = new Map<string, HoldingAmounts>([
      [got.backing[0].key, { shares: 29_400_000_000_000_000n, valueWei: null }],
      [got.archive[0].key, { shares: 49_500_000_000_000_000n, valueWei: 48_000_000_000_000_000n }],
    ])
    const html = render(okRead(got, amounts))
    const backingRow = html.slice(html.indexOf('data-block="backing"'), html.indexOf('data-block="archive"'))
    expect(backingRow).toContain('data-state="failed"')
    expect(backingRow).not.toMatch(/\d+(\.\d+)?\s*tTRUST/)
    expect(backingRow).toMatch(/<button[^>]*disabled[^>]*data-testid="you-redeem-open"|<button[^>]*data-testid="you-redeem-open"[^>]*disabled/)
  })
})

describe('words', () => {
  const YOU_STRINGS = Object.entries(copy).filter(([k]) => k.startsWith('YOU_') || k.startsWith('you') || k === 'backingHeldLine' || k === 'archiveHeldLine')
  it('no market word on the page or in its copy', () => {
    const texts = YOU_STRINGS.flatMap(([, v]) => typeof v === 'string' ? [v] : typeof v === 'function' ? [String((v as (...a: unknown[]) => unknown)('X', 'for'))] : Object.values(v as object).map(String))
    for (const t of texts) for (const w of copy.WORDS_NOT_ON_AGENT_SCREENS) expect(t.toLowerCase()).not.toMatch(new RegExp(`\\b${w}\\b`, 'i'))
    const page = code('components/you/YouPage.tsx')
    for (const w of ['PnL', 'Buy', 'Sell', 'profit']) expect(page).not.toMatch(new RegExp(`['">]\\s*${w}\\b`))
  })
  it('redeeming goes straight to MultiVault, never through the FeeProxy', () => {
    const lib = code('lib/your-holdings.ts')
    expect(lib).toContain('redeemFromVault(')
    expect(lib).not.toMatch(/FEE_PROXY|depositViaFeeProxy/)
  })
})
