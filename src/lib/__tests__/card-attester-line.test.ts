import { describe, it, expect, afterEach } from 'vitest'
import { vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { installFakeHasura } from './fake-hasura'
import { ListRow } from '../../components/agents/ListRow'
import { fetchAttestationsForSubjects, type AttestedEntry } from '../attestation-reader'
import { fetchAgentProfileVector, computeModalStatSummary, summarizeAttesters } from '../agent-profile'
import { calculateAgentTier } from '../agent-tier'
import {
  cardAttestationView, cardAttesterLine, tierChipOf, CARD_NO_ATTESTATIONS,
  type CardAttestationView, cardViewFor,
} from '../agent-list'

/**
 * The /agents card's attester line (commit 5). The list reads attestations in
 * bulk (fetchAttestationsForSubjects), the modal per agent (fetchAgentProfileVector);
 * both go through summarizeAttesters, so they must print the same numbers.
 *
 * Rows are the live testnet attestations on 2026-09-26 (the only two canonical
 * attestation triples with a position): Captain Dackie → Crypto / Onchain, 1 wallet,
 * 0.0099 tTRUST; Luda → Knowledge / Productivity, the same wallet, 0.02079 tTRUST.
 * OPEN CLAW has no attestation triple. The 0-share row on Dackie's triple is INJECTED
 * (live has no 0-share row on an attestation triple): it proves a sold-out wallet changes nothing.
 */

const DACKIE = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
// OPEN CLAW from Kryptoremontier — AgentScore row, vault read (measured 98), no attestation triple.
const OPEN_CLAW = '0x0d579846f21a66f35efafb2339d182e27560ec9f9d8ea64f7f1d9929d20a2d7d'
const CRYPTO = '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'
const KNOWLEDGE = '0x8a0e3710014141458ee303a6cc504704ee3da370450d7f5cd5a898186a2f66e4'
const DACKIE_TRIPLE = '0xe8565630aee28d221ca6e33461ca76faaa2e20e8865b0e9be2fbd8875186f906'
const DACKIE_COUNTER = '0x2fa8f846b504ad6e3bd24f2282c53bb194eb667354bacbd6cf054686ac19823f'
const LUDA_TRIPLE = '0x54c64639c1f937890f5f67e65e9bcc708c5c6cce7cb9118c705c235c1fc94f75'
const LUDA_COUNTER = '0x23b942eef2eeb35d768dc31295fe0ff7d14dfae9a90157fe55f87579dd954833'
const ATTESTER = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const SOLD_OUT = '0x5555555555555555555555555555555555555555'

const TRIPLES = [
  { term_id: DACKIE_TRIPLE, counter_term_id: DACKIE_COUNTER, subject: { term_id: DACKIE, label: 'Captain Dackie' }, object: { term_id: CRYPTO } },
  { term_id: LUDA_TRIPLE, counter_term_id: LUDA_COUNTER, subject: { term_id: LUDA, label: 'Luda' }, object: { term_id: KNOWLEDGE } },
]
const POSITIONS = [
  { id: `${DACKIE_TRIPLE}-1-${ATTESTER}`, term_id: DACKIE_TRIPLE, account_id: ATTESTER, shares: '9900000000000000' },
  // Injected, not live: a wallet that sold out of Dackie's triple (a raw 0-share row), not an attester.
  { id: `${DACKIE_TRIPLE}-1-${SOLD_OUT}`, term_id: DACKIE_TRIPLE, account_id: SOLD_OUT, shares: '0' },
  { id: `${LUDA_TRIPLE}-1-${ATTESTER}`, term_id: LUDA_TRIPLE, account_id: ATTESTER, shares: '20790000000000000' },
]

function fake(fail?: Parameters<typeof installFakeHasura>[0]['fail']) {
  return installFakeHasura({
    tables: [
      {
        match: (q) => q.includes('GetAttestationTriple'),
        field: 'triples',
        rows: (_q, v) => TRIPLES.filter((t) => (v.subjects as string[]).includes(t.subject.term_id)),
      },
      { match: (q) => q.includes('VaultPositions'), field: 'positions', rows: (_q, v) => POSITIONS.filter((p) => (v.vaultIds as string[]).includes(p.term_id)) },
      { match: (q) => q.includes('GetAgentReport'), field: 'triples', rows: [] },
    ],
    fail,
  })
}

afterEach(() => vi.unstubAllGlobals())

/** What the modal prints for one agent: its stat row and its tier chip. */
async function modalView(id: string) {
  const { attested } = await fetchAgentProfileVector(id)
  if (!attested) throw new Error('modal attestation read failed')
  const stats = computeModalStatSummary({ attested, reportCount: 0, backerCount: 0, backerVaultWei: 0n, signals: 0 })
  return { attesters: stats.attesters, domains: stats.domains, tier: calculateAgentTier(summarizeAttesters(attested), []).tier }
}

describe('list ↔ modal parity — Dackie, Luda, OPEN CLAW (live rows 2026-09-26)', () => {
  const expected = {
    [DACKIE]: { attesters: 1, domains: 1, tier: 'unverified', claim: '1 person trusts it for Crypto / Onchain' },
    [LUDA]: { attesters: 1, domains: 1, tier: 'unverified', claim: '1 person trusts it for Knowledge / Productivity' },
    [OPEN_CLAW]: { attesters: 0, domains: 0, tier: 'unverified', claim: CARD_NO_ATTESTATIONS },
  } as const

  for (const [id, want] of Object.entries(expected)) {
    it(`${id.slice(0, 10)}…: the card and the modal print ${want.attesters} attester(s), ${want.domains} domain(s), ${want.tier}`, async () => {
      fake()
      const bulk = await fetchAttestationsForSubjects([DACKIE, LUDA, OPEN_CLAW])
      const card = cardAttestationView(bulk.get(id)!)
      const modal = await modalView(id)
      expect({ attesters: card.attesters, domains: card.domains, tier: card.tier.tier }).toEqual(modal)
      expect(modal).toEqual({ attesters: want.attesters, domains: want.domains, tier: want.tier })
      expect(cardAttesterLine(card).claim).toBe(want.claim)
    })
  }
})

describe('Captain Dackie — the first cohort attestation', () => {
  it('the card shows "1 person trusts it", never "Nobody trusts it yet" (a sold-out wallet on the same triple changes nothing)', async () => {
    fake()
    const line = cardAttesterLine(cardAttestationView((await fetchAttestationsForSubjects([DACKIE])).get(DACKIE)!))
    expect(line.kind).toBe('some')
    expect(line.claim).toBe('1 person trusts it for Crypto / Onchain')
    expect(line.claim).not.toContain(CARD_NO_ATTESTATIONS)
  })

  it('a failed read → no claim (CTA only), never "Nobody trusts it yet"', async () => {
    fake((q) => (q.includes('VaultPositions(') ? 'throw' : undefined))
    const view = await fetchAttestationsForSubjects([DACKIE]).then((m) => cardAttestationView(m.get(DACKIE)!), () => null)
    expect(view).toBeNull()
    expect(cardAttesterLine(view)).toEqual({ kind: 'unread', claim: null, cta: true })
  })

  it('OPEN CLAW (AgentScore row, vault read, 0 attesters) says "Nobody trusts it yet · Trust"', async () => {
    fake()
    const line = cardAttesterLine(cardAttestationView((await fetchAttestationsForSubjects([OPEN_CLAW])).get(OPEN_CLAW)!))
    expect(line).toEqual({ kind: 'none', claim: CARD_NO_ATTESTATIONS, cta: true })
  })
})

describe('cardAttesterLine — states (REPO_MAP §7 rule 5: failed ≠ empty)', () => {
  const entry = (domain: string, wallets: Array<[string, bigint]>) => ({
    domain: { label: domain }, attesterStakes: wallets.map(([wallet, shares]) => ({ wallet, shares, putInWei: shares, since: 0 })),
    totalStake: wallets.reduce((sum, [, shares]) => sum + shares, 0n),
  }) as unknown as AttestedEntry

  it('not read yet → no text claim at all (a skeleton holds the line), no CTA', () => {
    expect(cardAttesterLine(undefined)).toEqual({ kind: 'loading', claim: null, cta: false })
  })
  it('read failed → no claim, CTA only', () => {
    expect(cardAttesterLine(null)).toEqual({ kind: 'unread', claim: null, cta: true })
  })
  it('read ok, no attestation → "Nobody trusts it yet" + CTA', () => {
    expect(cardAttesterLine(cardAttestationView([]))).toEqual({ kind: 'none', claim: 'Nobody trusts it yet', cta: true })
  })
  it('plurals and cross-domain dedup: one wallet on two domains + another on one → "2 people trust it for 2 trust contexts"', () => {
    const view = cardAttestationView([entry('Crypto / Onchain', [['0xA', 5n], ['0xB', 1n]]), entry('Social', [['0xa', 3n]])])
    expect(cardAttesterLine(view).claim).toBe('2 people trust it for 2 trust contexts')
  })
  it('one area is named; one person is singular', () => {
    const view = cardAttestationView([entry('Knowledge / Productivity', [['0xA', 5n]])])
    expect(cardAttesterLine(view).claim).toBe('1 person trusts it for Knowledge / Productivity')
    expect(cardAttesterLine(cardAttestationView([entry('Social', [['0xA', 5n], ['0xB', 1n]])])).claim).toBe('2 people trust it for Social')
  })
})

// ─── The row of the list (Etap 18) ───────────────────────────────────────────

const PAGE = readFileSync(path.join(__dirname, '../../app/agents/agents-client.tsx'), 'utf8')

const row = (view: CardAttestationView | null | undefined, invite = false) => renderToStaticMarkup(createElement(ListRow, {
  name: 'x', kind: 'agent', invite, people: view && { for: view.attesters, against: view.against, contexts: view.areas, disputed: view.tier.disputed },
}))
/** What a row says of people: its line's text, tags stripped. */
const said = (html: string) => html.slice(html.indexOf('data-testid="row-people"')).replace(/^[^>]*>/, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')

describe('a row says who says what, and for what', () => {
  it('the page derives it with the one helper and draws it with the one component', () => {
    expect(PAGE.match(/cardViewFor\(attestationViewBySubject, agent\.term_id\)/g)).toHaveLength(1)
    expect(PAGE.match(/<ListRow/g)).toHaveLength(1)
  })

  it('the line each of the three prints, from the bulk read the page makes', async () => {
    fake()
    const bulk = await fetchAttestationsForSubjects([DACKIE, LUDA, OPEN_CLAW])
    const views = new Map<string, CardAttestationView>([...bulk].map(([id, e]) => [id, cardAttestationView(e)]))
    expect(said(row(cardViewFor(views, DACKIE)))).toBe('1 person says it works for Crypto / Onchain')
    expect(said(row(cardViewFor(views, LUDA)))).toBe('1 person says it works for Knowledge / Productivity')
    expect(said(row(cardViewFor(views, OPEN_CLAW)))).toBe('Nobody has said yet')
    expect(said(row(cardViewFor(views, OPEN_CLAW), true))).toBe('Used it?')
    for (const id of [DACKIE, LUDA, OPEN_CLAW]) expect(tierChipOf(views, id)).toBeNull() // all Unverified
  })

  it('both sides, Disputed and many contexts are words of the same line', () => {
    const base = cardAttestationView([])
    const v = (o: Partial<CardAttestationView>): CardAttestationView => ({ ...base, ...o })
    expect(said(row(v({ attesters: 3, against: 1, areas: ['Social', 'Energy'] })))).toBe('3 people say it works. 1 says it didn’t · for Social and Energy')
    expect(said(row(v({ attesters: 3, against: 0, areas: ['Social', 'Energy', 'Agriculture'] })))).toBe('3 people say it works for Social and 2 more')
    expect(said(row(v({ attesters: 2, against: 2, tier: { ...base.tier, disputed: true } })))).toMatch(/^Disputed/)
  })

  it('loading and unread claim nothing; every state keeps the line\'s height', () => {
    expect(said(row(undefined))).toBe('')
    expect(row(undefined)).toContain('data-state="loading"')
    expect(said(row(null))).toBe('')
    expect(row(null)).toContain('data-state="unread"')
    for (const v of [undefined, null, cardAttestationView([])]) expect(row(v)).toContain('min-h-[20px]')
  })

  it('names wrap, never "…"', () => {
    expect(row(undefined)).toMatch(/\[overflow-wrap:anywhere\]/)
    expect(row(undefined)).not.toMatch(/truncate/)
  })
})
