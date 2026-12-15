/**
 * Etap 14 — agents, tools and skills in one list: the three sections stay, a kind filter
 * (All · Agents · Tools · Skills) narrows them, each card says its kind. The kind comes from the
 * existing detection (Etap 10b); an address whose kind cannot be told is a tool. /skills lands on
 * the list with Skills on. The header's counts stay the full totals.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tilesOfKind, registryRowsShown, kindFilterSearch, KIND_FILTERS, kindOfItem } from '../shown-kind'
import { SEED_ITEMS, SEED_ENTRIES } from '../seed-items'
import { itemOfAddress } from '../item-address'
import type { ItemTile } from '../item-tiles'
import { ItemTiles } from '../../components/items/ItemTiles'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8')

const tile = (address: string, group: ItemTile['group']): ItemTile => {
  const item = itemOfAddress(address)
  return { id: item.atomId, address: item.address, kind: item.kind, group, atom: true, people: 0, counted: 0, pending: 0, contexts: [], tier: 'unverified', against: 0, againstCounted: 0, againstPending: 0, disputed: false, firstSaidAt: null, lastSaidAt: null }
}
const TILES = [
  tile('github.com/github/github-mcp-server', 'mcp'),
  tile('github.com/anthropics/skills', 'skills'),
  tile('github.com/anthropics/claude-code', 'coding-agents'),
  tile('github.com/anthropics/skills?skill=pdf', null),
  tile('github.com/somebody/something', null),
]

describe('the kind of every listed thing', () => {
  it('seeds: coding agents are agents, the skills group is skills, the rest are tools', () => {
    const kinds = SEED_ENTRIES.map((s) => [s.group, kindOfItem({ kind: s.item.kind, group: s.group })])
    for (const [g, k] of kinds) expect(k).toBe(g === 'coding-agents' ? 'agent' : g === 'skills' ? 'skill' : 'tool')
    expect(SEED_ITEMS.length).toBe(SEED_ENTRIES.length)
  })
  it('ARP\'s skill form is a skill; an address nobody grouped is a tool', () => {
    expect(TILES.map((t) => kindOfItem(t))).toEqual(['tool', 'skill', 'agent', 'skill', 'tool'])
  })
})

describe('the filter', () => {
  it('All · Agents · Tools · Skills', () => {
    expect(KIND_FILTERS.map((k) => copy.KIND_FILTER_LABEL[k])).toEqual(['All', 'Agents', 'Tools', 'Skills'])
  })
  it('keeps the tiles of its kind; All keeps every tile', () => {
    expect(tilesOfKind(TILES, 'all')).toHaveLength(5)
    expect(tilesOfKind(TILES, 'skill').map((t) => t.address)).toEqual(['github.com/anthropics/skills', 'github.com/anthropics/skills?skill=pdf'])
    expect(tilesOfKind(TILES, 'agent').map((t) => t.address)).toEqual(['github.com/anthropics/claude-code'])
    expect(tilesOfKind(TILES, 'tool')).toHaveLength(2)
  })
  it('registry agents are drawn under All and Agents only', () => {
    expect(['all', 'agent', 'tool', 'skill'].map((k) => registryRowsShown(k as never))).toEqual([true, true, false, false])
  })
  it('lives in the URL as ?kind=, drops ?open=, keeps the rest', () => {
    expect(kindFilterSearch('?sort=newest&open=0x1', 'skill')).toBe('?sort=newest&kind=skill')
    expect(kindFilterSearch('?kind=tool', 'all')).toBe('')
  })
  it('the list reads it, and the header keeps the full totals (the tabs print no counts)', () => {
    const list = code('app/agents/agents-client.tsx')
    // Etap 14c: the kind is one of the three filters (lib/browse.ts parseBrowse reads ?kind= with parseKindFilter).
    expect(code('lib/browse.ts')).toMatch(/kind: parseKindFilter\(params\.get\('kind'\)\)/)
    expect(list).toMatch(/useState<BrowseFilters>\(\(\) => parseBrowse\(searchParams\)\)/)
    expect(code('components/agents/BrowseControls.tsx')).toContain("row(LABEL_NAMES.kind, 'browse-kind'")
    // A registry agent is an agent: its card says kind 'agent', so Tools and Skills leave it out.
    expect(list).toMatch(/kind: 'agent', category: categoryOfCard\(termId\)/)
    expect(list).toMatch(/matchesBrowse\(agentCardOf\(e\.agent\.term_id\), browse, nowMs\)/)
    expect(list).toMatch(/kind: kindOfItem\(t\)/)
    expect(list).toContain('<AgentsStatusLine {...corpusCounts}')
  })
  it('/skills lands on the list with Skills on', () => {
    expect(code('../next.config.js')).toContain("destination: '/agents?kind=skill'")
  })
})

describe('each card says its kind', () => {
  it('a tile: Agent, Tool or Skill, then what its address is', () => {
    const html = renderToStaticMarkup(createElement(ItemTiles, { tiles: TILES, testId: 't' }))
    expect(html.match(/data-testid="kind-label"/g)).toHaveLength(5)
    expect(html).toContain('data-kind="skill"')
    expect(html).toContain('>Skill<')
    expect(html).toContain('>Agent<')
    expect(html).toContain('>Tool<')
  })
  it('a registry agent\'s card: Agent', () => {
    expect(code('app/agents/agents-client.tsx')).toContain('data-testid="kind-label" data-kind="agent">{SHOWN_KIND_LABEL.agent}')
  })
  it('the screen says agent, tool or skill, never item', () => {
    for (const k of ['KIND_FILTER_LABEL', 'SHOWN_KIND_LABEL'] as const) for (const v of Object.values(copy[k])) expect(v).not.toMatch(/item/i)
    expect(copy.kindUseHeading(3, 'skill')).toBe('Skills people use (3)')
    expect(copy.kindUseHeading(3, 'tool')).toBe(copy.toolsHeading(3))
    expect(copy.kindResultsLine(1, 'skill')).toBe('1 skill')
  })
})
