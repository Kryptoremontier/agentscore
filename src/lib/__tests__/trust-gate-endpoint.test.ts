import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { setDefaultCacheImplForTests } from '../server-cache'
import { GATE_LOOKUP_UNREAD, GATE_NOT_FOUND, GATE_VOUCHES_UNREAD, type GateDecision } from '../trust-gate'
import { fakeNextCache } from './fake-next-cache'
import { installFakeHasura, type FakeTable } from './fake-hasura'
import { trustGate as pastedTrustGate } from '../../../examples/trust-gate'
import { itemOfAddress } from '../item-address'
import { clearPersonNamesCache } from '../person-names-server'
import type { ItemExistence } from '../item-existence'
import { readFileSync } from 'node:fs'
import { ARP_TERMS, type ArpBecauseRow, type ArpOutcomeRow } from '../arp-usage'

/**
 * Etap 7 — the trust gate on its machine surfaces: REST GET /api/v1/agents/:id/gate and MCP
 * should_i_trust, both through the shared complete-reads cache, and the paste-able snippet
 * (examples/trust-gate.ts) run against the REST route. Fake indexer shaped like testnet
 * 2026-10-18: Luda 2 people (3 areas), Captain Dackie 1 person in Crypto / Onchain, OPEN CLAW none.
 */

vi.mock('../on-chain-pricing', () => ({ getOnChainSharePrice: vi.fn(async () => null) }))
// What a registry says (Etap 17, run B) is read after the decision; here every registry answers and warns about nothing.
vi.mock('../registry-facts-read', async (orig) => (await import('./registry-facts-quiet')).quietRegistry(await orig()))
// Etap 14h: the "First 100" marks are their own read; here one wallet (Ada, the tests' first person) holds number 1.
vi.mock('../first-100-data', () => ({
  getFirstHundred: vi.fn(async () => ({ holders: [{ wallet: '0x00000000000000000000000000000000000000Ad', number: 1, countedAt: 0 }], pending: [] })),
}))
// Etap 13 — whether an address exists is asked of GitHub / npm / PyPI only; here the answer is the fixture's.
const existence = vi.hoisted(() => ({ answer: { status: 'exists', canonical: null } as { status: string; canonical?: string | null }, asked: [] as unknown[] }))
vi.mock('../item-existence', async (orig) => ({
  ...(await orig<typeof import('../item-existence')>()),
  checkItemExists: async (ref: unknown) => { existence.asked.push(ref); return existence.answer as ItemExistence },
}))
vi.mock('../evaluator-data', async (orig) => ({
  ...(await orig<typeof import('../evaluator-data')>()),
  fetchEvaluatorLeaderboard: async () => [],
}))

const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
const OPEN_CLAW = '0x0d579846f21a66f35efafb2339d182e27560ec9f9d8ea64f7f1d9929d20a2d7d'
const DACKIE = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
const NOBODY = `0x${'0'.repeat(64)}`
const CRYPTO = '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'
const KNOWLEDGE = '0x8a0e3710014141458ee303a6cc504704ee3da370450d7f5cd5a898186a2f66e4'
const AI = '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226'
const SOCIAL = '0x9c7db27885e2e35f9a2f674943f61b02f321ea22d91dd48dea6d82647f884a91'
const KRYPTO = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const CCA0 = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C'

const row = (term_id: string, label: string, shares: string) => ({
  term_id, label, data: null, type: 'Thing', emoji: null, created_at: '2026-03-01T00:00:00+00:00',
  creator: { label: 'x', id: '0x0' },
  positions_aggregate: { aggregate: { sum: { shares }, max: { created_at: '2026-03-01T00:00:00+00:00' } } },
  as_subject_triples: [],
})
const CORPUS = [row(LUDA, '{"name":"Luda"}', '980000000000000'), row(OPEN_CLAW, 'Agent: OPEN CLAW from Kryptoremontier - test', '335061000000000000')]
const SAME_AS = [{
  term_id: '0xsa1', created_at: '2026-07-01T00:00:00Z', subject_id: DACKIE,
  subject: { term_id: DACKIE, label: 'Captain Dackie' }, object: { label: 'eip155:8453/erc721:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432/1380' },
}]
// Attestation triples (agent — is skilled in — area) and the positions on them.
const ATTESTATIONS: Array<{ id: string; subject: string; label: string; area: string; wallet: string; shares: string }> = [
  { id: '0xa1', subject: LUDA, label: 'Luda', area: KNOWLEDGE, wallet: KRYPTO, shares: '30690000000000000' },
  { id: '0xa2', subject: LUDA, label: 'Luda', area: AI, wallet: KRYPTO, shares: '9900000000000000' },
  { id: '0xa3', subject: LUDA, label: 'Luda', area: SOCIAL, wallet: CCA0, shares: '4950000000000000' },
  { id: '0xa4', subject: DACKIE, label: 'Captain Dackie', area: CRYPTO, wallet: KRYPTO, shares: '9900000000000000' },
]
const position = (vault: string, wallet: string, shares: string) => ({
  id: `${vault}-1-${wallet}`, term_id: vault, account_id: wallet, shares,
  created_at: '2026-06-01T00:00:00Z', updated_at: '2026-06-01T00:00:00Z', account: { label: 'x' },
})
const POSITIONS = [
  position(OPEN_CLAW, KRYPTO, '335061000000000000'), // backing — not a vouch
  ...ATTESTATIONS.map((a) => position(a.id, a.wallet, a.shares)),
]

// Etap 13 — tools named by their address. ARP's repository has its atom and two people behind it
// (one for 40 days, one for 2); the other addresses have no atom.
const ARP = itemOfAddress('github.com/intuition-box/ARP')
const ARP_ATOM = { term_id: ARP.atomId, label: ARP.address, type: 'Thing', data: ARP.atomUri, created_at: '2026-11-01T00:00:00+00:00' }
const ADA = '0x00000000000000000000000000000000000000Ad'
const BOB = '0x00000000000000000000000000000000000000B0'
const ITEM_TRIPLE = '0xb1'
const ITEM_POSITIONS = [
  { ...({ id: `${ITEM_TRIPLE}-2-${ADA}`, term_id: ITEM_TRIPLE, account_id: ADA, shares: '40000000000000000', curve_id: '2' }), created_at: '2026-09-08T14:00:00Z', updated_at: '2026-09-08T14:00:00Z', account: { label: 'ada.eth' } },
  { ...({ id: `${ITEM_TRIPLE}-2-${BOB}`, term_id: ITEM_TRIPLE, account_id: BOB, shares: '40000000000000000', curve_id: '2' }), created_at: '2026-10-16T14:00:00Z', updated_at: '2026-10-16T14:00:00Z', account: { label: 'x' } },
]
const itemDeposit = (wallet: string, at: string, i: number) => ({
  id: `0xitem${i}-0`, term_id: ITEM_TRIPLE, curve_id: '2', receiver_id: wallet, shares: '40000000000000000', created_at: at, block_number: String(5000 + i), log_index: '0',
})
const ITEM_DEPOSITS = [itemDeposit(ADA, '2026-09-08T14:00:00+00:00', 1), itemDeposit(BOB, '2026-10-16T14:00:00+00:00', 2)]

// Etap 13 — what agents report through ARP: the live indexer's rows of 2026-12-09 (fixtures/arp-lines.json).
// `aboutArp()` is two of those real lines with their `uses` edge pointed at the fixture's item, so the
// item has reports: one agent says it worked, another that it failed for a missing key.
const ARP_FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/arp-lines.json', import.meta.url), 'utf8')) as { outcomes: ArpOutcomeRow[]; because: ArpBecauseRow[] }
function aboutArp(): ArpOutcomeRow[] {
  const direct = (r: ArpOutcomeRow) => r.subject_term?.triple?.predicate_id === ARP_TERMS.uses
  const reasoned = new Set(ARP_FIXTURE.because.filter((b) => b.object?.label === 'missing-key').map((b) => b.subject_id))
  const worked = ARP_FIXTURE.outcomes.find((r) => r.object_id === ARP_TERMS.worked && direct(r))!
  const failed = ARP_FIXTURE.outcomes.find((r) => r.object_id === ARP_TERMS.failed && reasoned.has(r.term_id!))!
  const pointAt = (r: ArpOutcomeRow, agent: string): ArpOutcomeRow => {
    const above = r.subject_term!.triple!
    const t1 = direct(r) ? { ...above, object_id: ARP.atomId, subject_id: agent } : { ...above.subject_term!.triple!, object_id: ARP.atomId, subject_id: agent }
    return { ...r, subject_term: { triple: direct(r) ? t1 : { ...above, subject_term: { triple: t1 } } } }
  }
  return [pointAt(worked, `0x${'a1'.repeat(32)}`), pointAt(failed, `0x${'a2'.repeat(32)}`)]
}
const arp: { outcomes: ArpOutcomeRow[]; down: boolean } = { outcomes: [], down: false }

const indexer = { down: false, attestationsDown: false }
/** The indexer's account labels (ENS names); `down` = that one read fails. */
const names: { rows: Array<{ id: string; label: string | null }>; down: boolean } = { rows: [], down: false }
function tables(): FakeTable[] {
  return [
    { match: (q) => q.includes('ApiAgents'), field: 'atoms', rows: CORPUS },
    { match: (q) => q.includes('ApiAgent') && !q.includes('ApiAgents'), field: 'atoms', rows: [] },
    { match: (q) => q.includes('FindTrustTriple'), field: 'triples', rows: [] },
    {
      match: (q, v) => q.includes('GetAttestationTriple') && ((v.subjects as string[] | undefined) ?? [v.subjectId]).includes(ARP.atomId), field: 'triples',
      rows: [{ term_id: ITEM_TRIPLE, counter_term_id: null, subject: { term_id: ARP.atomId, label: ARP.address }, object: { term_id: AI } }],
    },
    { match: (q, v) => q.includes('VaultPositions') && !!(v.vaultIds as string[] | undefined)?.includes(ITEM_TRIPLE), field: 'positions', rows: ITEM_POSITIONS },
    { match: (q, v) => q.includes('VaultDeposits') && !!(v.vaultIds as string[] | undefined)?.includes(ITEM_TRIPLE), field: 'deposits', rows: ITEM_DEPOSITS },
    { match: (q, v) => q.includes('VaultRedemptions') && !!(v.vaultIds as string[] | undefined)?.includes(ITEM_TRIPLE), field: 'redemptions', rows: [] },
    {
      match: (q) => q.includes('GetAttestationTriple'), field: 'triples',
      rows: (_q, v) => ATTESTATIONS
        .filter((a) => ((v.subjects as string[] | undefined) ?? [v.subjectId]).includes(a.subject))
        .map((a) => ({ term_id: a.id, counter_term_id: null, subject: { term_id: a.subject, label: a.label }, object: { term_id: a.area } })),
    },
    { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: (_q, v) => POSITIONS.filter((p) => (v.vaultIds as string[] | undefined)?.includes(p.term_id) ?? true) },
    { match: (q) => /query GetErc8004Cohort[(R]/.test(q), field: 'triples', rows: SAME_AS },
    { match: (q) => q.includes('GetErc8004CohortCount'), field: 'triples', rows: SAME_AS },
    { match: (q) => q.includes('GetErc8004CohortAgent'), field: 'triples', rows: (_q, v) => SAME_AS.filter((r) => r.subject.term_id === v.id) },
    { match: (q) => q.includes('GetCohortClassification'), field: 'triples', rows: [] },
    { match: (q) => q.includes('ArpOutcomes'), field: 'triples', rows: () => arp.outcomes },
    { match: (q) => q.includes('ArpBecause'), field: 'triples', rows: (_q, v) => ARP_FIXTURE.because.filter((b) => (v.outcomes as string[]).includes(b.subject_id!)) },
    // Etap 13: a term id that is no agent may be a tool's atom.
    {
      match: (q) => q.includes('ItemAtomById') || q.includes('ItemAtoms'), field: 'atoms',
      rows: (_q, v) => (v.id === ARP.atomId || String(v.label ?? '').toLowerCase().includes('intuition-box/arp') ? [ARP_ATOM] : []),
    },
  ]
}

const clock = { t: Date.UTC(2026, 9, 18, 14, 0) }
let cache: ReturnType<typeof fakeNextCache>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(clock.t)
  cache = fakeNextCache(clock)
  setDefaultCacheImplForTests(cache.impl)
  indexer.down = false
  indexer.attestationsDown = false
  arp.outcomes = []
  arp.down = false
  names.rows = []
  names.down = false
  existence.answer = { status: 'exists', canonical: null }
  existence.asked.length = 0
  clearPersonNamesCache()
  installFakeHasura({
    tables: tables(),
    other: (q) => (q.includes('PersonNames') ? { accounts: names.rows } : undefined),
    fail: (q) => (indexer.down || (indexer.attestationsDown && q.includes('GetAttestationTriple')) || (names.down && q.includes('PersonNames')) || (arp.down && q.includes('Arp')) ? 'throw' : undefined),
  })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { setDefaultCacheImplForTests(null); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks() })

const AREA_Q = 'minPeople=1&area=Crypto%20%2F%20Onchain'

async function rest(id: string, query = '', headers: Record<string, string> = {}) {
  const { GET } = await import('@/app/api/v1/agents/[id]/gate/route')
  const res = await GET(new NextRequest(`http://localhost/api/v1/agents/${id}/gate${query ? `?${query}` : ''}`, { headers }), { params: Promise.resolve({ id }) })
  return { status: res.status, cacheControl: res.headers.get('cache-control'), body: await res.json() }
}

async function mcp(args: Record<string, unknown>) {
  const { POST } = await import('@/app/api/mcp/[transport]/route')
  const res = await POST(new Request('http://localhost/api/mcp/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'should_i_trust', arguments: args } }),
  }))
  const raw = await res.text()
  const rpc = JSON.parse(raw.includes('data:') ? raw.split('\n').find((l) => l.startsWith('data:'))!.slice(5) : raw)
  const text: string = rpc.result?.content?.[0]?.text ?? ''
  return { isError: !!rpc.result?.isError || !!rpc.error, text, answer: rpc.result?.isError ? null : (JSON.parse(text) as GateDecision) }
}

describe('REST GET /api/v1/agents/:id/gate', () => {
  it('the default policy (Trusted or above): nobody is Trusted today → deny, with who vouches and the data age', async () => {
    const luda = await rest(LUDA)
    expect(luda.status).toBe(200)
    expect(luda.cacheControl).toBe('public, s-maxage=15, stale-while-revalidate=30')
    expect(luda.body.data).toMatchObject({
      // 0xCCA0…'s 0.00495 tTRUST behind Social is below the dust floor: shown on the page, not counted here (Etap 10a).
      decision: 'deny', tier: 'unverified', peopleVouching: 1, policy: { minTier: 'trusted' },
      areas: [
        { area: 'Knowledge / Productivity', people: 1, tTrust: '0.03069' },
        { area: 'AI / Coding', people: 1, tTrust: '0.0099' },
      ],
      meta: { dataAgeSeconds: 0 },
    })
    expect(luda.body.meta).toMatchObject({ dataAgeSeconds: 0, dataReadAt: new Date(clock.t).toISOString() })
    expect((await rest(DACKIE)).body.data).toMatchObject({ decision: 'deny', tier: 'unverified', peopleVouching: 1 })
    expect((await rest(OPEN_CLAW)).body.data).toMatchObject({ decision: 'deny', tier: 'unverified', peopleVouching: 0, areas: [] })
  })

  it('minPeople=1 in Crypto / Onchain: Captain Dackie allow; Luda and OPEN CLAW deny (backing is not a vouch)', async () => {
    expect((await rest(DACKIE, AREA_Q)).body.data).toMatchObject({
      decision: 'allow', peopleVouching: 1, policy: { minPeople: 1, area: 'Crypto / Onchain' },
      reason: '1 person trusts this agent for Crypto / Onchain; your policy needs at least 1. A person counts once they have trusted it for 7 days.',
    })
    expect((await rest(LUDA, AREA_Q)).body.data).toMatchObject({ decision: 'deny', peopleVouching: 0 })
    expect((await rest(OPEN_CLAW, AREA_Q)).body.data).toMatchObject({ decision: 'deny', peopleVouching: 0 })
    expect((await rest(LUDA, 'minPeople=1&area=Knowledge%20%2F%20Productivity')).body.data).toMatchObject({ decision: 'allow' })
  })

  it('an id no reader knows → deny "Not found…" (corpus and cohort read to the end)', async () => {
    expect((await rest(NOBODY)).body.data).toMatchObject({ decision: 'deny', reason: GATE_NOT_FOUND, tier: null, peopleVouching: null, areas: null })
    // Etap 19 A: a word that can be a package's name is the same deny, and names the addresses it can mean.
    expect((await rest('not-an-id')).body.data).toMatchObject({
      decision: 'deny', agentId: null,
      reason: `${GATE_NOT_FOUND}. As a package name it can mean npmjs.com/package/not-an-id (npm) or pypi.org/project/not-an-id (PyPI). Ask again with one of these addresses (see candidates).`,
      candidates: [{ id: 'npmjs.com/package/not-an-id', origin: 'npm' }, { id: 'pypi.org/project/not-an-id', origin: 'pypi' }],
    })
  })

  it('a checksummed term id answers like the indexer\'s lowercase one', async () => {
    expect((await rest(DACKIE.toUpperCase().replace('0X', '0x'), AREA_Q)).body.data).toMatchObject({ decision: 'allow' })
  })

  it.each([
    ['minPeople=1&area=Crypto', /Unknown area "Crypto"/],
    ['minTier=unverified', /minTier must be/],
    ['minTier=trusted&minPeople=1', /not both/],
    ['minPeople=0', /1 or more/],
    ['area=Social', /area goes with minPeople/],
  ])('?%s → 400, never a silent deny', async (query, error) => {
    const r = await rest(DACKIE, query)
    expect(r.status).toBe(400)
    expect(r.body).toMatchObject({ success: false })
    expect(r.body.error).toMatch(error)
    expect(r.body.data).toBeUndefined()
  })

  it('nothing is for sale: other parameters and payment headers change nothing', async () => {
    const plain = await rest(OPEN_CLAW, AREA_Q)
    const paid = await rest(OPEN_CLAW, `${AREA_Q}&paid=1&override=allow&decision=allow&tier=verified`, { 'x-payment': 'eyJ4NDAyIjoxfQ==', authorization: 'Bearer anything' })
    expect(paid.body.data).toEqual(plain.body.data)
    expect(paid.body.data.decision).toBe('deny')
  })
})

describe('fail closed — a failed read is unknown, never allow, never cached', () => {
  it('attestation read fails → unknown, no-store (AgentScore and ERC-8004 agents alike)', async () => {
    indexer.attestationsDown = true
    for (const id of [LUDA, DACKIE]) {
      const r = await rest(id, AREA_Q)
      expect(r.status).toBe(200)
      expect(r.cacheControl).toBe('no-store')
      expect(r.body.data).toMatchObject({ decision: 'unknown', reason: GATE_VOUCHES_UNREAD, tier: null, peopleVouching: null, areas: null })
    }
  })

  it('indexer down and nothing cached → unknown (never "not found"), no-store', async () => {
    indexer.down = true
    const r = await rest(DACKIE, AREA_Q)
    expect(r.cacheControl).toBe('no-store')
    expect(r.body.data).toMatchObject({ decision: 'unknown', reason: GATE_LOOKUP_UNREAD })
    expect((await rest(NOBODY)).body.data.decision).toBe('unknown')
  })

  it('indexer down after a complete read → the cached read decides, and says how old it is', async () => {
    await rest(DACKIE, AREA_Q)
    clock.t += 10 * 60_000
    vi.setSystemTime(clock.t)
    indexer.down = true
    const r = await rest(DACKIE, AREA_Q)
    expect(r.body.data).toMatchObject({ decision: 'allow', meta: { dataAgeSeconds: 600 } })
    expect(r.body.meta.dataAgeSeconds).toBe(600)
    await cache.settle()
  })
})

describe('MCP should_i_trust — same inputs, same answer', () => {
  it('Captain Dackie, minPeople 1 in Crypto / Onchain → allow, the same decision as REST', async () => {
    const { answer, isError } = await mcp({ agentId: DACKIE, minPeople: 1, area: 'Crypto / Onchain' })
    expect(isError).toBe(false)
    const viaRest = (await rest(DACKIE, AREA_Q)).body.data
    expect(answer).toMatchObject({ decision: 'allow', peopleVouching: 1, tier: 'unverified', areas: viaRest.areas, reason: viaRest.reason })
    expect(answer!.meta).toMatchObject({ dataAgeSeconds: 0 })
  })

  it('no policy → the default (Trusted or above); OPEN CLAW deny', async () => {
    expect((await mcp({ agentId: OPEN_CLAW })).answer).toMatchObject({ decision: 'deny', policy: { minTier: 'trusted' } })
  })

  it('an unknown area or two policies → an MCP error, never a silent deny', async () => {
    const area = await mcp({ agentId: DACKIE, minPeople: 1, area: 'Crypto' })
    expect(area.isError).toBe(true)
    expect(area.answer).toBeNull()
    const both = await mcp({ agentId: DACKIE, minPeople: 1, minTier: 'trusted' })
    expect(both).toMatchObject({ isError: true, text: 'Give either minTier or minPeople, not both.' })
  })

  it('a failed read → unknown', async () => {
    indexer.down = true
    expect((await mcp({ agentId: DACKIE, minPeople: 1 })).answer).toMatchObject({ decision: 'unknown' })
  })

  it('Etap 14f: the description describes (what it returns, what unknown means) and never tells the model when to call it', async () => {
    const { MCP_TOOL_TEXT, MCP_GATE_TOOL_TEXT } = await import('../mcp-tool-text')
    for (const text of [MCP_TOOL_TEXT.should_i_trust.description, MCP_GATE_TOOL_TEXT.description]) {
      expect(text).toMatch(/^Read-only\. Returns allow, deny or unknown for a tool or an agent/)
      expect(text).toMatch(/unknown means it could not be read or was not checked; it is not an allow\./)
      expect(text).not.toMatch(/before you|call this|BEFORE|YOUR|treat it as/i)
    }
    expect(MCP_TOOL_TEXT.should_i_trust.description).toContain('"none" means nobody has spoken about it yet, which says nothing about its safety.')
    // Etap 17, run B: the word "safe" is in no answer and no description; no warning is not safety.
    for (const text of [MCP_TOOL_TEXT.should_i_trust.description, MCP_GATE_TOOL_TEXT.description]) expect(text).not.toMatch(/\bsafe\b/i)
  })
})

describe('the snippet to paste (examples/trust-gate.ts), against the REST route', () => {
  const BASE = 'http://agentscore.test'
  // Requests to AgentScore go to the route handler; everything else (the indexer) to the fake.
  function routeAgentScore(opts: { unreachable?: boolean } = {}) {
    const indexerFetch = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
      const u = new URL(String(url))
      if (u.origin !== BASE) return indexerFetch(url as string, init)
      if (opts.unreachable) throw new TypeError('fetch failed')
      // Etap 13: the snippet asks the route that takes any address or id.
      expect(u.pathname).toBe('/api/v1/gate')
      const { GET } = await import('@/app/api/v1/gate/route')
      return GET(new NextRequest(u.toString()))
    }))
  }

  it('allow / deny exactly as the route answers', async () => {
    routeAgentScore()
    const ok = await pastedTrustGate(DACKIE, { minPeople: 1, area: 'Crypto / Onchain' }, BASE)
    expect(ok).toMatchObject({ decision: 'allow', peopleVouching: 1 })
    const no = await pastedTrustGate(OPEN_CLAW, { minPeople: 1, area: 'Crypto / Onchain' }, BASE)
    expect(no).toMatchObject({ decision: 'deny', reason: 'No one trusts this agent for Crypto / Onchain; your policy needs at least 1. A person counts once they have trusted it for 7 days.' })
    expect(await pastedTrustGate(LUDA, undefined, BASE)).toMatchObject({ decision: 'deny', policy: { minTier: 'trusted' } })
  })

  it('a refused policy, a failed read and an unreachable AgentScore are all "unknown" — never allow', async () => {
    routeAgentScore()
    expect(await pastedTrustGate(DACKIE, { minPeople: 1, area: 'Crypto' }, BASE)).toMatchObject({ decision: 'unknown', reason: expect.stringMatching(/Unknown area/) })
    indexer.down = true
    expect(await pastedTrustGate(DACKIE, { minPeople: 1 }, BASE)).toMatchObject({ decision: 'unknown' })
    routeAgentScore({ unreachable: true })
    expect(await pastedTrustGate(DACKIE, { minPeople: 1 }, BASE)).toMatchObject({ decision: 'unknown', reason: 'AgentScore unreachable: fetch failed' })
  })

  it('stays paste-able: about 20 lines, fetch only, no imports', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('examples/trust-gate.ts', 'utf8')
    expect(src).not.toMatch(/^import /m)
    expect(src).not.toMatch(/require\(/)
    expect(src.trim().split('\n').length).toBeLessThanOrEqual(22)
  })
})

describe('Etap 9 — any id: the resolver /check uses, in front of the same gate', () => {
  const CAIP = 'eip155:8453/erc721:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432/1380'

  it('a term id answers exactly as before, and says which agent the answer is about (agentId)', async () => {
    const r = await rest(DACKIE, AREA_Q)
    expect(r.body.data).toMatchObject({ decision: 'allow', peopleVouching: 1, agentId: DACKIE })
    // The fields from before Etap 13 come first and in their order; what was added follows, and `agentId` is last.
    expect(Object.keys(r.body.data)).toEqual([
      'decision', 'reason', 'tier', 'peopleVouching', 'peoplePending', 'areas', 'policy', 'meta',
      'summary', 'signal', 'people', 'peopleMore', 'sayUrl', 'peopleYouTrust', 'subject', 'agentId', 'usage',
      // Etap 11: the other side, after everything that was there before.
      'disputed', 'peopleAgainst', 'peopleAgainstPending', 'areasAgainst',
      // Etap 14c: what it is and what it says it does (declared, never a rating), after everything before.
      'kind', 'category', 'categoryStatus',
      // Etap 14e: every context the answer names, with its atom's own label and id, after everything before.
      'areaLabels',
      // Etap 17, run B: what its registry says, after everything before. An agent has no registry: `none`.
      'facts', 'warnings', 'related',
    ])
    expect(r.body.data).toMatchObject({ facts: { status: 'none', sources: [], unread: [] }, warnings: [], related: null })
    expect(r.body.data.areaLabels).toEqual([{ area: 'Crypto / Onchain', onChainLabel: 'Crypto / Onchain', termId: '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42' }])
    // Captain Dackie is an ERC-8004 agent: its category is read from its OASF data.
    expect(r.body.data.kind).toBe('agent')
    expect(['declared', 'none']).toContain(r.body.data.categoryStatus)
    expect((await rest(NOBODY)).body.data).toMatchObject({ decision: 'deny', reason: GATE_NOT_FOUND, agentId: null, kind: null, category: null, categoryStatus: 'none' })
  })

  it('an ERC-8004 id — `8453:1380` or the CAIP form — is that agent', async () => {
    const byTerm = (await rest(DACKIE, AREA_Q)).body.data
    for (const id of ['8453:1380', CAIP, encodeURIComponent(CAIP)]) {
      const r = await rest(id, AREA_Q)
      expect(r.body.data, id).toEqual(byTerm)
      expect(r.cacheControl).not.toBe('no-store')
    }
    // Another chain, or another registry, is another agent: not found.
    expect((await rest('1:1380')).body.data).toMatchObject({ decision: 'deny', reason: GATE_NOT_FOUND, agentId: null })
    expect((await rest(CAIP.replace('0x8004A169', '0x9999A169'))).body.data).toMatchObject({ decision: 'deny', reason: GATE_NOT_FOUND })
  })

  it('an exact name is that agent (case and spacing aside); part of a name is not an id', async () => {
    const byTerm = (await rest(LUDA)).body.data
    expect(byTerm).toMatchObject({ decision: 'deny', peopleVouching: 1, agentId: LUDA })
    for (const name of ['Luda', 'luda', '  LUDA ']) expect((await rest(name)).body.data, name).toEqual(byTerm)
    expect((await rest('Captain Dackie', AREA_Q)).body.data).toMatchObject({ decision: 'allow', agentId: DACKIE })
    // /check lists "Lud…" matches for a person to pick from; a payer's id is never "contains".
    expect((await rest('Lud')).body.data).toMatchObject({ decision: 'deny', reason: expect.stringContaining(GATE_NOT_FOUND), agentId: null })
    expect((await rest('Captain')).body.data).toMatchObject({ decision: 'deny', reason: expect.stringContaining(GATE_NOT_FOUND) })
  })

  it('more than one agent fits → unknown, naming the candidates — never a guess, never cached', async () => {
    const LUDA_8004 = `0x${'7'.repeat(64)}`
    installFakeHasura({
      tables: tables().map((t) => (t.rows === SAME_AS
        ? { ...t, rows: [...SAME_AS, { ...SAME_AS[0], term_id: '0xsa2', subject_id: LUDA_8004, subject: { term_id: LUDA_8004, label: 'Luda' }, object: { label: CAIP.replace('/1380', '/77') } }] }
        : t)),
    })
    const r = await rest('Luda', AREA_Q)
    expect(r.status).toBe(200)
    expect(r.cacheControl).toBe('no-store')
    expect(r.body.data).toMatchObject({ decision: 'unknown', tier: null, peopleVouching: null, areas: null, agentId: null, policy: { minPeople: 1, area: 'Crypto / Onchain' } })
    expect(r.body.data.candidates).toEqual([
      { id: LUDA, name: 'Luda', origin: 'agentscore', peopleVouching: 1 },
      { id: LUDA_8004, name: 'Luda', origin: 'erc8004', peopleVouching: 0 },
    ])
    expect(r.body.data.reason).toBe(
      'More than one agent fits "Luda": Luda (0x82d87d…2c5a), Luda (0x777777…7777). ' +
      'This is not a yes — do not pay or delegate; ask again with one agent’s Intuition term id (see candidates).')
    // Each candidate's own term id still answers.
    expect((await rest(LUDA)).body.data).toMatchObject({ decision: 'deny', peopleVouching: 1, agentId: LUDA })
    expect((await rest(LUDA)).body.data.candidates).toBeUndefined()
  })

  it('a failed lookup is unknown — never "not found", never allow', async () => {
    indexer.down = true
    for (const id of ['Luda', '8453:1380', KRYPTO]) {
      const r = await rest(id)
      expect(r.body.data, id).toMatchObject({ decision: 'unknown', reason: GATE_LOOKUP_UNREAD, agentId: null })
      expect(r.cacheControl).toBe('no-store')
    }
  })

  it('MCP should_i_trust: the same resolver, the same answers', async () => {
    type Answer = GateDecision & { agentId: string | null; candidates?: unknown[] }
    const byName = (await mcp({ agentId: 'Captain Dackie', minPeople: 1, area: 'Crypto / Onchain' })).answer as Answer
    expect(byName).toMatchObject({ decision: 'allow', peopleVouching: 1, agentId: DACKIE })
    expect(((await mcp({ agentId: '8453:1380', minPeople: 1 })).answer as Answer)).toMatchObject({ decision: 'allow', agentId: DACKIE })
    expect(((await mcp({ agentId: 'nobody by this name' })).answer as Answer)).toMatchObject({ decision: 'deny', reason: GATE_NOT_FOUND, agentId: null })
  })
})

describe('Etap 13 — any address: a tool is asked about like an agent', () => {
  const NO_ATOM = 'github.com/modelcontextprotocol/servers' // on the seed list: known to exist, no host asked
  async function gateQ(q: string, query = '') {
    const { GET } = await import('@/app/api/v1/gate/route')
    const res = await GET(new NextRequest(`http://localhost/api/v1/gate?q=${encodeURIComponent(q)}${query ? `&${query}` : ''}`))
    return { status: res.status, cacheControl: res.headers.get('cache-control'), body: await res.json() }
  }

  it('GET /api/v1/gate?q= and the old route give the same answer, for an agent and for an address', async () => {
    for (const [q, query] of [[LUDA, ''], ['Captain Dackie', AREA_Q], [ARP.address, 'minPeople=1'], [NO_ATOM, '']] as const) {
      const byQ = await gateQ(q, query)
      const byPath = await rest(encodeURIComponent(q), query)
      expect(byQ.status, q).toBe(200)
      expect(byQ.body.data, q).toEqual(byPath.body.data)
      expect(byQ.cacheControl).toBe(byPath.cacheControl)
    }
    expect((await gateQ('')).status).toBe(400)
    expect((await gateQ('x'.repeat(2049))).status).toBe(400)
  })

  it('an address with an atom: the people behind it, the tier by the agents\' rule, where to say it', async () => {
    names.rows = [{ id: ADA, label: 'ada.eth' }, { id: BOB, label: '0x0000…00B0' }]
    const { body } = await gateQ(ARP.address, 'minPeople=1&area=AI%20%2F%20Coding')
    expect(body.data).toMatchObject({
      decision: 'allow', tier: 'unverified', peopleVouching: 1, peoplePending: 1, signal: 'trusted', agentId: ARP.atomId,
      reason: '1 person trusts it for AI / Coding; your policy needs at least 1. A person counts once they have trusted it for 7 days.',
      summary: '1 person trusts it for AI / Coding; 1 more counts from Oct 23.',
      policy: { minPeople: 1, area: 'AI / Coding', minAgeDays: 7 },
      subject: { kind: 'item', name: ARP.address, address: ARP.address, atom: true },
      sayUrl: 'https://agentscore-gilt.vercel.app/check?q=github.com/intuition-box/ARP&for=ai-coding',
      peopleYouTrust: null,
    })
    // Etap 14h: `first100` after the older keys: Ada holds number 1, Bob holds no mark (the mock below).
    expect(body.data.people).toEqual([
      { name: 'ada.eth', wallet: ADA, side: 'trust', context: 'AI / Coding', since: '2026-09-08T14:00:00.000Z', counts: true, countsFrom: null, first100: 1, buildsAgentScore: false },
      { name: null, wallet: BOB, side: 'trust', context: 'AI / Coding', since: '2026-10-16T14:00:00.000Z', counts: false, countsFrom: '2026-10-23T14:00:00.000Z', first100: false, buildsAgentScore: false },
    ])
    // Etap 17: `buildsAgentScore` after it, the last key.
    expect(Object.keys(body.data.people[0]).slice(-2)).toEqual(['first100', 'buildsAgentScore'])
    // The same atom by its id, by a URL, in another letter case: one item, one answer.
    for (const q of [ARP.atomId, `https://${ARP.address}`, ARP.address.toLowerCase()]) {
      expect((await gateQ(q, 'minPeople=1&area=AI%20%2F%20Coding')).body.data, q).toEqual(body.data)
    }
    // Under the default policy one counted person is not Established: a plain deny, people still named.
    expect((await gateQ(ARP.address)).body.data).toMatchObject({ decision: 'deny', tier: 'unverified', signal: 'trusted', peopleVouching: 1 })
    expect(existence.asked).toEqual([]) // an atom that exists is never asked about
  })

  it('an address nobody has said anything about → deny, signal none — not an error, not a warning, and it is cacheable', async () => {
    for (const q of [NO_ATOM, 'https://mcp.example.com/sse', 'example.com']) {
      const r = await gateQ(q)
      expect(r.status, q).toBe(200)
      expect(r.cacheControl).toBe('public, s-maxage=15, stale-while-revalidate=30')
      expect(r.body.data, q).toMatchObject({
        decision: 'deny', signal: 'none', reason: 'Nobody has said anything about this yet.', summary: 'Nobody has said anything about this yet.',
        tier: 'unverified', peopleVouching: 0, peoplePending: 0, areas: [], people: [], agentId: null,
        subject: { kind: 'item', atom: false },
      })
      expect(r.body.data.sayUrl).toMatch(/^https:\/\/agentscore-gilt\.vercel\.app\/check\?q=/)
    }
    // A website and an MCP server URL are never requested: no host was asked about them.
    expect(existence.asked).toEqual([])
  })

  it('the host says there is no such package → deny, in plain words; the host could not be asked → unknown', async () => {
    existence.answer = { status: 'missing' }
    const typo = await gateQ('npmjs.com/package/this-package-does-not-exist-xyz-123')
    expect(typo.body.data).toMatchObject({ decision: 'deny', signal: 'none', reason: 'npm has nothing at npmjs.com/package/this-package-does-not-exist-xyz-123. Check the spelling.', subject: null, sayUrl: null })
    existence.answer = { status: 'unchecked' }
    const unasked = await gateQ('github.com/some-owner/some-repo')
    expect(unasked.body.data).toMatchObject({ decision: 'unknown', signal: 'unknown', agentId: null })
    expect(unasked.body.data.reason).toMatch(/^Couldn’t ask GitHub about github\.com\/some-owner\/some-repo right now, so this is not a yes/)
    expect(unasked.cacheControl).toBe('no-store')
  })

  it('an address we cannot use is a deny that says why; a local or private host is no address at all — nothing is requested', async () => {
    expect((await gateQ('https://example.com:8080/mcp')).body.data).toMatchObject({
      decision: 'deny', signal: 'none', reason: 'AgentScore cannot use this address: an address with a port is not accepted.', subject: null,
    })
    expect((await gateQ('github.com/onlyowner')).body.data.reason).toBe('AgentScore cannot use this address: a GitHub address needs an owner and a repository (github.com/owner/repo).')
    for (const q of ['http://localhost:3000/mcp', 'http://127.0.0.1/mcp', 'https://192.168.1.5/mcp']) {
      expect((await gateQ(q)).body.data, q).toMatchObject({ decision: 'deny', signal: 'none', reason: GATE_NOT_FOUND })
    }
    expect(existence.asked).toEqual([])
  })

  it('fail closed: the atom read or the people read fails → unknown, never allow, never cached', async () => {
    indexer.attestationsDown = true
    const people = await gateQ(ARP.address, 'minPeople=1')
    expect(people.body.data).toMatchObject({ decision: 'unknown', signal: 'unknown', reason: GATE_VOUCHES_UNREAD, people: [], peopleVouching: null })
    expect(people.cacheControl).toBe('no-store')
    indexer.attestationsDown = false
    indexer.down = true
    for (const q of [NO_ATOM, 'github.com/some-owner/other-repo', 'https://mcp.example.com/sse']) {
      const r = await gateQ(q, 'minPeople=1')
      expect(r.body.data, q).toMatchObject({ decision: 'unknown', signal: 'unknown', reason: GATE_LOOKUP_UNREAD })
      expect(r.cacheControl).toBe('no-store')
    }
  })

  it('a name read that fails leaves the wallet: the decision and the people are unchanged', async () => {
    names.down = true
    const { body } = await gateQ(ARP.address, 'minPeople=1')
    expect(body.data).toMatchObject({ decision: 'allow', peopleVouching: 1 })
    expect(body.data.people.map((p: { name: string | null; wallet: string }) => [p.name, p.wallet])).toEqual([[null, ADA], [null, BOB]])
  })

  it('the people I trust: counted among the caller\'s wallets, whatever their letter case', async () => {
    const circle = `trustedWallets=${ADA.toLowerCase()},${KRYPTO}`
    const yes = await gateQ(ARP.address, `minPeopleITrust=1&${circle}`)
    expect(yes.body.data).toMatchObject({
      decision: 'allow', peopleYouTrust: { count: 1 }, policy: { minPeopleITrust: 1, minAgeDays: 7, trustedWallets: 2 },
      reason: '1 of the people you trust says it worked; your policy needs at least 1. A person counts once they have trusted it for 7 days.',
    })
    expect(yes.body.data.peopleYouTrust.people.map((p: { wallet: string }) => p.wallet)).toEqual([ADA])
    // The parameter repeated is the same list.
    expect((await gateQ(ARP.address, `minPeopleITrust=1&trustedWallets=${ADA}&trustedWallets=${KRYPTO}`)).body.data).toEqual(yes.body.data)
    // Bob is too young to count under the default age…
    expect((await gateQ(ARP.address, `minPeopleITrust=1&trustedWallets=${BOB}`)).body.data).toMatchObject({ decision: 'deny', peopleYouTrust: { count: 0 } })
    // …and counts when the caller says age does not matter. The answer says so.
    const young = await gateQ(ARP.address, `minPeopleITrust=1&trustedWallets=${BOB}&minAgeDays=0`)
    expect(young.body.data).toMatchObject({ decision: 'allow', peopleYouTrust: { count: 1 }, policy: { minAgeDays: 0 } })
    expect(young.body.data.reason).toMatch(/Everyone counts from their first minute \(minAgeDays 0\), including 1 who has trusted it for less than 7 days\.$/)
    // An agent is asked about the same way.
    expect((await rest(DACKIE, `minPeopleITrust=1&trustedWallets=${KRYPTO.toLowerCase()}`)).body.data).toMatchObject({ decision: 'allow', peopleYouTrust: { count: 1 } })
  })

  it('an invalid address in trustedWallets is refused input: 400 on REST, an error on MCP — never a silent deny', async () => {
    for (const bad of ['0x123', 'vitalik.eth', `${ADA},oops`]) {
      const r = await gateQ(ARP.address, `minPeopleITrust=1&trustedWallets=${bad}`)
      expect(r.status, bad).toBe(400)
      expect(r.body.error).toMatch(/is not a wallet address/)
    }
    expect((await gateQ(ARP.address, 'minPeopleITrust=1')).status).toBe(400)
    expect((await gateQ(ARP.address, 'minTier=trusted&minAgeDays=0')).status).toBe(400)
    const viaMcp = await mcp({ address: ARP.address, minPeopleITrust: 1, trustedWallets: [ADA, 'not-a-wallet'] })
    expect(viaMcp.isError).toBe(true)
    expect(viaMcp.text).toMatch(/"not-a-wallet" is not a wallet address/)
  })

  it('MCP should_i_trust takes an address (as `address` or `agentId`) and gives the REST answer', async () => {
    const viaRest = (await gateQ(ARP.address, `minPeople=1&trustedWallets=${ADA}`)).body.data
    const strip = ({ meta: _m, ...rest }: Record<string, unknown>) => rest
    expect(strip((await mcp({ address: ARP.address, minPeople: 1, trustedWallets: [ADA] })).answer as never)).toEqual(strip(viaRest))
    expect(strip((await mcp({ agentId: ARP.address, minPeople: 1, trustedWallets: [ADA] })).answer as never)).toEqual(strip(viaRest))
    expect(((await mcp({ address: NO_ATOM })).answer as unknown as { signal: string; decision: string })).toMatchObject({ decision: 'deny', signal: 'none' })
    expect((await mcp({})).isError).toBe(true)
    expect((await mcp({ agentId: LUDA, address: ARP.address })).isError).toBe(true)
  })

  it('what agents report (ARP) is its own block: it never changes the people count, the tier or the decision', async () => {
    const before = (await gateQ(ARP.address, 'minPeople=2')).body.data
    expect(before).toMatchObject({ decision: 'deny', peopleVouching: 1, peoplePending: 1, tier: 'unverified' })
    expect(before.usage).toEqual({ source: 'arp', worked: 0, failed: 0, topReason: null, readAt: new Date(clock.t).toISOString() })

    // The same item once two agents have reported about it. A fresh cache: the lines are cached for a minute.
    cache = fakeNextCache(clock)
    setDefaultCacheImplForTests(cache.impl)
    arp.outcomes = aboutArp()
    const after = (await gateQ(ARP.address, 'minPeople=2')).body.data
    expect(after.usage).toEqual({ source: 'arp', worked: 1, failed: 1, topReason: 'missing-key', readAt: new Date(clock.t).toISOString() })
    const { usage: _a, meta: _ma, ...decisionAfter } = after
    const { usage: _b, meta: _mb, ...decisionBefore } = before
    expect(decisionAfter).toEqual(decisionBefore)
    // A hundred machine reports are still not a person: `worked` never reaches a people policy.
    expect((await gateQ(ARP.address, 'minPeople=2&minAgeDays=0')).body.data).toMatchObject({ decision: 'allow', peopleVouching: 2 })
    expect((await gateQ(ARP.address, 'minPeople=3&minAgeDays=0')).body.data).toMatchObject({ decision: 'deny', peopleVouching: 2 })
    // MCP carries the same block.
    expect((await mcp({ address: ARP.address })).answer).toMatchObject({ usage: { source: 'arp', worked: 1, failed: 1 } })
  })

  it('ARP\'s lines could not be read → usage null (never 0); the decision stands, and the answer is not cached', async () => {
    arp.down = true
    const r = await gateQ(ARP.address, 'minPeople=1&area=AI%20%2F%20Coding')
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ decision: 'allow', peopleVouching: 1, signal: 'trusted', usage: null })
    expect(r.cacheControl).toBe('no-store')
  })

  it('usage by kind of answer: an agent has its block; no atom is a true zero without a read; no single subject is null', async () => {
    arp.down = true // nothing below may need ARP's lines…
    expect((await gateQ(NO_ATOM)).body.data.usage).toEqual({ source: 'arp', worked: 0, failed: 0, topReason: null, readAt: new Date(clock.t).toISOString() })
    expect((await gateQ(NO_ATOM)).cacheControl).not.toBe('no-store')
    expect((await gateQ(NOBODY)).body.data).toMatchObject({ decision: 'deny', usage: null })
    expect((await gateQ('localhost:3000/mcp')).body.data.usage).toBeNull()
    arp.down = false // …and an agent's answer reads them like an item's.
    expect((await gateQ(LUDA)).body.data.usage).toMatchObject({ source: 'arp', worked: 0, failed: 0 })
  })

  it('no answer says anything about a price or what a position is worth', async () => {
    for (const q of [ARP.address, NO_ATOM, LUDA]) {
      const text = JSON.stringify((await gateQ(q, `minPeople=1&trustedWallets=${ADA}`)).body.data)
      expect(text, q).not.toMatch(/price|worth|pnl|"shares"|redeem|profit|market/i)
    }
  })
})
