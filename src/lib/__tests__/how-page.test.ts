/**
 * Etap 14 Run B, commit 2 — /how: the questions people will ask.
 *
 * Six groups (Basics, Trust and Against, Who counts, Money, Adding, For agents). Every number in an
 * answer comes from the rule it describes, or from the contract (the FeeProxy's fee, read live):
 * rendered with stand-in values for every number, no answer has a digit left. Every "?" explainer
 * links to its answer. The menu's More, the footer and the landing's How it works link here.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { formatEther, type PublicClient } from 'viem'
import {
  HOW_GROUPS, HOW_QUESTIONS, HOW_FEE_UNREAD, EXPLAINERS, EXPLAINER_HOW, WORDS_NOT_ON_AGENT_SCREENS, type HowNumbers, type ExplainerTerm,
} from '../people-copy'
import { howNumbers, howView, pctOfBps, readHowFee, feeWords } from '../how-questions'
import { AGENT_TIER_LADDER, DISPUTED_RULE, DUST_FLOOR_DEPOSIT_WEI, DEFAULT_TRUST_AMOUNT, VAULT_DEPOSIT_FEES_MAX_BPS } from '../agent-tier'
import { COUNTS_AFTER_DAYS } from '../trust-age'
import { OPENING_DEPOSIT_WEI } from '../against-service'
import { GATE_PEOPLE_MAX } from '../trust-gate'
import { GATE_PAGE_POLL_SECONDS } from '../gate-page'
import { TRUST_CONTEXTS } from '../trust-contexts'
import { contextWithOnChain } from '../people-copy'
import { MORE_NAV, FOOTER_MORE, HOW_IT_WORKS_HREF } from '../../components/layout/nav-items'
import { HowPageView } from '../../components/how/HowPage'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const FEE = { fixedFee: 10n ** 16n, bps: 150n } // 0.01 tTRUST + 1.5%
const answer = (id: string, fee: Parameters<typeof howNumbers>[0] = null) =>
  howView(fee).groups.flatMap((g) => g.questions).find((q) => q.id === id)!.a

describe('the groups and the questions', () => {
  it('six groups in the brief\'s order, each with its questions; every anchor unique and URL-safe', () => {
    expect(HOW_GROUPS.map((g) => g.title)).toEqual(['Basics', 'Trust and Against', 'Who counts', 'Money', 'Adding', 'For agents'])
    for (const g of HOW_GROUPS) expect(HOW_QUESTIONS.filter((q) => q.group === g.id).length, g.title).toBeGreaterThan(1)
    const ids = [...HOW_QUESTIONS.map((q) => q.id), ...HOW_GROUPS.map((g) => g.id)]
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z-]*$/)
  })
  it('no word kept off agent screens, and no answer without a question mark in its question', () => {
    const view = howView(FEE)
    for (const q of view.groups.flatMap((g) => g.questions)) {
      expect(q.q.endsWith('?'), q.id).toBe(true)
      for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(`${q.q} ${q.a}`.toLowerCase(), `${q.id}: ${w}`).not.toMatch(new RegExp(`\\b${w.toLowerCase()}\\b`))
    }
  })
})

describe('no number is typed: each comes from its rule or from the contract', () => {
  // Every number replaced by a word: a digit left in any answer was typed in the copy.
  const words = (fee: HowNumbers['fee']): HowNumbers => ({
    contexts: ['CTX'], contextCount: 'COUNT' as unknown as number, dustFloor: 'DUST', countsAfterDays: 'DAYS' as unknown as number,
    established: { people: 'EP' as unknown as number, amount: 'EA' }, verified: { people: 'VP' as unknown as number, amount: 'VA' },
    disputed: { people: 'DP' as unknown as number, amount: 'DA', oneIn: 'ONEIN' as unknown as number },
    defaultTrust: 'DEFAULT', vaultFeesMaxPct: 'VAULTPCT', openingDeposit: 'OPENING', gatePeopleMax: 'GATEMAX' as unknown as number,
    pollSeconds: 'POLL' as unknown as number, fee, categoryCount: 'CATS' as unknown as number,
  })
  it.each([['fee read', { fixed: 'FIXED', pct: 'PCT' }], ['fee not read', null]] as const)('%s', (_, fee) => {
    // Names that hold digits are names, not numbers: the ERC-8004 registry and the API's path.
    for (const q of HOW_QUESTIONS) expect(q.a(words(fee)).replace(/ERC-8004/g, 'ERC').replace(/\/api\/v1\//g, '/api/'), q.id).not.toMatch(/\d/)
    for (const q of HOW_QUESTIONS) expect(q.q, q.id).not.toMatch(/\d/)
  })
  it('the tiers, the floor, the days, Disputed: the ladder\'s own values', () => {
    const t = answer('tiers')
    expect(t).toContain(`at least ${AGENT_TIER_LADDER.trusted.minAttesters} people who count, with at least ${formatEther(AGENT_TIER_LADDER.trusted.minAttestedWei)} tTRUST`)
    expect(t).toContain(`at least ${AGENT_TIER_LADDER.verified.minAttesters} people and ${formatEther(AGENT_TIER_LADDER.verified.minAttestedWei)} tTRUST`)
    expect(t).toContain(`at least ${DISPUTED_RULE.minAgainst} people against who count, with at least ${formatEther(DISPUTED_RULE.minAgainstWei)} tTRUST behind them, and at least one in ${DISPUTED_RULE.oneIn}`)
    expect(answer('who-is-a-person')).toContain(`at least ${formatEther(DUST_FLOOR_DEPOSIT_WEI)} tTRUST there, and ${COUNTS_AFTER_DAYS} days after`)
    expect(answer('does-the-amount-count')).toContain(`Past ${formatEther(DUST_FLOOR_DEPOSIT_WEI)} tTRUST`)
    expect(answer('open-seat')).toContain(`${AGENT_TIER_LADDER.trusted.minAttesters} people who count make it Established, ${AGENT_TIER_LADDER.verified.minAttesters} make it Verified`)
    // Etap 14e: a context shown under a display name also says its atom's label.
    expect(answer('trust-contexts')).toContain(`There are ${TRUST_CONTEXTS.length}: ${TRUST_CONTEXTS.map((c) => contextWithOnChain(c.label, c.onChainLabel)).join(', ')}.`)
    expect(answer('trust-contexts')).toContain('Design / Creative (on Intuition: design)')
  })
  it('Etap 14c: the labels, with the category count from the fixed list', async () => {
    const { CATEGORY_IDS } = await import('../item-category')
    expect(answer('labels')).toContain(`one of ${CATEGORY_IDS.length} categories by one written rule`)
    expect(answer('labels')).toContain('Only that one counts')
  })
  it('money: the default amount, the vault\'s fees, the opening deposit, and the FeeProxy\'s fee as read', () => {
    expect(answer('what-does-it-cost')).toContain(`starts at ${DEFAULT_TRUST_AMOUNT} tTRUST`)
    expect(answer('what-does-it-cost')).toContain(`up to ${pctOfBps(VAULT_DEPOSIT_FEES_MAX_BPS)}%`)
    expect(answer('what-does-it-cost', FEE)).toContain('fee on a deposit is 0.01 tTRUST plus 1.5%, read from the contract')
    expect(answer('what-does-it-cost', null)).toContain(HOW_FEE_UNREAD)
    expect(answer('what-does-it-cost', null)).not.toMatch(/plus [\d.]+%/)
    expect(answer('against-signatures')).toContain(`puts ${formatEther(OPENING_DEPOSIT_WEI)} tTRUST on the Trust side`)
    expect(pctOfBps(200n)).toBe('2')
    expect(pctOfBps(150n)).toBe('1.5')
    expect(pctOfBps(5n)).toBe('0.05')
    expect(feeWords(null)).toBeNull()
  })
  it('for agents: the gate\'s people cap and the live page\'s interval', () => {
    expect(answer('agent-asks')).toContain(`up to ${GATE_PEOPLE_MAX} of the people`)
    expect(answer('gate-live')).toContain(`every ${GATE_PAGE_POLL_SECONDS} seconds`)
  })
  it('the fee is read from the FeeProxy; a failed or slow read is null, never a number', async () => {
    const ok = { readContract: vi.fn(async ({ functionName }: { functionName: string }) => (functionName === 'depositFixedFee' ? FEE.fixedFee : FEE.bps)) } as unknown as PublicClient
    expect(await readHowFee(ok)).toEqual(FEE)
    const down = { readContract: vi.fn(async () => { throw new Error('rpc down') }) } as unknown as PublicClient
    expect(await readHowFee(down)).toBeNull()
    const slow = { readContract: vi.fn(() => new Promise(() => {})) } as unknown as PublicClient
    expect(await readHowFee(slow, 20)).toBeNull()
    expect(howNumbers(null).fee).toBeNull()
  })
})

describe('the page', () => {
  it('one h1 and one line, the groups closed under a list of them, every question with its anchor', () => {
    const html = renderToStaticMarkup(createElement(HowPageView, { view: howView(null) }))
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).toContain('data-page-purpose')
    expect(html.match(/data-testid="how-group"/g)).toHaveLength(HOW_GROUPS.length)
    expect(html).not.toMatch(/<details[^>]* open/)
    for (const q of HOW_QUESTIONS) expect(html, q.id).toContain(`id="${q.id}"`)
    for (const g of HOW_GROUPS) expect(html, g.id).toContain(`href="#${g.id}"`)
    expect(html).toContain('data-fee="unread"')
  })
  it('server-rendered, regenerated, the fee read live through readHowFee', () => {
    const page = code('app/how/page.tsx')
    expect(page).toMatch(/export const revalidate = \d+/)
    expect(page).toMatch(/const fee = await readHowFee\(pub\)/)
    expect(page).toMatch(/<HowPageView view=\{howView\(fee\)\} \/>/)
  })
})

describe('everything links here', () => {
  it('every "?" explainer links to its own answer', () => {
    const ids = new Set(HOW_QUESTIONS.map((q) => q.id))
    for (const term of Object.keys(EXPLAINERS) as ExplainerTerm[]) expect(ids.has(EXPLAINER_HOW[term]), term).toBe(true)
    expect(code('components/shared/Explainer.tsx')).toMatch(/href=\{`\/how#\$\{EXPLAINER_HOW\[term\]\}`\}/)
  })
  it('the menu\'s More, the footer and the landing\'s How it works', () => {
    expect(HOW_IT_WORKS_HREF).toBe('/how')
    expect(MORE_NAV.some((i) => i.href === '/how')).toBe(true)
    expect(FOOTER_MORE.some((i) => i.href === '/how')).toBe(true)
    expect(code('components/landing/HowItWorks.tsx')).toMatch(/href=\{HOW_IT_WORKS_HREF\}/)
  })
})
