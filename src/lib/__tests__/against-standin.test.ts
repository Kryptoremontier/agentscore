/**
 * Etap 11 commit 7 — the harness's stand-in items (tests/e2e/against-standin.cjs) are what they say:
 * their atoms are the recipe's own answers for their addresses, only reads about one of them are
 * answered, and what the app's reader, tier rule and gate make of the rows is the state each
 * `standin-*` shot is named after. Nothing here is read by the app.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { itemOfAddress, itemOfAtom } from '../item-address'
import { fetchAttestations } from '../attestation-reader'
import { agentTierOf, summarizeAttesters, summarizeAgainst, bothSidesOf } from '../agent-profile'
import { decideTrustGate, parseGatePolicy } from '../trust-gate'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { belowPeakWarnings, oneWalletWarnings } from '../honest-warnings'
import { readPriceHistory } from '../honest-warnings-data'
import { gqlRequest } from '../gql-pager'

interface StandInItem { key: string; address: string; atomId: string; atomUri: string; triple: string; counter: string }
interface Body { query: string; variables: Record<string, unknown> }
const standIn = createRequire(import.meta.url)(path.join(__dirname, '..', '..', '..', 'tests', 'e2e', 'against-standin.cjs')) as {
  ITEMS: StandInItem[]
  AI_CODING: string
  BOTH_SIDES_WALLET: string
  named: (body: Body) => StandInItem[]
  answer: (body: Body, now?: number) => { data: Record<string, unknown> } | null
}
const item = (key: string) => standIn.ITEMS.find((i) => i.key === key)!
const NOW = Date.now()

/** The harness server's rule: a read about a stand-in item is answered here; any other read would go to the indexer. */
function harnessServerFetch() {
  const asked: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Body
    const json = standIn.answer(body, NOW)
    if (!json) { asked.push(body.query); throw new Error('this read would go to the indexer') }
    return { ok: true, status: 200, json: async () => json } as unknown as Response
  }))
  return asked
}
afterEach(() => vi.unstubAllGlobals())

describe('the two stand-in items', () => {
  it('their atoms are the recipe\'s own: itemOfAddress gives these ids, and the row reads back as the item', () => {
    for (const it of standIn.ITEMS) {
      const derived = itemOfAddress(it.address)
      expect(derived.atomId).toBe(it.atomId)
      expect(derived.atomUri).toBe(it.atomUri)
      expect(itemOfAtom({ term_id: it.atomId, label: it.address, type: 'Thing', data: it.atomUri })?.address).toBe(it.address)
      expect(it.address).toMatch(/^github\.com\/agentscore-harness\/stand-in-/)
    }
    expect(CANONICAL_DOMAINS_REGISTRY.find((d) => d.termId === standIn.AI_CODING)?.label).toBe('AI / Coding')
  })

  it('only a read about one of them, and nothing else, is answered: a list\'s read and every other item go to the indexer', () => {
    const [a, b] = standIn.ITEMS
    const triples = (subjects: string[]) => ({ query: 'query GetAttestationTriples($pred: String!) { triples(where: {}) { term_id } triples_aggregate(where: {}) { aggregate { count } } }', variables: { subjects } })
    expect(standIn.named(triples([a.atomId])).map((i) => i.key)).toEqual([a.key])
    expect(standIn.answer(triples([a.atomId]))).toEqual({ data: { triples: [expect.objectContaining({ term_id: a.triple, counter_term_id: a.counter })], triples_aggregate: { aggregate: { count: 1 } } } })
    expect(standIn.answer(triples([a.atomId, b.atomId]))).toBeNull() // many subjects = a list
    expect(standIn.answer({ query: 'query GetAttestationTriples { triples(where: {}) { term_id } }', variables: {} })).toBeNull() // the whole corpus
    expect(standIn.answer({ query: 'query ItemTrustTriples { triples(where: {}) { term_id } }', variables: {} })).toBeNull() // the list's discovery
    expect(standIn.answer({ query: 'query SeedItemAtoms($ids: [String!]!) { atoms(where: {}) { term_id } }', variables: { ids: [a.atomId] } })).toBeNull()
    expect(standIn.answer({ query: 'query VaultPositions { positions(where: {}) { id } }', variables: { vaultIds: ['0xabc'] } })).toBeNull()
    // Our vaults beside somebody else's: a list's chunk, left to the indexer.
    expect(standIn.answer({ query: 'query VaultPositions { positions(where: {}) { id } }', variables: { vaultIds: [a.triple, '0xabc'] } })).toBeNull()
    expect(standIn.answer({ query: 'query ArpOutcomes { triples(where: {}) { term_id } }', variables: {} })).toBeNull()
  })

  it('a page after the first has no rows and the same count; nobody has left, so no redemptions', () => {
    const a = standIn.ITEMS[0]
    const positions = (offset: number) => standIn.answer({
      query: 'query VaultPositions { positions(where: {}) { id } positions_aggregate(where: {}) { aggregate { count } } }',
      variables: { vaultIds: [a.triple, a.counter], offset },
    })!.data as { positions: unknown[]; positions_aggregate: { aggregate: { count: number } } }
    expect(positions(0).positions).toHaveLength(6)
    expect(positions(250).positions).toHaveLength(0)
    expect(positions(250).positions_aggregate.aggregate.count).toBe(6)
    expect(standIn.answer({ query: 'query VaultRedemptions { redemptions(where: {}) { id } redemptions_aggregate(where: {}) { aggregate { count } } }', variables: { vaultIds: [a.triple], offset: 0 } }))
      .toEqual({ data: { redemptions: [], redemptions_aggregate: { aggregate: { count: 0 } } } })
  })
})

describe('what the app makes of them (the real reader, the tier rule, the gate)', () => {
  it('"both sides": three people trust it (one for 2 days), one is against it, one wallet is on neither list', async () => {
    harnessServerFetch()
    const entries = await fetchAttestations({ subjectId: item('bothSides').atomId })
    expect(entries.map((e) => e.domain.label)).toEqual(['AI / Coding'])
    expect(summarizeAttesters(entries, NOW)).toHaveLength(3)
    expect(summarizeAgainst(entries, NOW)).toHaveLength(1)
    expect(bothSidesOf(entries).map((p) => p.wallet.toLowerCase())).toEqual([standIn.BOTH_SIDES_WALLET.toLowerCase()])
    const tier = agentTierOf(entries, NOW)
    expect(tier).toMatchObject({ tier: 'trusted', disputed: false, attesters: 2, attestersPending: 1, against: 1, againstPending: 0 })
    const policy = parseGatePolicy({})
    if (!policy.ok) throw new Error(policy.error)
    const gate = decideTrustGate({ status: 'found', attested: entries }, policy.policy, { dataAgeSeconds: 0, dataReadAt: new Date(NOW).toISOString() }, NOW)
    expect(gate).toMatchObject({ decision: 'allow', signal: 'mixed', disputed: false, peopleAgainst: 1 })
  })

  it('"disputed": three people trust it, two are against it → Disputed, and the default gate says no', async () => {
    harnessServerFetch()
    const entries = await fetchAttestations({ subjectId: item('disputed').atomId })
    expect(bothSidesOf(entries)).toEqual([])
    const tier = agentTierOf(entries, NOW)
    expect(tier).toMatchObject({ tier: 'unverified', disputed: true, attesters: 3, against: 2 })
    const policy = parseGatePolicy({})
    if (!policy.ok) throw new Error(policy.error)
    const gate = decideTrustGate({ status: 'found', attested: entries }, policy.policy, { dataAgeSeconds: 0, dataReadAt: new Date(NOW).toISOString() }, NOW)
    expect(gate).toMatchObject({ decision: 'deny', signal: 'disputed', disputed: true, peopleAgainst: 2 })
    expect(gate.reason).toMatch(/^Disputed: 3 people trust it and 2 are against it\./)
  })
})

describe('where it is loaded', () => {
  const read = (file: string) => readFileSync(path.join(__dirname, '..', '..', '..', file), 'utf8')
  it('by the harness server only, and only when asked: nothing under src/ names the file', () => {
    expect(read('tests/e2e/indexer-pace-server.cjs')).toMatch(/process\.env\.SHOTS_STAND_IN === '1' \? require\('\.\/against-standin\.cjs'\) : null/)
    expect(read('tests/e2e/playwright.config.ts')).toMatch(/SHOTS_STAND_IN: '1'/)
    expect(read('next.config.js')).not.toMatch(/STAND_IN|standin/i)
  })

  it('Etap 12, the two honest warnings: the Disputed stand-in carries both on its Trust side; "both sides" carries none', async () => {
    harnessServerFetch()
    const disputed = await fetchAttestations({ subjectId: item('disputed').atomId })
    expect(oneWalletWarnings(disputed)).toEqual([{ kind: 'one-wallet', area: 'AI / Coding', side: 'trust', percent: 72 }])
    expect(belowPeakWarnings(await readPriceHistory(item('disputed').atomId, gqlRequest))).toEqual([{ kind: 'below-peak', area: 'AI / Coding', side: 'trust', percent: 12 }])
    // The people rule is untouched by the amount: still 3 for, 2 against, Disputed.
    expect(agentTierOf(disputed, NOW)).toMatchObject({ disputed: true, attesters: 3, against: 2 })
    const both = await fetchAttestations({ subjectId: item('bothSides').atomId })
    expect(oneWalletWarnings(both)).toEqual([])
    expect(belowPeakWarnings(await readPriceHistory(item('bothSides').atomId, gqlRequest))).toEqual([])
  })
})
