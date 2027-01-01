/**
 * Etap 17, run B — a whole config in one call: POST /api/v1/gate/batch and MCP `should_i_trust`
 * with `addresses`. Up to 20 addresses under one policy, the same answer per address as the single
 * question gives, in the order asked. `denyOn` is the caller's own rule: a bad value is refused,
 * never a silent default. One call is counted, however many addresses it carries.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const trustGateFor = vi.hoisted(() => vi.fn())
const recordGateCall = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('../gate-any-id', () => ({ trustGateFor }))
vi.mock('../gate-labels', async () => ({
  ...(await vi.importActual<typeof import('../gate-labels')>('../gate-labels')),
  withGateLabels: async (a: unknown) => a,
}))
vi.mock('../gate-calls', async () => ({ ...(await vi.importActual<typeof import('../gate-calls')>('../gate-calls')), recordGateCall }))
// Every registry answers and warns about nothing, except the one this test marks as a placeholder.
const HOLD = 'npmjs.com/package/crossenv'
vi.mock('../registry-facts-read', async (orig) => {
  const quiet = (await import('./registry-facts-quiet')).quietRegistry(await orig())
  const { HOLD_WORDS, HOLD_MEANS } = await import('../registry-facts')
  return {
    ...quiet,
    factsOfAddress: async (address: string | null | undefined, ...rest: unknown[]) => {
      const view = await (quiet.factsOfAddress as (a: typeof address, ...r: unknown[]) => ReturnType<typeof quiet.factsOfAddress>)(address, ...rest)
      return address === 'npmjs.com/package/crossenv' ? { ...view, facts: { ...view.facts, securityHold: true }, warnings: [{ kind: 'hold' as const, text: `${HOLD_WORDS} ${HOLD_MEANS}` }] } : view
    },
  }
})

import { DENY_ON, DENY_ON_ERROR, SECURITY_HOLD_REASON, parseDenyOn } from '../gate-facts'
import { GATE_BATCH_MAX, parseGateAddresses } from '../gate-answer'
import { CONFIG_CHECK_MAX } from '../config-check'
import * as DOCS from '../gate-docs'

const answerFor = (id: string) => ({
  decision: 'allow', reason: `people trust ${id}`, policy: { minPeople: 1, minAgeDays: 7 }, signal: 'trusted', people: [],
  subject: { kind: 'item', name: id, address: id, atom: true }, agentId: null,
})

async function post(body: unknown) {
  const { POST } = await import('@/app/api/v1/gate/batch/route')
  const res = await POST(new NextRequest('http://localhost/api/v1/gate/batch', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json' } }))
  return { status: res.status, body: await res.json(), cacheControl: res.headers.get('cache-control') }
}
async function mcp(server: 'all' | 'gate', args: Record<string, unknown>) {
  const { POST } = server === 'all' ? await import('@/app/api/mcp/[transport]/route') : await import('@/app/api/mcp-gate/[transport]/route')
  const res = await POST(new Request(`http://localhost/api/${server === 'all' ? 'mcp' : 'mcp-gate'}/mcp`, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'should_i_trust', arguments: args } }),
  }))
  const raw = await res.text()
  const json = JSON.parse(raw.includes('data:') ? raw.split('\n').find((l) => l.startsWith('data:'))!.slice(5) : raw)
  const result = json.result as { isError?: boolean; content: { text: string }[] }
  return { isError: result.isError === true, text: result.content[0].text }
}

beforeEach(() => {
  trustGateFor.mockReset().mockImplementation(async (id: string) => answerFor(id))
  recordGateCall.mockClear()
})

describe('denyOn: the caller\'s own rule', () => {
  it('any of the three, comma-separated or repeated, in any letter case; stated back in the rule\'s own order', () => {
    expect([...DENY_ON]).toEqual(['deprecated', 'archived', 'advisory'])
    expect(parseDenyOn(null)).toEqual({ ok: true, denyOn: null })
    expect(parseDenyOn([])).toEqual({ ok: true, denyOn: null })
    expect(parseDenyOn('advisory,deprecated')).toEqual({ ok: true, denyOn: ['deprecated', 'advisory'] })
    expect(parseDenyOn(['Archived', ' deprecated '])).toEqual({ ok: true, denyOn: ['deprecated', 'archived'] })
    expect(parseDenyOn(['deprecated', 'deprecated'])).toEqual({ ok: true, denyOn: ['deprecated'] })
  })
  it('a bad value is refused with one sentence that names the three: never a silent default', () => {
    for (const bad of ['nonsense', 'deprecated,unloved', '', ',', ['archived', ''], 'all', 'hold']) expect(parseDenyOn(bad), JSON.stringify(bad)).toEqual({ ok: false, error: DENY_ON_ERROR })
    expect(DENY_ON_ERROR).toBe('denyOn must be one or more of deprecated, archived, advisory (comma-separated).')
  })
  it('GET /api/v1/gate: a bad denyOn is a 400 and nothing is asked', async () => {
    const { GET } = await import('@/app/api/v1/gate/route')
    const res = await GET(new NextRequest('http://localhost/api/v1/gate?q=npmjs.com/package/request&denyOn=nonsense'))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(DENY_ON_ERROR)
    expect(trustGateFor).not.toHaveBeenCalled()
    const ok = await GET(new NextRequest('http://localhost/api/v1/gate?q=npmjs.com/package/request&minPeople=1&denyOn=deprecated&denyOn=advisory'))
    expect((await ok.json()).data.policy).toEqual({ minPeople: 1, minAgeDays: 7, denyOn: ['deprecated', 'advisory'] })
  })
})

describe('POST /api/v1/gate/batch', () => {
  it('the same answer per address, in the order asked, under the one policy', async () => {
    const addresses = ['npmjs.com/package/@playwright/mcp', HOLD, 'github.com/owner/repo', 'mcp.linear.app']
    const r = await post({ addresses, minPeople: 1, minAgeDays: 0, denyOn: ['deprecated'] })
    expect(r.status).toBe(200)
    expect(r.body.data.results.map((x: { address: string }) => x.address)).toEqual(addresses)
    // One policy for all: the gate is asked with it once per address.
    expect(trustGateFor.mock.calls.map((c) => c[0]).sort()).toEqual([...addresses].sort())
    for (const c of trustGateFor.mock.calls) expect(c[1]).toEqual({ minPeople: 1, minAgeDays: 0 })
    const byAddress = Object.fromEntries(r.body.data.results.map((x: { address: string; answer: Record<string, unknown> }) => [x.address, x.answer]))
    // Each answer is the single question's answer: the people's decision, then what its registry says.
    const { GET } = await import('@/app/api/v1/gate/route')
    for (const address of addresses) {
      const single = (await (await GET(new NextRequest(`http://localhost/api/v1/gate?q=${encodeURIComponent(address)}&minPeople=1&minAgeDays=0&denyOn=deprecated`))).json()).data
      expect(byAddress[address], address).toEqual(single)
    }
    expect(byAddress[HOLD]).toMatchObject({ decision: 'deny', reason: SECURITY_HOLD_REASON })
    expect(byAddress['github.com/owner/repo']).toMatchObject({ decision: 'allow', facts: { status: 'read' }, warnings: [] })
    expect(byAddress['mcp.linear.app']).toMatchObject({ decision: 'allow', facts: { status: 'none' } })
    expect(r.body.meta).toMatchObject({ dataAgeSeconds: expect.any(Number) })
    expect(r.cacheControl).toBe('no-store')
  })
  it('one call is counted, however many addresses it carries', async () => {
    await post({ addresses: ['github.com/a/b', 'github.com/c/d', 'github.com/e/f'] })
    expect(recordGateCall).toHaveBeenCalledTimes(1)
  })
  it(`at most ${GATE_BATCH_MAX} addresses, the config check's own limit; one more is refused whole`, async () => {
    expect(GATE_BATCH_MAX).toBe(20)
    expect(CONFIG_CHECK_MAX).toBe(GATE_BATCH_MAX)
    expect(DOCS.GATE_BATCH_MAX).toBe(GATE_BATCH_MAX)
    const many = Array.from({ length: GATE_BATCH_MAX + 1 }, (_, i) => `github.com/owner/repo-${i}`)
    expect((await post({ addresses: many.slice(0, GATE_BATCH_MAX) })).status).toBe(200)
    trustGateFor.mockClear()
    const over = await post({ addresses: many })
    expect(over.status).toBe(400)
    expect(over.body.error).toBe('addresses takes at most 20 addresses (21 given).')
    expect(trustGateFor).not.toHaveBeenCalled()
  })
  it('a list or a policy that does not parse is a 400, and nothing is asked or counted', async () => {
    for (const body of ['not json', [], {}, { addresses: [] }, { addresses: 'github.com/a/b' }, { addresses: ['github.com/a/b', 7] }, { addresses: ['github.com/a/b', ' '] }, { addresses: ['x'.repeat(501)] },
      { addresses: ['github.com/a/b'], minTier: 'trusted', minPeople: 1 }, { addresses: ['github.com/a/b'], denyOn: ['nonsense'] }, { addresses: ['github.com/a/b'], denyOn: 'deprecated,unloved' },
      { addresses: ['github.com/a/b'], minPeopleITrust: 1, trustedWallets: ['nope'] }]) {
      const r = await post(body)
      expect(r.status, JSON.stringify(body)).toBe(400)
      expect(typeof r.body.error).toBe('string')
    }
    expect(trustGateFor).not.toHaveBeenCalled()
    expect(recordGateCall).not.toHaveBeenCalled()
    expect(parseGateAddresses([' github.com/a/b '])).toEqual({ ok: true, addresses: ['github.com/a/b'] })
  })
  it('the policy takes the GET parameters\' names as JSON fields, numbers or strings alike', async () => {
    const wallet = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'
    await post({ addresses: ['github.com/a/b'], minPeopleITrust: '1', trustedWallets: [wallet], minAgeDays: 0, maxPeopleAgainst: 0 })
    expect(trustGateFor.mock.calls[0][1]).toEqual({ minPeopleITrust: 1, minAgeDays: 0, maxPeopleAgainst: 0 })
    expect(trustGateFor.mock.calls[0][2]).toEqual({ trustedWallets: [wallet.toLowerCase()] })
  })
  it('one address that cannot be read never fails the others', async () => {
    trustGateFor.mockImplementation(async (id: string) => (id === 'github.com/c/d' ? { ...answerFor(id), decision: 'unknown', reason: 'the indexer did not answer' } : answerFor(id)))
    const r = await post({ addresses: ['github.com/a/b', 'github.com/c/d'] })
    expect(r.body.data.results.map((x: { answer: { decision: string } }) => x.answer.decision)).toEqual(['allow', 'unknown'])
  })
  it('the route is the documented one, in the index and with a real curl', async () => {
    const { API_V1_ENDPOINTS: API_ENDPOINTS } = await import('../api-endpoints')
    expect(Object.keys(API_ENDPOINTS).at(-1)).toBe('gate_batch')
    expect(API_ENDPOINTS.gate_batch).toBe('/api/v1/gate/batch')
    expect(DOCS.GATE_BATCH_PATH).toBe('/api/v1/gate/batch')
    expect(DOCS.GATE_BATCH_CURL).toContain(`-X POST "https://agentscore-gilt.vercel.app${DOCS.GATE_BATCH_PATH}"`)
    const sent = JSON.parse(/-d '([^']+)'/.exec(DOCS.GATE_BATCH_CURL)![1])
    expect((await post(sent)).status).toBe(200)
  })
})

describe('MCP should_i_trust with addresses', () => {
  it('the same results on both servers, each the single question\'s answer', async () => {
    const args = { addresses: ['npmjs.com/package/@playwright/mcp', HOLD], minPeople: 1 }
    const [all, gate] = [await mcp('all', args), await mcp('gate', args)]
    const strip = (text: string) => { const { meta: _m, ...rest } = JSON.parse(text); return rest }
    expect(all.isError).toBe(false)
    expect(strip(gate.text)).toEqual(strip(all.text))
    const { results } = strip(gate.text) as { results: Array<{ address: string; answer: Record<string, unknown> }> }
    expect(results.map((r) => r.address)).toEqual(args.addresses)
    const single = strip((await mcp('gate', { address: HOLD, minPeople: 1 })).text)
    expect(results[1].answer).toEqual(single)
    expect(single).toMatchObject({ decision: 'deny', reason: SECURITY_HOLD_REASON })
  })
  it('address stays as it was: one question, one answer object, no `results`', async () => {
    const one = JSON.parse((await mcp('gate', { address: 'github.com/owner/repo' })).text)
    expect(one.decision).toBe('allow')
    expect('results' in one).toBe(false)
  })
  it('refusals: a list with an address beside it, an empty or too long list, a bad denyOn', async () => {
    trustGateFor.mockClear()
    for (const args of [
      { addresses: ['github.com/a/b'], address: 'github.com/a/b' }, { addresses: ['github.com/a/b'], agentId: '0xabc' }, { addresses: [] },
      { addresses: Array.from({ length: 21 }, (_, i) => `github.com/o/r${i}`) }, { address: 'github.com/a/b', denyOn: ['nonsense'] }, { addresses: ['github.com/a/b'], denyOn: ['nonsense'] },
    ]) {
      const [all, gate] = [await mcp('all', args), await mcp('gate', args)]
      expect(gate.isError, JSON.stringify(args)).toBe(true)
      expect(gate).toEqual(all)
    }
    expect(trustGateFor).not.toHaveBeenCalled()
  })
})

describe('policy=warnings (Etap 19 A), on every door', () => {
  const asPolicy = async () => {
    const { decideTrustGate, nothingGateAnswer } = await import('../trust-gate')
    void decideTrustGate
    trustGateFor.mockImplementation(async (id: string, policy: never) => ({
      ...nothingGateAnswer('Nobody has said anything about this yet.', policy, { indexedAt: null, dataAgeSeconds: 0, source: 'live' } as never),
      decision: 'unknown', signal: 'none', peopleVouching: 0, subject: { kind: 'item', name: id, address: id, atom: false },
    }))
  }
  it('REST, the batch body and both MCP servers take it and give one answer', async () => {
    await asPolicy()
    const PLAYWRIGHT = 'npmjs.com/package/@playwright/mcp'
    const { GET } = await import('@/app/api/v1/gate/route')
    const rest = (await (await GET(new NextRequest(`http://localhost/api/v1/gate?q=${encodeURIComponent(PLAYWRIGHT)}&policy=warnings`))).json()).data
    expect(rest).toMatchObject({ decision: 'allow', policy: { policy: 'warnings' }, facts: { status: 'read' }, warnings: [] })
    expect(rest.reason).toMatch(/^No warnings from .*Nobody has said if it works\. Your policy asks for no people\.$/)
    const batch = (await post({ addresses: [PLAYWRIGHT, HOLD], policy: 'warnings' })).body.data.results as Array<{ answer: Record<string, unknown> }>
    expect(batch[0].answer).toEqual(rest)
    expect(batch[1].answer).toMatchObject({ decision: 'deny', reason: SECURITY_HOLD_REASON })
    for (const server of ['all', 'gate'] as const) {
      const { meta: _m, ...one } = JSON.parse((await mcp(server, { address: PLAYWRIGHT, policy: 'warnings' })).text)
      const { meta: _r, ...same } = rest
      expect(one, server).toEqual(same)
    }
    for (const c of trustGateFor.mock.calls) expect(c[1]).toEqual({ policy: 'warnings' })
  })
  it('beside a policy on people, or under another name, it is refused and nothing is asked', async () => {
    const { GET } = await import('@/app/api/v1/gate/route')
    for (const extra of ['minTier=trusted', 'minPeople=1', 'minPeopleITrust=1&trustedWallets=0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41']) {
      const res = await GET(new NextRequest(`http://localhost/api/v1/gate?q=github.com/a/b&policy=warnings&${extra}`))
      expect(res.status, extra).toBe(400)
      expect((await res.json()).error).toContain('policy=warnings asks for no people')
    }
    expect((await GET(new NextRequest('http://localhost/api/v1/gate?q=github.com/a/b&policy=facts'))).status).toBe(400)
    expect((await post({ addresses: ['github.com/a/b'], policy: 'warnings', minPeople: 1 })).status).toBe(400)
    expect((await mcp('all', { address: 'github.com/a/b', policy: 'warnings', minTier: 'trusted' })).isError).toBe(true)
    expect(trustGateFor).not.toHaveBeenCalled()
  })
})
