/**
 * Etap 14 Run B, commit 1 — the trust contexts, explained. How many there are is the registry's length (Etap 14e).
 *
 * - Each context has one line on when to choose it; the same line is on /domains, on the context's own
 *   list and in the trust dialog's picker.
 * - A context's list ranks agents, tools and skills together, by people (the tools and skills are the
 *   list's own items read); the landing still reads agents only.
 * - The older free-text topics are declared topics: small, under Details on an agent's page, and on
 *   /archive/topics. Nothing that counts reads them. The stats field `domains` keeps its name.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  CONTEXT_WHEN, contextWhen, kindsLine, CONTEXT_NOBODY, CONTEXT_NOBODY_YET, CONTEXTS_UNREAD, CONTEXT_ITEMS_UNREAD, DECLARED_TOPICS_TITLE, DECLARED_TOPICS_UNREAD,
  WORDS_NOT_ON_AGENT_SCREENS,
} from '../people-copy'
import type { AgentsPageView } from '../agents-page-types'
import type { AttestedEntry } from '../attestation-reader'
import type { ItemsRead } from '../item-tiles'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { TRUST_CONTEXTS } from '../trust-contexts'
import { contextSummaries, kindCounts, rankedHref, contextsInOrder } from '../landing-story'
import { declaredTopicsOf } from '../declared-topics'
import { ContextsOverview } from '../../components/trust/ContextsOverview'
import { ContextRanking } from '../../components/trust/ContextRanking'
import { DeclaredTopics } from '../../components/profile/DeclaredTopics'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const E18 = 10n ** 18n
const A = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const B = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C'
const C = '0xd04DF7710dB3B6448F89752784DA3caC839596a1'
const LUDA = '0x82d8'
const ARP = '0xa4b0'
const PDF = '0x9b3a'
const [, AI, KNOWLEDGE] = CANONICAL_DOMAINS_REGISTRY

const entry = (agentId: string, agentName: string, domain: (typeof CANONICAL_DOMAINS_REGISTRY)[number], wallets: string[]): AttestedEntry => ({
  agentId, agentName, domain, distinctAttesters: wallets.length, attesters: wallets,
  attesterStakes: wallets.map((wallet) => ({ wallet, shares: E18 / 100n, putInWei: E18 / 100n, since: 0 })), totalStake: BigInt(wallets.length) * E18 / 100n,
  opposeStake: 0n, againstStakes: [], distinctAgainst: 0, bothSides: [], positionCount: wallets.length, score: wallets.length * 10,
})

function view(): AgentsPageView {
  return {
    agentScore: { status: 'ok', junk: 0, fetched: 1, total: 1, truncated: false, rows: [{ term_id: LUDA, label: 'Luda', type: 'Thing', created_at: '2026-06-01T00:00:00Z' }] } as unknown as AgentsPageView['agentScore'],
    cohort: { status: 'ok', total: 0, truncated: false, agents: [] },
    attestations: new Map([[LUDA, [entry(LUDA, 'Luda', AI, [A]), entry(LUDA, 'Luda', KNOWLEDGE, [A])]]]),
    items: null, parts: [], unreachable: false,
  }
}

const items: ItemsRead = {
  items: [
    { id: ARP, address: 'github.com/intuition-box/ARP', kind: 'github-repo', group: null, atom: true },
    { id: PDF, address: 'github.com/anthropics/skills?skill=pdf', kind: 'github-skill', group: null, atom: true },
    // An item that is also a listed agent is counted once, as the agent.
    { id: LUDA, address: 'github.com/someone/luda', kind: 'github-repo', group: null, atom: true },
  ] as unknown as ItemsRead['items'],
  attestations: {
    [ARP]: [entry(ARP, 'github.com/intuition-box/ARP', AI, [B, C])],
    [PDF]: [entry(PDF, 'github.com/anthropics/skills?skill=pdf', AI, [C])],
    [LUDA]: [entry(LUDA, 'Luda', AI, [B])],
  },
}

describe('one line per context: when to choose it', () => {
  it('each context has its line, every line different, every line the same opening', () => {
    expect(TRUST_CONTEXTS.length).toBeGreaterThanOrEqual(8)
    const lines = TRUST_CONTEXTS.map((c) => contextWhen(c.label))
    for (const [i, l] of lines.entries()) {
      expect(l, TRUST_CONTEXTS[i].label).toMatch(/^Choose this when it worked for you on .+\.$/)
      for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(l!.toLowerCase(), w).not.toContain(w.toLowerCase())
    }
    expect(new Set(lines).size).toBe(TRUST_CONTEXTS.length)
    expect(Object.keys(CONTEXT_WHEN).sort()).toEqual(TRUST_CONTEXTS.map((c) => c.label).sort())
    expect(contextWhen('TypeScript')).toBeNull() // a declared topic is not a context
  })
  it('the trust dialog\'s picker carries the same line: on each option, and the chosen one under the grid', () => {
    const dialog = code('components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/\(picker \?\? \[\]\)\.map\(d => \([\s\S]*?title=\{contextWhen\(d\.label\)[\s\S]*?data-testid="context-option"/)
    expect(dialog).toMatch(/data-testid="context-option-when">\{contextWhen\(domain\.label\)\}/)
    // Names only in the grid (Etap 14e): an option draws its icon and its name, and nothing else.
    expect(dialog).toMatch(/<ContextIcon label=\{d\.label\}[^>]*\/>\{d\.label\}\s*<\/button>/)
  })
  it('the kinds line leaves the empty kinds out', () => {
    expect(kindsLine({ agent: 2, tool: 1, skill: 0 })).toBe('2 agents · 1 tool')
    expect(kindsLine({ agent: 0, tool: 0, skill: 3 })).toBe('3 skills')
    expect(kindsLine({ agent: 0, tool: 0, skill: 0 })).toBe('')
  })
})

describe('a context\'s list: agents, tools and skills, by people', () => {
  it('with the items: one list, people first, each with its kind; an item that is an agent counted once', () => {
    const ai = contextSummaries(view(), items)!.find((s) => s.context.label === 'AI / Coding')!
    expect(ai.agents.map((r) => [r.name, r.kind, r.people])).toEqual([
      ['github.com/intuition-box/ARP', 'tool', 2],
      ['github.com/anthropics/skills?skill=pdf', 'skill', 1],
      ['Luda', 'agent', 1],
    ])
    expect(ai.people).toBe(3) // A, B, C: distinct across agents, tools and skills
    expect(kindCounts(ai.agents)).toEqual({ agent: 1, tool: 1, skill: 1 })
    expect(rankedHref(ai.agents[0])).toBe(`/check/${ARP}`)
    expect(rankedHref(ai.agents[2])).toBe(`/agents?open=${LUDA}`)
    expect(ai.itemsUnread).toBeUndefined()
  })
  it('items not read: the agents are there, and the context says the tools and skills could not be read', () => {
    const ai = contextSummaries(view(), null)!.find((s) => s.context.label === 'AI / Coding')!
    expect(ai.agents.map((r) => r.name)).toEqual(['Luda'])
    expect(ai.itemsUnread).toBe(true)
    const html = renderToStaticMarkup(createElement(ContextRanking, { context: ai.context, summary: ai, readAt: null }))
    expect(html).toContain(CONTEXT_ITEMS_UNREAD)
  })
  it('the landing (no items asked): agents only, as before, no kind on a row', () => {
    const ai = contextSummaries(view())!.find((s) => s.context.label === 'AI / Coding')!
    expect(ai.agents).toHaveLength(1)
    expect('kind' in ai.agents[0]).toBe(false)
    expect('itemsUnread' in ai).toBe(false)
    expect(code('lib/landing-data.ts')).toMatch(/function contextsPart[\s\S]*?contextSummaries\(view\)/)
  })
  it('a row shows its kind and opens its own card', () => {
    const ai = contextSummaries(view(), items)!.find((s) => s.context.label === 'AI / Coding')!
    const html = renderToStaticMarkup(createElement(ContextRanking, { context: ai.context, summary: ai, readAt: null }))
    expect(html).toMatch(/data-kind="tool"[\s\S]*intuition-box\/ARP[\s\S]*>Tool</)
    expect(html).toContain(`href="/check/${ARP}"`)
    expect(html).toContain('3 people · 1 agent · 1 tool · 1 skill')
  })
})

describe('/domains: the trust contexts, explained', () => {
  const ok = { status: 'ok' as const, value: { summaries: contextSummaries(view(), items)!, featured: null, dataReadAt: '2026-12-14T10:00:00.000Z' } }
  it('a tile per context: icon, name, the line, people and kinds; an empty one invites', () => {
    const html = renderToStaticMarkup(createElement(ContextsOverview, { contexts: ok }))
    expect(html.match(/data-testid="context-tile"/g)).toHaveLength(TRUST_CONTEXTS.length)
    expect(html.match(/data-testid="context-when"/g)).toHaveLength(TRUST_CONTEXTS.length)
    // Etap 14e: the four added ones are there under their shown names, each with its line.
    for (const slug of ['design-creative', 'payments-commerce', 'infrastructure-data', 'automation-browser']) expect(html).toContain(`data-context="${slug}"`)
    expect(html).toContain(CONTEXT_WHEN['Payments / Commerce'])
    expect(html).toContain(CONTEXT_WHEN['AI / Coding'])
    expect(html).toMatch(/data-context="ai-coding"[\s\S]*?3 people<\/span> · 1 agent · 1 tool · 1 skill/)
    expect(html).toMatch(/data-context="knowledge-productivity"[\s\S]*?1 person<\/span> · 1 agent/)
    expect(html).toContain(CONTEXT_NOBODY_YET.line)
    expect(html).toContain('data-page-purpose')
  })
  it('Etap 14c: the contexts with people first, most people first; the rest after them, muted, in the registry\'s order', () => {
    const html = renderToStaticMarkup(createElement(ContextsOverview, { contexts: ok }))
    // Knowledge / Productivity comes after Crypto / Onchain in the registry; with people, it is drawn before.
    expect(TRUST_CONTEXTS.findIndex((c) => c.slug === 'crypto-onchain')).toBeLessThan(TRUST_CONTEXTS.findIndex((c) => c.slug === 'knowledge-productivity'))
    const at = (slug: string) => html.indexOf(`data-context="${slug}"`)
    expect(at('ai-coding')).toBeLessThan(at('knowledge-productivity'))
    expect(at('knowledge-productivity')).toBeLessThan(at('crypto-onchain'))
    expect(html.match(/data-quiet="true"/g)).toHaveLength(TRUST_CONTEXTS.length - 2)
    // The muted ones keep the registry's order: the four of Etap 14e after the first eight.
    expect(at('safety-identity')).toBeLessThan(at('design-creative'))
    expect(at('design-creative')).toBeLessThan(at('automation-browser'))
    expect(html).not.toMatch(/data-people="[1-9]\d*" data-quiet/)
    const s = (people: number, i: number) => ({ people, i })
    const order = contextsInOrder([s(0, 0), s(1, 1), s(3, 2), s(1, 3), s(0, 4)])
    expect(order.spoken.map((x) => x.i)).toEqual([2, 1, 3])
    expect(order.quiet.map((x) => x.i)).toEqual([0, 4])
    expect(CONTEXT_NOBODY_YET).toEqual({ line: 'Nobody has spoken here yet.', cta: 'Be the first.' })
  })
  it('a failed read: no tile, no zero', () => {
    const html = renderToStaticMarkup(createElement(ContextsOverview, { contexts: { status: 'failed' } }))
    expect(html).toContain(CONTEXTS_UNREAD)
    expect(html).not.toContain('context-tile')
    expect(html).not.toMatch(/\b0 people\b/)
  })
  it('the page holds no declared topic: they are on /archive/topics', () => {
    expect(code('app/domains/page.tsx')).not.toMatch(/topics-client|DomainsClient|DOMAINS_TAGS/)
    expect(code('components/trust/ContextsOverview.tsx')).not.toMatch(/fetchDomainTriples|aggregateDomains/)
  })
})

describe('declared topics: small, under Details, never counted', () => {
  it('one list from both sources, each once, in read order; a failed read says so', () => {
    expect(declaredTopicsOf({ skills: ['TypeScript', 'React', 'typescript'] })).toEqual({ kind: 'topics', topics: ['TypeScript', 'React'] })
    expect(declaredTopicsOf({ skills: [], categories: [] })).toEqual({ kind: 'none' })
    expect(declaredTopicsOf({})).toEqual({ kind: 'none' })
    expect(declaredTopicsOf({ skills: ['React'], categories: null })).toEqual({ kind: 'unread' })
    const html = renderToStaticMarkup(createElement(DeclaredTopics, { skills: ['TypeScript'] }))
    expect(html).toContain(DECLARED_TOPICS_TITLE)
    expect(html).toContain('TypeScript')
    expect(renderToStaticMarkup(createElement(DeclaredTopics, { skills: null }))).toContain(DECLARED_TOPICS_UNREAD)
    expect(renderToStaticMarkup(createElement(DeclaredTopics, { skills: [] }))).toBe('')
  })
  it('on both agent surfaces, only inside Details; the older chips and the skill breakdown are gone from them', () => {
    for (const f of ['app/agents/agents-client.tsx', 'app/agents/[id]/page.tsx']) {
      const src = code(f)
      expect(src, f).not.toMatch(/<DeclaredDomains|<SkillBreakdown|<AgentRadar/)
      const outside = src.replace(/<AgentDetails[\s\S]*?<\/AgentDetails>/g, '')
      expect(outside, f).not.toMatch(/<DeclaredTopics/)
      expect(src, f).toMatch(/<AgentDetails[\s\S]*?<DeclaredTopics[\s\S]*?<\/AgentDetails>/)
    }
  })
  it('nothing that counts reads them, and the stats field keeps its name and meaning', () => {
    for (const f of ['lib/agent-tier.ts', 'lib/trust-gate.ts', 'lib/attestation-reader.ts', 'lib/agent-profile.ts', 'lib/gate-any-id.ts']) {
      expect(read(f), f).not.toMatch(/declared-topics/)
    }
    expect(code('lib/api-data.ts')).toMatch(/domains: domains \? domains\.length : null/)
  })
})
