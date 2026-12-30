/**
 * Etap 12h, the search (⌘K), from the owner's iPhone screenshot of 2026-12-14:
 *  1. it lists what /agents lists (the list's own answer, so the junk filter and the fold): the four Etap 4a
 *     fixtures never appear, and its skills and claims pass the same hidden rule;
 *  2. "by" is the registrant (the position opened with the atom), never creator_id = the FeeProxy;
 *  3. the empty query is "People have spoken" in the people order, then "Tools people use" when short;
 *  4. rows wrap (no "…"); 5. the placeholder.
 * The harness checks the real list (Luda and ARP first today) on phone and desktop.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  FEE_PROXY_LC, registrantOf, searchEntriesOf, searchSections, visibleClaims, visibleSkills, SEARCH_ROWS_MAX, type SearchEntry,
} from '../search-list'
import { filterAgents } from '../agent-junk-filter'
import { aggregateReports } from '../agent-profile'
import { SEARCH_PLACEHOLDER, SEARCH_SPOKEN, SEARCH_TOOLS } from '../people-copy'
import type { AgentsPageView } from '../agents-page-types'
import type { AttestedEntry } from '../attestation-reader'
import type { ItemTile } from '../item-tiles'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')

const FEE_PROXY = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'
const OWNER = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const FIXTURES = [
  { termId: '0x999e5bb71e149b98694dd49e9a0aaf172a10de428664d80244792d61234a00e4', label: 'SchemaTest-003' },
  { termId: '0x4cc998ef5da452cd773f7054066fc1ca2567d10b45b34a726bcddbc578dd89f3', label: 'SchemaTest-002' },
  { termId: '0xe7aec6efa6f9056eac7fc1855ae4fe0b260a5546b4ea1f5ea8a3ab9e4f2779d4', label: 'SchemaTest-001' },
  { termId: '0x5cf62914ed17eea568b9e30c4df714d45c6e81e3390f8e64db45af279348bf90', label: 'XYZ' },
]
const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
const BORN = '2026-07-08T10:00:00+00:00'
const DAY = 86_400_000

const stake = (wallet: string, days: number) => ({ wallet, shares: 10n ** 16n, putInWei: 10n ** 16n, since: Date.now() - days * DAY })
const entry = (id: string, forW: Array<[string, number]>) => ({
  agentId: id, agentName: id, domain: { slug: 'social', label: 'Social' },
  attesterStakes: forW.map(([w, d]) => stake(w, d)), againstStakes: [], bothSides: [],
}) as unknown as AttestedEntry

const tile = (address: string, counted: number, group: string | null = 'mcp'): ItemTile => ({
  id: `0x${address.length.toString(16).padStart(64, '0')}${address}`.slice(0, 66), address, kind: 'github' as never, group: group as never, atom: true,
  people: counted, counted, pending: 0, contexts: [], tier: 'unverified', against: 0, againstCounted: 0, againstPending: 0, disputed: false, onlyPerson: null, firstSaidAt: null, lastSaidAt: null,
})

/** Today's shape (2026-12-14): Luda with one person for 30 days, registered through the FeeProxy; nobody on the rest. */
function todaysView(): AgentsPageView {
  const rows = [
    { term_id: '0xaaa', label: 'AgentScore Sorting Agent', created_at: BORN, __vaultPositions: [] },
    { term_id: LUDA, label: 'Luda', created_at: BORN, __vaultPositions: [
      { term_id: LUDA, account_id: OWNER, shares: '1', created_at: BORN, updated_at: BORN, account: { label: 'kryptoremontier.eth' } },
    ] },
  ] as never
  return {
    agentScore: { status: 'ok', rows, junk: 4, fetched: 6, total: 6, truncated: false },
    cohort: { status: 'ok', agents: [{ termId: '0xccc', label: 'Captain Dackie', createdAt: BORN }, { termId: '0xddd', label: 'Quiet Agent', createdAt: BORN }], total: 2, truncated: false },
    attestations: new Map([[LUDA, [entry(LUDA, [[OWNER, 30]])]], ['0xaaa', []], ['0xccc', [entry('0xccc', [[OWNER, 90]])]], ['0xddd', []]]),
    items: [tile('github.com/modelcontextprotocol/servers', 0), tile('github.com/intuition-box/ARP', 1, null), tile('npmjs.com/package/x', 0)],
    parts: [],
    unreachable: false,
  }
}

describe('1. the same hidden rule as /agents', () => {
  it('the four Etap 4a fixtures are dropped by the list\'s junk filter, the search\'s only source of agents', () => {
    const { kept } = filterAgents(FIXTURES.map((f) => ({ ...f, stakerCount: 0, totalStake: 0, createdAt: BORN, original: f.termId })))
    expect(kept).toEqual([])
    const src = read('components/shared/SearchModal.tsx')
    expect(src).toMatch(/fetchAgentsPage\(\)/)
    expect(src).toMatch(/agentsPageView\(payload\)/)
    // The search no longer reads agents from the indexer on its own.
    expect(src).not.toMatch(/AGENT_WHERE_STR|SearchAgents/)
  })

  it('a fixture never reaches a skill or claim row either', () => {
    const skills = [...FIXTURES.map((f) => ({ term_id: f.termId, label: f.label })), { term_id: '0x1', label: 'Skill: Web Search Tool' }, { term_id: '0x2', label: 'Skill: web search tool' }, { term_id: '0x3', label: 'Skill: a developer' }]
    const kept = visibleSkills(skills)
    // The fold keeps one of the two "web search tool"; the vanity label ("a developer") is out.
    expect(kept).toHaveLength(1)
    expect(kept[0].label.toLowerCase()).toBe('skill: web search tool')
    for (const f of FIXTURES) expect(kept.some((s) => s.term_id === f.termId)).toBe(false)
    const claims = FIXTURES.map((f) => ({ subject: { term_id: f.termId, label: f.label }, object: { term_id: '0x9', label: 'Skill: Coding' } }))
    expect(visibleClaims([...claims, { subject: { term_id: LUDA, label: 'Luda' }, object: { term_id: '0x9', label: 'Skill: Coding' } }])).toHaveLength(1)
  })

  it('every listed row comes from the list\'s view: no fixture id is in the entries', () => {
    const ids = searchEntriesOf(todaysView()).map((e) => e.id)
    for (const f of FIXTURES) expect(ids).not.toContain(f.termId)
  })
})

describe('2. "by" is the registrant, never the FeeProxy', () => {
  it('the position opened with the atom', () => {
    expect(registrantOf(LUDA, BORN, [{ term_id: LUDA, account_id: OWNER, created_at: BORN }])).toEqual({ wallet: OWNER, label: null })
  })
  it('the FeeProxy is never a registrant, and a later position is not one', () => {
    expect(registrantOf(LUDA, BORN, [{ term_id: LUDA, account_id: FEE_PROXY, created_at: BORN }])).toBeNull()
    expect(registrantOf(LUDA, BORN, [{ term_id: LUDA, account_id: OWNER, created_at: '2026-07-09T10:00:00+00:00' }])).toBeNull()
    expect(registrantOf(LUDA, BORN, null)).toBeNull()
    expect(registrantOf(LUDA, null, [{ term_id: LUDA, account_id: OWNER, created_at: BORN }])).toBeNull()
  })
  it('no row of the search names the FeeProxy as its author', () => {
    for (const e of searchEntriesOf(todaysView())) expect(e.registrant?.wallet.toLowerCase()).not.toBe(FEE_PROXY_LC)
    expect(searchEntriesOf(todaysView()).find((e) => e.id === LUDA)?.registrant?.wallet).toBe(OWNER)
  })
  it('a report nobody holds is filed by nobody, never by the FeeProxy', () => {
    const out = aggregateReports([{ term_id: 'r1', created_at: BORN, creator_id: FEE_PROXY, predicate: { term_id: 'p', label: 'reported for' }, object: { term_id: 'o', label: 'Spam' } }] as never, [])
    expect(out[0].reporter).toBeNull()
  })
  it('the other screens that showed creator_id as an author read the registrant', () => {
    expect(read('app/agents/agents-client.tsx')).not.toMatch(/selectedAgent\.creator\.id|Created by \{claim\.creator/)
    expect(read('app/skills/page.tsx')).not.toMatch(/selectedSkill\.creator\.id|Created by \{claim\.creator/)
    expect(read('lib/forge/data.ts')).not.toMatch(/registrantAddress: atom\.creator\?\.id \?\?/)
    expect(read('components/profile/ReportsSection.tsx')).toMatch(/r\.reporter && /)
  })
})

describe('3. the empty query: People have spoken, then Tools people use', () => {
  it('today (2026-12-14): the list\'s three, Luda first, then Captain Dackie and ARP in the list\'s order; no tools section', () => {
    const s = searchSections(searchEntriesOf(todaysView()), '')
    expect(s.spoken.map((e) => e.name)).toEqual(['Luda', 'Captain Dackie', 'github.com/intuition-box/ARP'])
    expect(s.tools).toEqual([])
    expect([SEARCH_SPOKEN, SEARCH_TOOLS]).toEqual(['People have spoken', 'Tools people use'])
  })

  it('fewer than 3 who have spoken: the seed tools nobody has spoken about follow, within the cap', () => {
    const v = todaysView()
    v.attestations = new Map([[LUDA, [entry(LUDA, [[OWNER, 30]])]], ['0xaaa', []], ['0xccc', []], ['0xddd', []]])
    const s = searchSections(searchEntriesOf(v), '')
    expect(s.spoken.map((e) => e.name)).toEqual(['Luda', 'github.com/intuition-box/ARP'])
    expect(s.tools.map((e) => e.name)).toEqual(['github.com/modelcontextprotocol/servers', 'npmjs.com/package/x'])
    expect(s.tools.every((e) => e.kind === 'tool' && e.seed && !e.spoken)).toBe(true)
    expect(s.spoken.length + s.tools.length).toBeLessThanOrEqual(SEARCH_ROWS_MAX)
  })

  it('three or more who have spoken: no tools section', () => {
    const e = (id: string, n: number): SearchEntry => ({
      id, kind: 'agent', name: id, address: null, href: '', people: { for: n, against: 0, bothSides: 0 },
      rank: { people: { for: n, against: 0 }, peoplePending: { for: 0, against: 0 } }, spoken: n > 0, seed: false, registrant: null,
    })
    const s = searchSections([e('a', 1), e('b', 3), e('c', 2), { ...e('t', 0), kind: 'tool', seed: true }], '')
    expect(s.spoken.map((x) => x.id)).toEqual(['b', 'c', 'a'])
    expect(s.tools).toEqual([])
  })

  it('a pending person counts as spoken; somebody below the dust floor or unread does not', () => {
    const v = todaysView()
    v.attestations = new Map([[LUDA, [entry(LUDA, [[OWNER, 2]])]]]) // 2 days: pending
    const luda = searchEntriesOf(v).find((e) => e.id === LUDA)!
    expect(luda.spoken).toBe(true)
    expect(searchEntriesOf(v).find((e) => e.id === '0xaaa')!.people).toBeNull() // not in the map: unread, no line
  })

  it('a typed query matches a name or an address', () => {
    const s = searchSections(searchEntriesOf(todaysView()), 'intuition-box')
    expect(s.spoken.map((e) => e.name)).toEqual(['github.com/intuition-box/ARP'])
    expect(searchSections(searchEntriesOf(todaysView()), 'sorting').others.map((e) => e.name)).toEqual(['AgentScore Sorting Agent'])
  })
})

describe('4–5. rows wrap; the placeholder', () => {
  it('no truncate on a row\'s name, people line or "by"', () => {
    const src = read('components/shared/SearchModal.tsx')
    expect(src).not.toMatch(/\btruncate\b/)
    expect(src).toMatch(/data-testid="search-people"/)
    expect(src).toMatch(/data-testid="search-by"/)
  })
  it('the box says what it takes', () => {
    expect(SEARCH_PLACEHOLDER).toBe('Search an agent, a tool or an address')
    expect(read('components/shared/SearchModal.tsx')).toMatch(/placeholder=\{SEARCH_PLACEHOLDER\}/)
  })
})
