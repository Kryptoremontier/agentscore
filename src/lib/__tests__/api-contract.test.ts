/**
 * Etap 12 — the API contract: every field that existed before Etap 12 has the same name and the
 * same value. People became the headline by ADDITION only (`people`, `peoplePending`, `score.kind`,
 * `mostTrusted`, `topAgent.basis`); the order of `/api/v1/agents` changed by default, and
 * `?sort=backing` (or the old `?sort=score`) gives the old order back.
 *
 * `fixtures/api-contract-before-etap12.json` was written by THIS test on the code before Etap 12
 * (`WRITE_API_GOLDEN=1`, commit e566187): the same fixture, the same clock. The test walks every
 * leaf of it and compares the value in today's answer at the same path. Nothing in the file is
 * typed by hand.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { installFakeHasura, ITEM_TABLES } from './fake-hasura'
import { qualityCacheClear } from '../scoring/quality-cache'

vi.mock('../evaluator-data', () => ({
  fetchEvaluatorLeaderboard: vi.fn(async () => []),
  fetchStakerPositions: vi.fn(async () => []),
}))
vi.mock('../on-chain-pricing', () => ({ getOnChainSharePrice: vi.fn(async () => null) }))

const GOLDEN = join(__dirname, 'fixtures', 'api-contract-before-etap12.json')
const NOW = Date.parse('2026-12-09T12:00:00.000Z')

const WHALE = '0x0d579846f21a66f35efafb2339d182e27560ec9f9d8ea64f7f1d9929d20a2d7d' // big backing, nobody trusts it
const TWO = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'   // 2 people, 0.05 tTRUST
const SPLIT = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb' // 1 for, 2 against: Disputed
const QUIET = '0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31' // a little backing, nobody spoke
const CRYPTO = '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'
const W = (i: number) => `0x${String(i).padStart(40, '0')}`
const tt = (x: number) => String(BigInt(Math.round(x * 1e6)) * 10n ** 12n)

const atom = (term_id: string, label: string, shares: string, created: string) => ({
  term_id, label, data: null, type: 'Thing', emoji: null, created_at: created,
  creator: { label: 'x', id: '0x0' },
  positions_aggregate: { aggregate: { sum: { shares }, max: { created_at: created } } },
  as_subject_triples: [],
})
const ATOMS = [
  atom(QUIET, 'Agent: Quiet One', tt(2), '2026-01-04T00:00:00+00:00'),
  atom(SPLIT, 'Agent: Split Opinion', tt(0.5), '2026-01-03T00:00:00+00:00'),
  atom(TWO, 'Agent: Two Attesters', tt(0.001), '2026-01-02T00:00:00+00:00'),
  atom(WHALE, 'Agent: Whale Backed', tt(1000), '2026-01-01T00:00:00+00:00'),
]
const TRIPLES = [
  { term_id: '0xtriple-two', counter_term_id: '0xcounter-two', subject: { term_id: TWO, label: 'Two Attesters' }, object: { term_id: CRYPTO } },
  { term_id: '0xtriple-split', counter_term_id: '0xcounter-split', subject: { term_id: SPLIT, label: 'Split Opinion' }, object: { term_id: CRYPTO } },
]
const POSITIONS = [
  ...Array.from({ length: 50 }, (_, i) => ({ id: `${WHALE}-1-${W(i + 100)}`, term_id: WHALE, account_id: W(i + 100), shares: tt(20) })),
  ...Array.from({ length: 3 }, (_, i) => ({ id: `${QUIET}-1-${W(i + 200)}`, term_id: QUIET, account_id: W(i + 200), shares: tt(0.6) })),
  { id: `${SPLIT}-1-${W(300)}`, term_id: SPLIT, account_id: W(300), shares: tt(0.5) },
  { id: `0xtriple-two-1-${W(1)}`, term_id: '0xtriple-two', account_id: W(1), shares: tt(0.03) },
  { id: `0xtriple-two-1-${W(2)}`, term_id: '0xtriple-two', account_id: W(2), shares: tt(0.02) },
  { id: `0xtriple-split-1-${W(3)}`, term_id: '0xtriple-split', account_id: W(3), shares: tt(0.04) },
  { id: `0xcounter-split-1-${W(4)}`, term_id: '0xcounter-split', account_id: W(4), shares: tt(0.04) },
  { id: `0xcounter-split-1-${W(5)}`, term_id: '0xcounter-split', account_id: W(5), shares: tt(0.04) },
]

function fake() {
  return installFakeHasura({
    tables: [
      ...ITEM_TABLES,
      { match: (q) => q.includes('ApiAgent'), field: 'atoms', rows: (_q, v) => (typeof v.id === 'string' ? ATOMS.filter((a) => a.term_id === v.id) : ATOMS) },
      { match: (q) => q.includes('ApiSkillCount'), field: 'atoms', rows: [], count: 7 },
      { match: (q) => q.includes('GetAttestationTriple'), field: 'triples', rows: (_q, v) => (Array.isArray(v.subjects) ? TRIPLES.filter((t) => (v.subjects as string[]).includes(t.subject.term_id)) : TRIPLES) },
      { match: (q) => q.includes('ApiClaimCount'), field: 'triples', rows: [], count: 3 },
      { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: (_q, v) => POSITIONS.filter((p) => (v.vaultIds as string[]).includes(p.term_id)) },
      { match: (q) => q.includes('GetAgentAllTriples'), field: 'triples', rows: [] },
    ],
    other: (q) => (q.includes('signals') ? { signals: [] } : { triples: [], atoms: [] }),
  })
}

/** The answers the contract covers: REST /agents (list, both explicit old sorts), /agents/:id, /agents/:id/trust, /stats' platform part, MCP trust_query. */
async function answers() {
  const api = await import('../api-data')
  const list = await api.getAgentsWithScores({ sort: 'score', limit: 50 })
  const byStakers = await api.getAgentsWithScores({ sort: 'stakers', limit: 50 })
  const newest = await api.getAgentsWithScores({ sort: 'newest', limit: 50 })
  const detail = Object.fromEntries(await Promise.all([TWO, SPLIT, WHALE].map(async (id) => [id, await api.getAgentDetail(id)])))
  const breakdown = Object.fromEntries(await Promise.all([TWO, SPLIT, WHALE].map(async (id) => [id, await api.getAgentTrustBreakdown(id)])))
  const stats = await api.getPlatformStats()
  const query = await api.trustQuery({ sort: 'score', limit: 10 })
  return JSON.parse(JSON.stringify({ list, byStakers, newest, detail, breakdown, stats, query }))
}

/** Every leaf of `before`, by path (arrays by index). */
function leaves(v: unknown, path: string[] = [], out: Array<[string[], unknown]> = []): Array<[string[], unknown]> {
  if (v !== null && typeof v === 'object') {
    const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v as Record<string, unknown>)
    if (entries.length === 0) out.push([path, v])
    for (const [k, x] of entries) leaves(x, [...path, k], out)
  } else out.push([path, v])
  return out
}
const at = (v: unknown, path: string[]) => path.reduce<unknown>((o, k) => (o !== null && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), v)

beforeEach(() => {
  qualityCacheClear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('API contract: every pre-existing field keeps its name and value (Etap 12)', () => {
  it('the answers before Etap 12, leaf by leaf', async () => {
    fake()
    const now = await answers()
    if (process.env.WRITE_API_GOLDEN === '1') {
      writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`)
      return
    }
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
    const all = leaves(before)
    expect(all.length).toBeGreaterThan(200)
    const differ = all.filter(([path, value]) => JSON.stringify(at(now, path)) !== JSON.stringify(value)).map(([p, v]) => `${p.join('.')}: ${JSON.stringify(v)} → ${JSON.stringify(at(now, p))}`)
    expect(differ).toEqual([])
  })
})

describe('people are the headline (Etap 12, thesis §6 P4): additions only', () => {
  it('every agent object carries people / peoplePending per side, and score.kind "backing"', async () => {
    fake()
    const api = await import('../api-data')
    const { agents } = await api.getAgentsWithScores({ limit: 50 })
    const byId = new Map(agents.map((a) => [a.id, a]))
    expect(byId.get(TWO)).toMatchObject({ people: { for: 2, against: 0 }, peoplePending: { for: 0, against: 0 }, score: { kind: 'backing' } })
    expect(byId.get(SPLIT)).toMatchObject({ people: { for: 1, against: 2 }, disputed: true })
    expect(byId.get(WHALE)).toMatchObject({ people: { for: 0, against: 0 } }) // 50 wallets of backing: nobody
    expect((await api.getAgentDetail(TWO))?.people).toEqual({ for: 2, against: 0 })
    expect((await api.getAgentTrustBreakdown(SPLIT))).toMatchObject({ people: { for: 1, against: 2 }, peoplePending: { for: 0, against: 0 } })
    const q = await api.trustQuery({ limit: 10 })
    expect(q.results.find((r) => r.agentId === TWO)?.people).toEqual({ for: 2, against: 0 })
  })

  it('the default order is people (for, then against fewest first); sort=backing and sort=score are the old order', async () => {
    fake()
    const api = await import('../api-data')
    const people = (await api.getAgentsWithScores({ limit: 50 })).agents.map((a) => a.name)
    expect(people).toEqual(['Two Attesters', 'Split Opinion', 'Quiet One', 'Whale Backed'])
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8')).list.agents.map((a: { name: string }) => a.name)
    expect((await api.getAgentsWithScores({ sort: 'backing', limit: 50 })).agents.map((a) => a.name)).toEqual(before)
    expect((await api.getAgentsWithScores({ sort: 'score', limit: 50 })).agents.map((a) => a.name)).toEqual(before)
  })

  it('/stats: mostTrusted by people (the first of /api/v1/agents), topAgent kept with basis "backing"', async () => {
    fake()
    const api = await import('../api-data')
    const stats = await api.getPlatformStats()
    expect(stats.mostTrusted).toEqual({ id: TWO, name: 'Two Attesters', peopleFor: 2, peopleAgainst: 0, tier: 'trusted' })
    expect(stats.topAgent).toEqual({ name: 'Quiet One', trustScore: 100, basis: 'backing' })
    const first = (await api.getAgentsWithScores({ limit: 1 })).agents[0]
    expect(stats.mostTrusted?.id).toBe(first.id)
  })

  it('a failed attestation read: people null (unknown, never 0) and no mostTrusted', async () => {
    installFakeHasura({
      tables: [
        ...ITEM_TABLES,
        { match: (q) => q.includes('ApiAgent'), field: 'atoms', rows: ATOMS },
        { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: (_q, v) => POSITIONS.filter((p) => (v.vaultIds as string[]).includes(p.term_id)) },
      ],
      other: () => ({ triples: [], atoms: [] }),
      fail: (q) => (q.includes('GetAttestationTriple') ? 'throw' : undefined),
    })
    const api = await import('../api-data')
    const { agents } = await api.getAgentsWithScores({ limit: 50 })
    expect(agents.every((a) => a.people === null && a.peoplePending === null)).toBe(true)
    expect((await api.getPlatformStats()).mostTrusted).toBeNull()
  })
})

describe('the REST route: default people, ?sort=backing accepted', () => {
  it('GET /api/v1/agents answers in the people order; ?sort=backing in the old order; an unknown sort is a 400', async () => {
    fake()
    const { NextRequest } = await import('next/server')
    const { GET } = await import('@/app/api/v1/agents/route')
    const names = async (qs: string) => {
      const res = await GET(new NextRequest(`http://localhost/api/v1/agents${qs}`))
      return { status: res.status, body: await res.json() }
    }
    const people = await names('')
    expect(people.body.data.map((a: { name: string }) => a.name)[0]).toBe('Two Attesters')
    const backing = await names('?sort=backing')
    expect(backing.body.data.map((a: { name: string }) => a.name)[0]).toBe('Quiet One')
    expect((await names('?sort=money')).status).toBe(400)
  })
})
