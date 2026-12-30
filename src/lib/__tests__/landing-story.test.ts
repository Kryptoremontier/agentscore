/**
 * The story, built from real data (Etap 8b), and the home page that says one thing per screen (2026-12-30).
 *
 * Home: Hero (headline, one field, the map, one button) → the config box → How it works in three short
 * steps → the closing block. /how: Trust over time (a live card for one real agent) and Trust contexts.
 * /docs: Agents ask first (a real should_i_trust answer).
 * These are the source and render guards; the harness checks the phone first screen (headline, the
 * field and the middle of the living map, Etap 16 run 1d) and shoots each section (tests/e2e/screenshots.spec.ts).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  STORY_HEADLINE, STORY_SUB, STORY_STEPS, STORY_SECTIONS, HOME_CONFIG_BUTTON, LANDING_CTA_CHECK, LANDING_DOOR_BUILDER, LANDING_DOOR_ASK_FIRST, HOW_TITLE, CLOSING_HEADLINE, CLOSING_REASSURE, CLOSING_PILL,
  FOOTER_BRAND, CONTEXT_EMPTY, FIRST_TRUST_NOTE, OVER_TIME_EVERY, OVER_TIME_UNREAD, GATE_UNREAD, GATE_LIVE_LINK, CONTEXTS_UNREAD, contextsFeatured, contextsOpenLine,
} from '../people-copy'
import type { AgentsPageView } from '../agents-page-types'
import type { AttestedEntry } from '../attestation-reader'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { contextSummaries, featuredContext, agentsByPeople, topByPeople, pickStoryAgent, initialsOf } from '../landing-story'
import { TRUST_CONTEXTS, contextSlug, contextBySlug, contextHref } from '../trust-contexts'
import { curveGeometry, isFirstTrust, shouldDrawCurve, sortEvents, trustSteps, MIN_CHART_EVENTS, type TrustEvent } from '../trust-events-view'
import { AGENT_TIER_DISPLAY } from '../agent-tier'
import { TrustOverTimeCard, TrustOverTimeUnread } from '../../components/trust/TrustOverTimeCard'
import { gateCallLine, GateExample } from '../../components/landing/GateExample'
import { gatePolicyQuery } from '../gate-page'
import { TrustContexts, TrustContextsBody } from '../../components/landing/TrustContexts'
import { FOOTER_COLUMNS } from '../../components/layout/Footer'
import { MOVED_SECTIONS } from '../moved-sections'
import { TrustOverTime } from '../../components/landing/TrustOverTime'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const E18 = 10n ** 18n
const KRYPTO = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const CCA0 = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C'
const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
const DACKIE = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
const [CRYPTO, AI, KNOWLEDGE, SOCIAL] = CANONICAL_DOMAINS_REGISTRY

const entry = (agentId: string, agentName: string, domain: (typeof CANONICAL_DOMAINS_REGISTRY)[number], stakes: Array<[string, bigint]>): AttestedEntry => ({
  agentId, agentName, domain, distinctAttesters: stakes.filter(([, s]) => s > 0n).length, attesters: stakes.map(([w]) => w),
  attesterStakes: stakes.map(([wallet, shares]) => ({ wallet, shares, putInWei: shares, since: 0 })), totalStake: stakes.reduce((a, [, s]) => a + s, 0n),
  opposeStake: 0n, againstStakes: [], distinctAgainst: 0, bothSides: [], positionCount: stakes.length, score: stakes.length * 10,
})

/** The live shape on 2026-11-15: Luda (2 people, 3 contexts), Captain Dackie (1, Crypto / Onchain), OPEN CLAW (nobody). */
function view(over: Partial<AgentsPageView> = {}): AgentsPageView {
  return {
    agentScore: {
      status: 'ok', junk: 0, fetched: 3, total: 3, truncated: false,
      rows: [
        { term_id: LUDA, label: 'Luda', type: 'Thing', created_at: '2026-06-01T00:00:00Z' },
        { term_id: '0xopenclaw', label: 'OPEN CLAW', type: 'Thing', created_at: '2026-02-18T00:00:00Z' },
      ],
    } as unknown as AgentsPageView['agentScore'],
    cohort: { status: 'ok', total: 1, truncated: false, agents: [{ termId: DACKIE, label: 'Captain Dackie', createdAt: '2026-03-01T00:00:00Z' }] },
    attestations: new Map([
      [LUDA, [
        entry(LUDA, 'Luda', KNOWLEDGE, [[KRYPTO, 3069n * E18 / 100000n]]),
        entry(LUDA, 'Luda', SOCIAL, [[CCA0, 495n * E18 / 100000n]]),
        entry(LUDA, 'Luda', AI, [[KRYPTO, 99n * E18 / 10000n]]),
      ]],
      [DACKIE, [entry(DACKIE, 'Captain Dackie', CRYPTO, [[KRYPTO, 99n * E18 / 10000n]])]],
      ['0xopenclaw', []],
      // An atom the list doesn't show (junk-filtered): never counted.
      ['0xjunk', [entry('0xjunk', 'test fixture', CRYPTO, [[CCA0, E18]])]],
    ]),
    items: null, parts: [], unreachable: false,
    ...over,
  }
}

const ev = (wallet: string, context: string, at: string, tripleId = `0x${context.length}${at.slice(5, 7)}`): TrustEvent => ({ wallet, ens: null, context, at, tripleId })
const LUDA_EVENTS = [
  ev(KRYPTO, 'Knowledge / Productivity', '2026-07-11T05:58:16+00:00', '0x54c6'),
  ev(CCA0, 'Social', '2026-10-01T21:06:16+00:00', '0x8e7d'),
  ev(KRYPTO, 'AI / Coding', '2026-10-18T10:48:18+00:00', '0xad49'),
]

describe('the page: one thing per screen (2026-12-30)', () => {
  it('Hero → the config box → How it works → the closing block, and nothing else', () => {
    const page = code('app/page.tsx')
    const order = ['<Hero maps={', '<ConfigDoor />', '<HowItWorks />', '<CTA />'].map((t) => page.indexOf(t))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // The page's own blocks are those four (and the one that sends an older anchor on, which draws nothing).
    expect([...page.matchAll(/<([A-Z]\w+)/g)].map((m) => m[1])).toEqual(['MovedSections', 'Hero', 'ConfigDoor', 'HowItWorks', 'CTA'])
    for (const gone of ['FeaturedAgents', 'Features', 'ForDevelopers', 'ExampleAgentCard']) {
      expect(existsSync(path.join(SRC, `components/landing/${gone}.tsx`)), gone).toBe(false)
    }
  })
  it('under the map there is one button, to the config box, and no other way out', () => {
    const hero = code('components/landing/Hero.tsx')
    const under = hero.slice(hero.indexOf('<HomeMap maps={maps} />'))
    expect(under.match(/<(a|button|Link)\b/g)).toEqual(['<a'])
    expect(under).toMatch(/<a href="#config-door" className="btn-secondary[^"]*" data-testid="story-config">\s*\{HOME_CONFIG_BUTTON\}/)
    expect(HOME_CONFIG_BUTTON).toBe('Check your agent’s config')
    expect(read('components/landing/ConfigDoor.tsx')).toMatch(/id="config-door"/)
  })
  it('the four links that stood under the map are in the footer, with the same addresses', () => {
    const start = FOOTER_COLUMNS[0]
    expect(start.heading).toBe('Start')
    expect(start.items.map((i) => [i.label, i.href])).toEqual([
      [LANDING_CTA_CHECK, '/check'], [HOW_TITLE, '/how'], [LANDING_DOOR_BUILDER, '/check?builder=1'], [LANDING_DOOR_ASK_FIRST, '/docs#ask-first'],
    ])
  })
  it('nothing is deleted: the three sections stand on /how and /docs, and an older anchor leads there', () => {
    const how = code('app/how/page.tsx')
    expect(how.indexOf('<HowPageView')).toBeLessThan(how.indexOf('<TrustOverTime '))
    expect(how.indexOf('<TrustOverTime ')).toBeLessThan(how.indexOf('<TrustContexts '))
    expect(code('app/docs/layout.tsx')).toMatch(/<GateExample gate=\{await getLandingGate\(\)\} \/>/)
    expect(code('app/docs/page.tsx')).toMatch(/<LiveGate \/>/)
    expect(code('app/docs/page.tsx')).toMatch(/hash === LIVE_GATE_ANCHOR/)
    expect(MOVED_SECTIONS).toEqual({ 'trust-over-time': '/how#trust-over-time', 'trust-contexts': '/how#trusted-for', 'agents-ask-first': '/docs#agents-ask-first' })
    expect(read('components/landing/TrustOverTime.tsx')).toMatch(/id="trust-over-time"/)
    expect(read('components/landing/TrustContexts.tsx')).toMatch(/id="trusted-for"/)
    expect(read('components/how/HowPage.tsx')).toMatch(/\['trust-over-time', [\s\S]*\['trusted-for', /)
  })
  it('rendered on the server and regenerated (ISR); fetches never land in Next\'s data cache', () => {
    const page = read('app/page.tsx')
    expect(page).toMatch(/export const dynamic = 'force-static'/)
    expect(page).toMatch(/export const revalidate = 120/)
    expect(page).toMatch(/export const fetchCache = 'default-no-store'/)
    expect(page).toMatch(/const maps = await readHomeMaps\(\)/)
    // The home page reads nothing it no longer shows; the pages that show it regenerate as it did.
    expect(page).not.toMatch(/landing-data'|getLandingData/)
    for (const f of ['app/how/page.tsx', 'app/docs/layout.tsx']) {
      expect(read(f), f).toMatch(/export const dynamic = 'force-static'/)
      expect(read(f), f).toMatch(/export const fetchCache = 'default-no-store'/)
      expect(read(f), f).not.toMatch(/'use client'/)
    }
    expect(page).not.toMatch(/'use client'/)
  })
  it('the sections are server components; only the living map and its field are client ones, and the map asks nobody anything (Etap 16, run 1d)', () => {
    expect(read('components/landing/HomeMap.tsx')).toMatch(/^'use client'/)
    expect(code('components/landing/HomeMap.tsx')).not.toMatch(/fetch\(|axios|useQuery|map-client|map-home-data|map-address/)
    for (const f of ['Hero', 'HowItWorks', 'TrustOverTime', 'GateExample', 'TrustContexts', 'CTA', 'story-parts']) {
      expect(read(`components/landing/${f}.tsx`), f).not.toMatch(/^'use client'/m)
    }
    expect(read('components/trust/TrustOverTimeCard.tsx')).not.toMatch(/^'use client'|useState|useEffect/m)
    expect(read('components/layout/Footer.tsx')).not.toMatch(/^'use client'/m)
  })
  it('the first screen is one column that no child can widen: equal margins on a phone (the harness measures them)', () => {
    const hero = code('components/landing/Hero.tsx')
    // `grid-cols-1` is `minmax(0, 1fr)`; a bare grid's column is as wide as its widest child's longest line.
    expect(hero).toMatch(/className="[^"]*\bgrid\b[^"]*\bgrid-cols-1\b[^"]*\bxl:grid-cols-2\b/)
  })
  it('each section has a mono eyebrow; no number, since they are on three pages', () => {
    expect(Object.values(STORY_SECTIONS).map((s) => s.label)).toEqual(['How it works', 'Trust over time', 'Agents ask first', 'Trust contexts'])
  })
})

describe('the copy (from the spec)', () => {
  it('hero: headline with "real people" on the accent block, one line', () => {
    expect(`${STORY_HEADLINE.before} ${STORY_HEADLINE.accent}${STORY_HEADLINE.after}`.toUpperCase()).toBe('AI AGENTS, TRUSTED BY REAL PEOPLE.')
    expect(STORY_SUB).toBe('See what your agent runs on, and who says it works.')
    const hero = code('components/landing/Hero.tsx')
    expect(hero).toMatch(/<AccentBlock>\{STORY_HEADLINE\.accent\}<\/AccentBlock>/)
    expect(read('components/landing/HowItWorks.tsx')).toMatch(/id="how-it-works"/)
  })
  it('three short steps, one or two short sentences each — should_i_trust printed as code', () => {
    expect(STORY_STEPS.map((s) => `${s.num} ${s.title}`)).toEqual(['01 Look it up', '02 Trust it', '03 Agents ask'])
    expect(STORY_STEPS[0].line).toBe('Type an address. See what it runs on, and who says it works.')
    expect(STORY_STEPS[1].line).toBe('Used it? Say if it worked, and for what.')
    expect(`${STORY_STEPS[2].line} ${STORY_STEPS[2].code}`).toBe('Before an agent uses a tool, it asks should_i_trust')
  })
  it('closing block and footer', () => {
    expect(`${CLOSING_HEADLINE.before} ${CLOSING_HEADLINE.accent} ${CLOSING_HEADLINE.after}`.toUpperCase()).toBe('YOUR AGENT NEEDS PEOPLE WHO TRUST IT.')
    expect(CLOSING_REASSURE).toBe('Free on Intuition Testnet · Bring one agent you’ve used')
    expect(CLOSING_PILL.toUpperCase()).toBe('TESTNET BETA')
    expect(FOOTER_BRAND).toBe('Built on Intuition.')
    const footer = read('components/layout/Footer.tsx')
    for (const label of ['Docs', 'GitHub', 'llms.txt', 'MCP', 'X']) expect(footer).toContain(`label: '${label}'`)
    expect(footer).toMatch(/heading: 'Start'[\s\S]*heading: 'Build'[\s\S]*heading: 'Connect'/)
  })
  it('no earn / buy / sell / gains pitch, and none of Intuition\'s brand words or colours', () => {
    const pitch = /\bearn\b|\bbuy\b|\bsell\b|\bgains?\b|tradeable|Bonding Curve|market sentiment/i
    const theirs = /lime|#c6f|#bef264|#a3e635|THE BEST THINGS IN LIFE|Spot it|Grow with it|EARLY ACCESS/i
    for (const f of ['Hero', 'HowItWorks', 'TrustOverTime', 'GateExample', 'TrustContexts', 'CTA', 'story-parts']) {
      expect(code(`components/landing/${f}.tsx`), f).not.toMatch(pitch)
      expect(read(`components/landing/${f}.tsx`), f).not.toMatch(theirs)
    }
  })
})

describe('trust contexts (lib/trust-contexts.ts, lib/landing-story.ts)', () => {
  it('every context has a URL slug; /domains?context=<slug>', () => {
    expect(TRUST_CONTEXTS.map((c) => c.slug)).toEqual([
      'crypto-onchain', 'ai-coding', 'knowledge-productivity', 'social', 'entertainment', 'agriculture', 'energy', 'safety-identity',
      // Etap 14e: after the first eight, whose slugs and order are unchanged.
      'design-creative', 'payments-commerce', 'infrastructure-data', 'automation-browser',
    ])
    // The slug of the atom's own label is read too.
    expect(contextBySlug('payment')?.label).toBe('Payments / Commerce')
    expect(contextBySlug('design')?.slug).toBe('design-creative')
    expect(contextSlug('Knowledge / Productivity')).toBe('knowledge-productivity')
    expect(contextBySlug('crypto-onchain')?.label).toBe('Crypto / Onchain')
    expect(contextBySlug('nope')).toBeNull()
    expect(contextHref(TRUST_CONTEXTS[0])).toBe('/domains?context=crypto-onchain')
  })
  it('per context: distinct people, agents ranked by people; junk never counted; empty contexts kept', () => {
    const s = contextSummaries(view())!
    expect(s).toHaveLength(TRUST_CONTEXTS.length)
    const by = Object.fromEntries(s.map((x) => [x.context.slug, x]))
    expect(by['crypto-onchain'].people).toBe(1) // Dackie's one person; the junk atom's wallet is not counted
    expect(by['crypto-onchain'].agents.map((a) => a.name)).toEqual(['Captain Dackie'])
    expect(by['knowledge-productivity'].agents.map((a) => [a.name, a.people])).toEqual([['Luda', 1]])
    expect(by.energy.people).toBe(0)
    expect(by.energy.agents).toEqual([])
  })
  it('the featured context: most people, then most agents, then most tTRUST — Knowledge / Productivity today', () => {
    expect(featuredContext(contextSummaries(view())!)?.context.label).toBe('Knowledge / Productivity')
    const empty = view({ attestations: new Map() })
    expect(featuredContext(contextSummaries(empty)!)).toBeNull()
  })
  it('a failed attestation read is unknown: no summaries at all, never a grid of empty contexts', () => {
    expect(contextSummaries(view({ attestations: null }))).toBeNull()
  })
  it('a ranked list orders by distinct people first', () => {
    const v = view()
    v.attestations!.set(DACKIE, [entry(DACKIE, 'Captain Dackie', KNOWLEDGE, [[KRYPTO, 1n], [CCA0, 1n]])])
    const k = contextSummaries(v)!.find((x) => x.context.slug === 'knowledge-productivity')!
    expect(k.agents.map((a) => a.name)).toEqual(['Captain Dackie', 'Luda']) // 2 people beat 1 with far more tTRUST
  })
})

describe('the story agent: most people, a tie to the oldest trust event', () => {
  it('Luda has the most distinct people (2) today', () => {
    expect(agentsByPeople(view()).map((a) => [a.name, a.people])).toEqual([['Luda', 2], ['Captain Dackie', 1]])
    expect(topByPeople(agentsByPeople(view())).map((a) => a.name)).toEqual(['Luda'])
  })
  it('a tie goes to the oldest first trust event; an unread history can\'t win the tie', () => {
    const tied = [{ id: 'a', people: 2 }, { id: 'b', people: 2 }]
    expect(pickStoryAgent(tied, new Map([['a', '2026-10-01T00:00:00Z'], ['b', '2026-07-11T00:00:00Z']]))?.id).toBe('b')
    expect(pickStoryAgent(tied, new Map([['a', '2026-10-01T00:00:00Z'], ['b', null]]))?.id).toBe('a')
    expect(pickStoryAgent(tied, new Map())?.id).toBe('a')
    expect(pickStoryAgent([], new Map())).toBeNull()
  })
  it('initials for the tile', () => {
    expect(initialsOf('Captain Dackie')).toBe('CD')
    expect(initialsOf('Luda')).toBe('LU')
    expect(initialsOf('OPEN CLAW')).toBe('OC')
  })
})

describe('trust over time: the curve only from 3 events, never through 2 points', () => {
  it('MIN_CHART_EVENTS is 3; 0, 1 and 2 events draw no curve', () => {
    expect(MIN_CHART_EVENTS).toBe(3)
    expect([0, 1, 2, 3].map((n) => shouldDrawCurve(LUDA_EVENTS.slice(0, n)))).toEqual([false, false, false, true])
  })
  it('the running count, oldest first; steps, not slopes; ends at now', () => {
    expect(trustSteps([...LUDA_EVENTS].reverse()).map((s) => s.count)).toEqual([1, 2, 3])
    const g = curveGeometry(LUDA_EVENTS, '2026-11-15T00:00:00Z', 520, 200)
    expect(g.dots).toHaveLength(3)
    expect(g.top).toBe(3)
    expect(g.line).not.toMatch(/ L /) // horizontal and vertical moves only
    expect(g.line.startsWith(`M ${g.startX} `)).toBe(true)
    expect(g.line.endsWith(`H ${g.endX}`)).toBe(true)
  })
  it('the first trust in AgentScore\'s history is marked only when the data says so', () => {
    const first = { wallet: KRYPTO.toLowerCase(), tripleId: '0x54C6', at: '2026-07-11T05:58:16+00:00' }
    expect(isFirstTrust(LUDA_EVENTS[0], first)).toBe(true)
    expect(isFirstTrust(LUDA_EVENTS[2], first)).toBe(false)
    expect(isFirstTrust(LUDA_EVENTS[0], null)).toBe(false)
    expect(sortEvents([LUDA_EVENTS[2], LUDA_EVENTS[0]])[0]).toBe(LUDA_EVENTS[0])
  })
})

describe('the card renders each state honestly', () => {
  const props = {
    agentId: LUDA, agentName: 'Luda', names: { [KRYPTO.toLowerCase()]: 'kryptoremontier.eth' }, first: null, people: 2,
    tier: { display: AGENT_TIER_DISPLAY.unverified, attesters: 2 }, readAt: '2026-11-15T10:00:00.000Z', now: '2026-11-15T10:00:00.000Z',
  }
  it('3 events: the curve, three numbered events, the big number, the tier chip and the age', () => {
    const html = renderToStaticMarkup(createElement(TrustOverTimeCard, { ...props, events: LUDA_EVENTS, first: { wallet: KRYPTO, tripleId: '0x54c6', at: LUDA_EVENTS[0].at } }))
    expect(html).toContain('data-curve="yes"')
    expect(html.match(/data-testid="trust-event"/g)).toHaveLength(3)
    expect(html).toMatch(/>01<[\s\S]*kryptoremontier\.eth[\s\S]*trusted <span[^>]*>Luda<\/span> for <span[^>]*>Knowledge \/ Productivity<\/span>[\s\S]*Jul 11, 2026/)
    expect(html).toContain(FIRST_TRUST_NOTE)
    expect(html.match(/data-testid="first-trust"/g)).toHaveLength(1)
    expect(html).toMatch(/data-testid="people-number"><span[^>]*>2<\/span> <span[^>]*>people trust it<\/span>/)
    expect(html).toContain('2 of 3 people needed to verify')
    expect(html).toContain('data-testid="data-age"')
  })
  it('2 events: no chart; the heading says "Every trust event so far" and the list follows (Etap 12f: no note about the curve)', () => {
    const html = renderToStaticMarkup(createElement(TrustOverTimeCard, { ...props, events: LUDA_EVENTS.slice(0, 2) }))
    expect(html).toContain('data-curve="no"')
    expect(html).not.toContain('<svg viewBox="0 0 520 200"')
    expect(OVER_TIME_EVERY).toBe('Every trust event so far')
    expect(html).toMatch(new RegExp(`data-testid="trust-over-time-heading">${OVER_TIME_EVERY}<`))
    expect(html).not.toMatch(/no curve|Fewer than 3/)
    expect(html.match(/data-testid="trust-event"/g)).toHaveLength(2)
  })
  it('more than 5 events: the latest 5, numbered by their place in the whole history', () => {
    const many = Array.from({ length: 7 }, (_, i) => ev(`0x${String(i).padStart(40, '0')}`, 'Social', `2026-0${i + 1}-01T00:00:00Z`, `0x${i}`))
    const html = renderToStaticMarkup(createElement(TrustOverTimeCard, { ...props, events: many }))
    expect(html.match(/data-testid="trust-event"/g)).toHaveLength(5)
    expect(html).toMatch(/>03<[\s\S]*>07</)
    expect(html).not.toMatch(/>02</)
    expect(html).toContain('Showing the latest 5 of 7')
  })
  it('a failed read: the honest error, never a placeholder card', () => {
    const html = renderToStaticMarkup(createElement(TrustOverTimeUnread))
    expect(html).toContain(OVER_TIME_UNREAD)
    expect(html).toContain('data-state="failed"')
    expect(html).not.toContain('data-testid="trust-event"')
    expect(renderToStaticMarkup(createElement(TrustOverTime, { story: { status: 'failed' }, now: props.now }))).toContain(OVER_TIME_UNREAD)
  })
  it('the tier unread: says so, never a default "Unverified"', () => {
    const html = renderToStaticMarkup(createElement(TrustOverTimeCard, { ...props, events: LUDA_EVENTS, tier: null }))
    expect(html).toContain('Tier unavailable')
    expect(html).not.toContain('>Unverified<')
  })
})

describe('the gate on /docs, from a real answer about a real tool', () => {
  it('the call as a reader writes it: the tool by its address', () => {
    expect(gateCallLine('github.com/intuition-box/ARP', { minPeople: 1 })).toBe('should_i_trust({ address: "github.com/intuition-box/ARP", minPeople: 1 })')
    expect(gateCallLine('github.com/owner/repo', { minPeople: 2, area: 'AI / Coding' })).toBe('should_i_trust({ address: "github.com/owner/repo", minPeople: 2, area: "AI / Coding" })')
  })
  it('the address is a real one from the seed list, and the policy is one person under the gate\'s own age rule', async () => {
    const { LANDING_GATE_ADDRESS, LANDING_GATE_POLICY } = await import('../landing-data')
    const { SEED_ITEMS } = await import('../seed-items')
    expect(SEED_ITEMS.map((i) => i.address)).toContain(LANDING_GATE_ADDRESS)
    expect(LANDING_GATE_POLICY).toEqual({ minPeople: 1 })
  })
  it('the answer is the gate\'s own JSON (people and dataAgeSeconds in it), from trustGateFor on the server — never hand-typed', () => {
    const person = { name: 'ada.eth', wallet: '0x00000000000000000000000000000000000000Ad', side: 'trust' as const, context: 'AI / Coding', since: '2026-12-08T10:00:00.000Z', counts: false, countsFrom: '2026-12-15T10:00:00.000Z' }
    const answer = {
      decision: 'deny' as const, reason: 'No one counts yet; your policy needs at least 1.', tier: 'unverified' as const,
      peopleVouching: 0, peoplePending: 1, areas: [], policy: { minPeople: 1, minAgeDays: 7 },
      meta: { dataAgeSeconds: 12, dataReadAt: '2026-12-09T10:00:00.000Z' },
      summary: '1 person trusts it for AI / Coding and does not count yet.', signal: 'pending' as const, people: [person], peopleMore: 0, sayUrl: null, peopleYouTrust: null, subject: null,
      agentId: null, usage: null,
      disputed: false, peopleAgainst: 0, peopleAgainstPending: 0, areasAgainst: [],
    }
    const html = renderToStaticMarkup(createElement(GateExample, { gate: { status: 'ok', value: { address: 'github.com/owner/repo', policy: { minPeople: 1 }, answer } } }))
    expect(html).toContain('&quot;dataAgeSeconds&quot;: 12')
    expect(html).toContain('&quot;decision&quot;: &quot;deny&quot;')
    expect(html).toContain('&quot;people&quot;: [')
    expect(html).toContain('&quot;name&quot;: &quot;ada.eth&quot;')
    expect(html).toContain('should_i_trust({ address: &quot;github.com/owner/repo&quot;, minPeople: 1 })')
    expect(html).toMatch(/data-testid="gate-example"[^>]*data-people="1"/)
    // One link to the live page, with the same address and the same policy.
    const live = html.match(/<a[^>]*data-testid="gate-example-live"[^>]*>/)![0]
    expect(live).toContain('href="/gate?q=github.com/owner/repo&amp;minPeople=1"')
    expect(html.slice(html.indexOf(live))).toContain(GATE_LIVE_LINK)
    const data = code('lib/landing-data.ts')
    expect(data).toMatch(/runWithReadLedger\(\(\) => trustGateFor\(LANDING_GATE_ADDRESS, LANDING_GATE_POLICY\)\)/)
    // An `unknown` answer is a failed read: the section shows the error, not the answer.
    expect(data).toMatch(/answer\.value\.decision === 'unknown'\) return \{ status: 'failed' \}/)
    expect(read('components/landing/GateExample.tsx')).not.toMatch(/"decision"|'allow'/)
  })
  it('the policy in code is the policy in the live page\'s address', () => {
    expect(gatePolicyQuery({ minPeople: 1 })).toBe('minPeople=1')
    expect(gatePolicyQuery({ minPeople: 2, area: 'AI / Coding', minAgeDays: 0 })).toBe('minPeople=2&area=AI+%2F+Coding&minAgeDays=0')
    expect(gatePolicyQuery({ minTier: 'verified' })).toBe('minTier=verified')
  })
  it('a failed answer says so', () => {
    expect(renderToStaticMarkup(createElement(GateExample, { gate: { status: 'failed' } }))).toContain(GATE_UNREAD)
  })
})

describe('the contexts grid — honest emptiness (Etap 9)', () => {
  it('on /how: only the contexts someone trusts an agent for, then one line for the rest, linking to the full grid', () => {
    const summaries = contextSummaries(view())!
    const html = renderToStaticMarkup(createElement(TrustContexts, { contexts: { status: 'ok', value: { summaries, featured: featuredContext(summaries), dataReadAt: '2026-11-15T10:00:00.000Z' } } }))
    const trusted = summaries.filter((s) => s.people > 0)
    expect(trusted.length).toBeGreaterThan(0)
    expect(trusted.length).toBeLessThan(TRUST_CONTEXTS.length)
    expect(html.match(/data-testid="context-tile"/g)).toHaveLength(trusted.length)
    for (const s of trusted) expect(html).toContain(`href="/domains?context=${s.context.slug}"`)
    expect(html).not.toContain('data-people="0"') // no empty tile here
    expect(html).not.toContain('href="/domains?context=energy"')
    const open = TRUST_CONTEXTS.length - trusted.length
    expect(html).toMatch(new RegExp(`data-testid="contexts-open"><a[^>]*href="/domains"[^>]*>${open} more trust contexts are open\\. <span[^>]*>Be the first\\.</span>`))
    expect(contextsOpenLine(4, 4)).toBe('4 more trust contexts are open.')
    expect(contextsOpenLine(1, 7)).toBe('1 more trust context is open.')
    expect(contextsOpenLine(8, 0)).toBe('8 trust contexts are open.')
    expect(html).toContain(contextsFeatured('Knowledge / Productivity'))
    expect(html).toMatch(/>LU<[\s\S]*Luda[\s\S]*1 person trusts it/)
    expect(CONTEXT_EMPTY).toEqual({ line: 'No one trusts an agent here yet.', cta: 'Be the first.' })
  })
  it('/domains keeps the full grid: a tile per context, an empty one says "Be the first." — never hidden there', () => {
    const summaries = contextSummaries(view())!
    const html = renderToStaticMarkup(createElement(TrustContextsBody, { contexts: { status: 'ok', value: { summaries, featured: featuredContext(summaries), dataReadAt: '2026-11-15T10:00:00.000Z' } } }))
    expect(html.match(/data-testid="context-tile"/g)).toHaveLength(TRUST_CONTEXTS.length)
    expect(html).toContain('href="/domains?context=energy"')
    expect(html).toMatch(/data-context="energy" data-people="0"[\s\S]*?No one trusts an agent here yet\.[\s\S]*?Be the first\./)
    expect(html).not.toContain('data-testid="contexts-open"')
  })
  it('nobody trusts any agent yet → no tiles, the line counts every context', () => {
    const summaries = contextSummaries(view())!.map((s) => ({ ...s, people: 0, stakeWei: 0n, agents: [] }))
    const html = renderToStaticMarkup(createElement(TrustContexts, { contexts: { status: 'ok', value: { summaries, featured: null, dataReadAt: '2026-11-15T10:00:00.000Z' } } }))
    expect(html).not.toContain('data-testid="context-tile"')
    expect(html).toContain(`${TRUST_CONTEXTS.length} trust contexts are open.`)
  })
  it('a failed read says so — no tiles drawn as if empty', () => {
    const html = renderToStaticMarkup(createElement(TrustContexts, { contexts: { status: 'failed' } }))
    expect(html).toContain(CONTEXTS_UNREAD)
    expect(html).not.toContain('data-testid="context-tile"')
  })
})

describe('getLandingData and getLandingGate: a failed read is a failed part, never an empty one', () => {
  beforeEach(() => { vi.resetModules() })
  it('the list unreachable → every live part failed', async () => {
    vi.doMock('../agents-page-data', () => ({ getAgentsPageData: async () => { throw new Error('down') } }))
    vi.doMock('../gate-any-id', () => ({ trustGateFor: async () => { throw new Error('down') } }))
    const { getLandingData, getLandingGate } = await import('../landing-data')
    expect(await getLandingData()).toEqual({ contexts: { status: 'failed' }, story: { status: 'failed' } })
    expect(await getLandingGate()).toEqual({ status: 'failed' })
    vi.doUnmock('../agents-page-data')
    vi.doUnmock('../gate-any-id')
  })
  it('the gate example is its own read: it stands when the list is down, and an `unknown` is never shown as an example', async () => {
    vi.doMock('../agents-page-data', () => ({ getAgentsPageData: async () => { throw new Error('down') } }))
    const asked: unknown[][] = []
    let decision = 'deny'
    vi.doMock('../gate-any-id', () => ({ trustGateFor: async (...a: unknown[]) => { asked.push(a); return { decision, people: [], meta: { dataAgeSeconds: 1, dataReadAt: '2026-12-09T10:00:00.000Z' } } } }))
    const { getLandingData, getLandingGate, LANDING_GATE_ADDRESS, LANDING_GATE_POLICY, LANDING_GATE_TTL_MS, LANDING_REVALIDATE_SECONDS, resetLandingGateForTests } = await import('../landing-data')
    expect((await getLandingData()).contexts).toEqual({ status: 'failed' })
    expect(asked).toHaveLength(0) // /how never asks the gate
    expect(await getLandingGate()).toMatchObject({ status: 'ok', value: { address: LANDING_GATE_ADDRESS, policy: LANDING_GATE_POLICY, answer: { decision: 'deny' } } })
    expect(asked).toEqual([[LANDING_GATE_ADDRESS, LANDING_GATE_POLICY]])
    // The answer is kept for LANDING_GATE_TTL_MS: a second render in that time asks nothing.
    decision = 'unknown'
    expect(await getLandingGate()).toMatchObject({ status: 'ok', value: { answer: { decision: 'deny' } } })
    expect(asked).toHaveLength(1)
    expect(LANDING_GATE_TTL_MS).toBeLessThanOrEqual(LANDING_REVALIDATE_SECONDS * 1000)
    resetLandingGateForTests()
    expect(await getLandingGate()).toEqual({ status: 'failed' })
    // A failed read is not kept: the next render asks again.
    decision = 'allow'
    expect(await getLandingGate()).toMatchObject({ status: 'ok', value: { answer: { decision: 'allow' } } })
    expect(asked).toHaveLength(3)
    vi.doUnmock('../agents-page-data')
    vi.doUnmock('../gate-any-id')
  })
})

describe('no illustrative data', () => {
  it('no example people or agents written into the landing — every name comes from a read', () => {
    for (const f of ['components/landing/TrustOverTime.tsx', 'components/landing/GateExample.tsx', 'components/landing/TrustContexts.tsx', 'components/trust/TrustOverTimeCard.tsx', 'lib/landing-data.ts', 'lib/landing-story.ts']) {
      expect(code(f), f).not.toMatch(/Luda|Dackie|kryptoremontier|OPEN CLAW|Midnight City|Kai /)
    }
  })
})
