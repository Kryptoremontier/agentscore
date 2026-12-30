import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SEED_ITEMS, SEED_ENTRIES, SEED_BY_LOWER, SEED_BY_ATOM_ID, SEED_GROUPS, seedOfAddress } from '../seed-items'
import { parseItemAddress, toolAtomUri, atomIdOfUri } from '../item-address'
import { readItems } from '../items-list'
import { itemTilesOf, itemSections, listItemSections, itemCountsOf, type ItemsRead } from '../item-tiles'
import { agentsPageView } from '../agents-page-types'
import { lookupItem } from '../item-data'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import type { AttestedEntry } from '../attestation-reader'
import type { GqlRequest } from '../gql-pager'
import { DUST_FLOOR_WEI } from '../agent-tier'
import { ItemTiles, itemHref } from '@/components/items/ItemTiles'
import { ITEM_USED_IT, ITEMS_NOT_AFFILIATED, toolsHeading, itemTileName } from '../people-copy'

/**
 * Etap 10b commit 4 — the seed list (plan §5.7) and the list's three sections. The list is a file:
 * nothing in it creates an atom. Letter case is the canonical repository address's, because the
 * atom id depends on it.
 */

const code = (f: string) => readFileSync(path.join(__dirname, '..', '..', f), 'utf8')
const ARP = '0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31'
const SERVERS = '0x68a9fab4b1acd291bc9564f5be89283a2d7e63d23b9963b273d269dff42e71f0'
const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 6)

describe('the seed list', () => {
  it('44 addresses in five groups: 25 MCP servers, 5 skills, 7 coding agents, 6 frameworks, 1 from Intuition', () => {
    expect(SEED_ITEMS).toHaveLength(44)
    const count = (g: string) => SEED_ITEMS.filter((s) => s.group === g).length
    expect(SEED_GROUPS.map(count)).toEqual([25, 5, 7, 6, 1])
  })

  it('every address is canonical as written — the parser reads it back as itself, letter case kept', () => {
    for (const s of SEED_ITEMS) {
      const parsed = parseItemAddress(s.address)
      expect(parsed.status, s.address).toBe('item')
      expect(parsed.status === 'item' && parsed.item.address, s.address).toBe(s.address)
    }
    // The case the repositories use: a lowercase spelling would be another atom.
    for (const a of ['github.com/SonarSource/sonarqube-mcp-server', 'github.com/0xIntuition/intuition-mcp-server', 'github.com/Aider-AI/aider', 'github.com/elizaOS/eliza', 'github.com/crewAIInc/crewAI', 'github.com/intuition-box/ARP']) {
      expect(SEED_ITEMS.some((s) => s.address === a), a).toBe(true)
    }
  })

  it('one address once: no two entries differ only by letter case, and no two share an atom', () => {
    expect(SEED_BY_LOWER.size).toBe(44)
    expect(SEED_BY_ATOM_ID.size).toBe(44)
  })

  it('each atom id is ARP\'s recipe of the address — the atoms ARP made are the ones we read', () => {
    for (const s of SEED_ENTRIES) expect(s.item.atomId).toBe(atomIdOfUri(toolAtomUri(`https://${s.address}`)))
    expect(seedOfAddress('github.com/intuition-box/ARP')?.item.atomId).toBe(ARP)
    expect(seedOfAddress('GITHUB.COM/intuition-box/arp')?.address).toBe('github.com/intuition-box/ARP')
    expect(seedOfAddress('github.com/modelcontextprotocol/servers')?.item.atomId).toBe(SERVERS)
    expect(seedOfAddress('github.com/nobody/nothing')).toBeNull()
  })

  it('name and address only: the file holds no image, no logo and no link to one', () => {
    const src = code('lib/seed-items.ts')
    expect(src).not.toMatch(/\.(png|svg|jpe?g|webp|ico)\b/i)
    expect(Object.keys(SEED_ITEMS[0]).sort()).toEqual(['address', 'described', 'group', 'ourCategory'])
  })

  it('an address on the list is known to exist: the host is never asked, and it keeps the list\'s spelling', async () => {
    const exists = async () => { throw new Error('a host was asked') }
    const answer = await lookupItem('https://github.com/aider-ai/AIDER', { readAtoms: async () => [], exists, known: SEED_BY_LOWER })
    expect(answer).toMatchObject({ status: 'no-atom', checked: true, card: { name: 'github.com/Aider-AI/aider' } })
    expect(code('lib/item-data.ts')).toMatch(/return lookupItem\(raw, \{ known: SEED_BY_LOWER \}\)/)
  })
})

// ─── The read ─────────────────────────────────────────────────────────────────

const LUDA_ATOM = { term_id: '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a', label: 'Luda', type: 'Thing', data: '{"name":"Luda"}' }
const LEFT_PAD = parseItemAddress('npmjs.com/package/left-pad')
const leftPad = LEFT_PAD.status === 'item' ? LEFT_PAD.item : null
const arpAtom = { term_id: ARP, label: 'github.com/intuition-box/ARP', type: 'Thing', data: toolAtomUri('https://github.com/intuition-box/ARP') }
const leftPadAtom = { term_id: leftPad!.atomId, label: leftPad!.address, type: 'Thing', data: leftPad!.atomUri }

function fakeRequest(opts: { subjects?: unknown[]; seedAtoms?: string[]; count?: number } = {}): GqlRequest {
  return (async (query: string) => {
    const subjects = opts.subjects ?? []
    if (query.includes('ItemTrustTriple')) {
      return {
        ...(query.includes('triples(') ? { triples: subjects.map((subject) => ({ subject })) } : {}),
        ...(query.includes('triples_aggregate') ? { triples_aggregate: { aggregate: { count: opts.count ?? subjects.length } } } : {}),
      }
    }
    if (query.includes('SeedItemAtoms')) return { atoms: (opts.seedAtoms ?? []).map((term_id) => ({ term_id })) }
    throw new Error(`unexpected query: ${query.slice(0, 60)}`)
  }) as GqlRequest
}

const entry = (agentId: string, domain: (typeof CANONICAL_DOMAINS_REGISTRY)[number], people: Array<[string, bigint, number]>): AttestedEntry => ({
  agentId, agentName: agentId, domain, distinctAttesters: people.length, attesters: people.map(([w]) => w),
  attesterStakes: people.map(([wallet, wei, since]) => ({ wallet, shares: wei, putInWei: wei, since })),
  totalStake: people.reduce((a, [, w]) => a + w, 0n), opposeStake: 0n, againstStakes: [], distinctAgainst: 0, bothSides: [], positionCount: people.length, score: people.length * 10,
})
const [CODING, SOCIAL] = CANONICAL_DOMAINS_REGISTRY
const OLD = NOW - 30 * DAY
const WEI = 40_000_000_000_000_000n

describe('the items read', () => {
  it('the seeds in the list\'s order with their atoms, then the unseeded tool atoms people trust; an agent\'s atom is not an item', async () => {
    const asked: string[][] = []
    const read = await readItems({
      request: fakeRequest({ subjects: [LUDA_ATOM, arpAtom, leftPadAtom, leftPadAtom], seedAtoms: [ARP] }),
      attestations: async (ids) => { asked.push([...ids]); return new Map(ids.map((id) => [id, id === leftPad!.atomId ? [entry(id, CODING, [['0xA1', WEI, OLD]])] : []])) },
    })
    expect(read.items).toHaveLength(45)
    expect(read.items.slice(0, 44).map((i) => i.address)).toEqual(SEED_ITEMS.map((s) => s.address))
    expect(read.items.filter((i) => i.atom).map((i) => i.address)).toEqual(['github.com/intuition-box/ARP', 'npmjs.com/package/left-pad'])
    expect(read.items[44]).toEqual({ id: leftPad!.atomId, address: 'npmjs.com/package/left-pad', kind: 'npm', group: null, atom: true })
    // One attestation read for all of them, with the reader every agent uses; only non-empty entries are kept.
    expect(asked).toEqual([read.items.map((i) => i.id)])
    expect(Object.keys(read.attestations)).toEqual([leftPad!.atomId])
  })

  it('a read cut off before its end, or a failed one, is no answer at all', async () => {
    await expect(readItems({ request: fakeRequest({ subjects: [arpAtom], count: 9_000 }), attestations: async () => new Map() })).rejects.toThrow()
    await expect(readItems({ request: (async () => { throw new Error('indexer down') }) as GqlRequest, attestations: async () => new Map() })).rejects.toThrow('indexer down')
    await expect(readItems({ request: fakeRequest(), attestations: async () => { throw new Error('positions unread') } })).rejects.toThrow('positions unread')
  })

  it('it is a cached read of its own, in the refresh plan, asked for by the list only', () => {
    const data = code('lib/agents-page-data.ts')
    expect(data).toMatch(/completeReadCache\(\s*'items',[\s\S]*?hardCeilingSeconds: SERVER_CACHE_CEILING\.items, snapshot: SNAPSHOT_VERSION\.items/)
    // The resolver, the gate, the landing and /stats' tiers never wait on it and never fail with it.
    const base = data.slice(data.indexOf('export async function getAgentsPageData'), data.indexOf('// ─── One agent\'s modal'))
    expect(base).not.toMatch(/loadItems|items/)
    expect(data).toMatch(/export async function getAgentsListData[\s\S]*?pagePart\('items', SERVER_CACHE_TTL\.items, \(\) => loadItems\(\)\)/)
    expect(code('lib/agent-refresh.ts')).toMatch(/\{ key: 'items', args: \[\] \}/)
    // Nothing in the read writes: no mutation, no wallet, no contract call.
    expect(code('lib/items-list.ts')).not.toMatch(/mutation|writeContract|createAtom|walletClient/)
  })
})

// ─── What the page makes of it ────────────────────────────────────────────────

function readOf(attestations: Record<string, AttestedEntry[]> = {}): ItemsRead {
  return {
    items: [
      ...SEED_ENTRIES.map((s) => ({ id: s.item.atomId, address: s.address, kind: s.item.kind, group: s.group, atom: s.item.atomId === ARP })),
      { id: leftPad!.atomId, address: leftPad!.address, kind: leftPad!.kind, group: null, atom: true },
    ],
    attestations,
  }
}

describe('tiles, sections, counts', () => {
  const stripe = seedOfAddress('github.com/stripe/agent-toolkit')!.item.atomId
  const spoken = readOf({
    [ARP]: [entry(ARP, CODING, [['0xA1', WEI, OLD]]), entry(ARP, SOCIAL, [['0xA1', WEI, OLD], ['0xB2', WEI, NOW - DAY]])],
    [stripe]: [entry(stripe, CODING, [['0xC3', DUST_FLOOR_WEI - 1n, OLD]])],
    [leftPad!.atomId]: [entry(leftPad!.atomId, CODING, [['0xD4', WEI, NOW - 2 * DAY]])],
  })

  it('people, never money: a tile counts wallets by the rule every agent uses', () => {
    const tiles = itemTilesOf(spoken, NOW)
    const arp = tiles.find((t) => t.id === ARP)!
    // 0xA1 in two contexts is one person; 0xB2 is 1 day old: here, not counted yet.
    expect(arp).toMatchObject({ people: 2, counted: 1, pending: 1, contexts: [CODING.label, SOCIAL.label] })
    // Below the dust floor: shown as a person, counted nowhere.
    expect(tiles.find((t) => t.id === stripe)).toMatchObject({ people: 1, counted: 0, pending: 0 })
    expect(tiles.find((t) => t.id === leftPad!.atomId)).toMatchObject({ people: 1, counted: 0, pending: 1 })
    expect(tiles.filter((t) => t.people === 0)).toHaveLength(42)
  })

  it('"People have spoken" = anything with a person, most people first; "Tools people use" = the seeds nobody has spoken about, in the list\'s order', () => {
    const { spoken: s, quiet } = itemSections(itemTilesOf(spoken, NOW))
    expect(s.map((t) => t.address)).toEqual(['github.com/intuition-box/ARP', 'github.com/stripe/agent-toolkit', 'npmjs.com/package/left-pad'])
    expect(quiet).toHaveLength(42)
    expect(quiet.map((t) => t.address)).toEqual(SEED_ITEMS.map((x) => x.address).filter((a) => !['github.com/intuition-box/ARP', 'github.com/stripe/agent-toolkit'].includes(a)))
    // The owner's item is not put on top: the list keeps its own order.
    expect(quiet[0].address).toBe('github.com/makenotion/notion-mcp-server')
  })

  it('an unseeded item everyone has left is in neither section (it stays reachable by its address)', () => {
    const { spoken: s, quiet } = itemSections(itemTilesOf(readOf(), NOW))
    expect(s).toEqual([])
    expect(quiet).toHaveLength(44)
    expect(quiet.some((t) => t.group === null)).toBe(false)
  })

  it('the list\'s filters: a search narrows by address; an origin tab or a backing level leaves agents only; unread = nothing', () => {
    const tiles = itemTilesOf(spoken, NOW)
    const all = { origin: 'all', quality: 'all', search: '' }
    expect(listItemSections(tiles, all).quiet).toHaveLength(42)
    const found = listItemSections(tiles, { ...all, search: ' STRIPE ' })
    expect([...found.spoken, ...found.quiet].map((t) => t.address)).toEqual(['github.com/stripe/agent-toolkit'])
    expect(listItemSections(tiles, { ...all, origin: 'erc8004' })).toEqual({ spoken: [], quiet: [] })
    expect(listItemSections(tiles, { ...all, quality: 'unrated' })).toEqual({ spoken: [], quiet: [] })
    expect(listItemSections(null, all)).toEqual({ spoken: [], quiet: [] })
  })

  it('counts for /stats: the items listed, and the ones with a person who counts or will', () => {
    expect(itemCountsOf(itemTilesOf(spoken, NOW))).toMatchObject({ items: 45, itemsWithPeople: 2 }) // ARP, left-pad; the dust-only one is not
    expect(itemCountsOf(itemTilesOf(readOf(), NOW))).toEqual({ items: 45, itemsWithPeople: 0, itemsEstablished: 0, itemsVerified: 0, itemsDisputed: 0 })
  })

  it('the page view: tiles when the part was read; null when it failed or was not asked for', () => {
    const part = { status: 'ok' as const, value: readOf(), dataReadAt: new Date(NOW).toISOString(), dataAgeSeconds: 0, complete: true, staleAfterSeconds: 165 }
    const failed = { status: 'failed' as const }
    const base = { agentScore: failed, cohort: failed, cohortAttestations: failed }
    expect(agentsPageView({ ...base, items: part }).items).toHaveLength(45)
    expect(agentsPageView({ ...base, items: failed }).items).toBeNull()
    expect(agentsPageView(base).items).toBeNull()
    expect(agentsPageView(null).items).toBeNull()
  })
})

// ─── On screen ────────────────────────────────────────────────────────────────

describe('the tiles on the list', () => {
  const tiles = itemTilesOf(readOf({ [ARP]: [entry(ARP, CODING, [['0xA1', WEI, OLD], ['0xB2', WEI, OLD]])] }), NOW)
  const html = renderToStaticMarkup(createElement(ItemTiles, { tiles, testId: 'items' }))

  it('name and address only: no image, no logo', () => {
    expect(html).not.toMatch(/<img|background-image|favicon|logo/i)
    expect(html.match(/<svg/g), 'the row\'s own arrow, nothing else').toHaveLength(tiles.length)
    expect(html).toContain('stripe/agent-toolkit')
    expect(itemTileName('github.com/stripe/agent-toolkit')).toBe('stripe/agent-toolkit')
    expect(itemTileName('npmjs.com/package/@scope/name')).toBe('@scope/name')
    expect(itemTileName('cursor.com')).toBe('cursor.com')
    // The full address is on the tile too (its title), so nothing is hidden by the short name.
    expect(html).toContain('title="github.com/stripe/agent-toolkit"')
  })

  it('an item nobody has spoken about never says "0 people": it asks "Used it?"', () => {
    expect(html).not.toMatch(/\b0 (people|person)\b|Nobody trusts/)
    expect(html.match(new RegExp(ITEM_USED_IT.replace('?', '\\?'), 'g'))).toHaveLength(44)
    expect(html.replace(/<[^>]+>/g, '')).toContain(`2 people say it works for ${CODING.label}`)
  })

  it('a tile links to the item\'s card: the permalink when the atom exists, else the card by address', () => {
    expect(itemHref({ id: ARP, address: 'github.com/intuition-box/ARP', atom: true })).toBe(`/check/${ARP}`)
    expect(itemHref({ id: SERVERS, address: 'github.com/modelcontextprotocol/servers', atom: false })).toBe('/check?q=github.com/modelcontextprotocol/servers')
    expect(html).toContain(`href="/check/${ARP}"`)
  })

  const client = code('app/agents/agents-client.tsx')
  it('the page: three sections in the plan\'s order, the not-affiliated line under every group of items', () => {
    const trusted = client.indexOf('data-testid="agents-trusted"')
    const tools = client.indexOf('<ToolsSection tiles={itemGroups.quiet} kind={kindFilter} labels={labels} whole={filterOn} columns={columns} />')
    const registry = client.indexOf('data-testid="agents-untrusted"')
    expect(trusted).toBeGreaterThan(0)
    expect(trusted).toBeLessThan(tools)
    expect(tools).toBeLessThan(registry)
    expect(client).toMatch(/const itemGroupsAll = listItemSections\(pageView\?\.items, \{ origin: originFilter, quality: qualityFilter, search: searchTerm \}\)/)
    expect(client).toMatch(/<ItemTiles tiles=\{itemGroups\.spoken\} testId="items-spoken" labels=\{labels\} withCategory columns=\{columns\} \/>\s*<p[^>]*data-testid="not-affiliated">\{ITEMS_NOT_AFFILIATED\}<\/p>/)
    expect(client).toMatch(/function ToolsSection[\s\S]*?toolsHeading\(tiles\.length\)[\s\S]*?<ItemTiles tiles=\{shown\}[\s\S]*?data-testid="not-affiliated">\{ITEMS_NOT_AFFILIATED\}/)
    expect(toolsHeading(44)).toBe('Tools people use (44)')
    expect(ITEMS_NOT_AFFILIATED).toBe('AgentScore is not affiliated with these tools or their makers.')
  })
})
