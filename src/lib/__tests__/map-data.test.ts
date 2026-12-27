/** Etap 16: people on the map are the list's own read, counted as the list counts them. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ItemsRead } from '../item-tiles'

const state = vi.hoisted(() => ({ items: null as unknown, categories: {} as Record<string, unknown> }))
vi.mock('../agents-page-data', () => ({ loadItems: vi.fn(async () => { if (!state.items) throw new Error('down'); return state.items }) }))
vi.mock('../item-category-read', () => ({ categoryOfAddress: vi.fn(async (a: string) => state.categories[a] ?? { status: 'none' }) }))

import { mapToolsOf, namedFromBrowser, wholeMap } from '../map-data'
import { loadItems } from '../agents-page-data'
import { DRAWN_MAX, countedOf, drawnOf, inMapOrder, sharedLines, shortName, type MapTool } from '../map-tools'
import { itemTilesOf } from '../item-tiles'
import { itemOfAddress } from '../item-address'
import { encodeForCache, decodeFromCache } from '../json-codec'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 26)
const person = (wallet: string, days = 30, putInWei = 40_000_000_000_000_000n) => ({ wallet, shares: 1n, putInWei, since: NOW - days * DAY })
const entry = (trust: unknown[], against: unknown[] = []) => ({
  domain: { termId: '0x01', label: 'AI / Coding', emoji: '' }, attesterStakes: trust, againstStakes: against, bothSides: [],
})
const PLAYWRIGHT = 'github.com/microsoft/playwright-mcp'
const VIEM = 'npmjs.com/package/viem'
const id = (a: string) => itemOfAddress(a).atomId
const read = (): ItemsRead => ({
  items: [
    { id: id(PLAYWRIGHT), address: PLAYWRIGHT, kind: 'github-repo', group: 'mcp', atom: true },
    { id: id(VIEM), address: VIEM, kind: 'npm', group: null, atom: true },
    { id: id('github.com/ACME/Tool'), address: 'github.com/ACME/Tool', kind: 'github-repo', group: null, atom: true },
    { id: id('github.com/supabase/mcp'), address: 'github.com/supabase/mcp', kind: 'github-repo', group: 'mcp', atom: true },
  ],
  attestations: {
    [id(PLAYWRIGHT)]: [entry([person('0xA'), person('0xB', 2)], [person('0xC')])],
    [id(VIEM)]: [entry([person('0xa')])],
  } as unknown as ItemsRead['attestations'],
})

beforeEach(() => { state.items = read(); state.categories = {}; vi.mocked(loadItems).mockClear() })

describe('the people on a tool', () => {
  it('one read for all addresses, and the counts are the list\'s tiles\'', async () => {
    const tools = await mapToolsOf([{ address: PLAYWRIGHT, in: 'mcp' }, { address: VIEM, in: 'package' }, { address: 'npmjs.com/package/zod', in: 'package' }], NOW)
    expect(loadItems).toHaveBeenCalledTimes(1)
    const tiles = itemTilesOf(read(), NOW)
    for (const t of tools) {
      const tile = tiles.find((x) => x.id === t.id)
      expect(t.people).toEqual({ for: tile?.people ?? 0, against: tile?.against ?? 0 })
    }
    expect(tools.map((t) => t.address)).toEqual([PLAYWRIGHT, VIEM, 'npmjs.com/package/zod'])
    expect(tools[0].sides?.trust[0].people.map((p) => p.counts)).toEqual([true, false])
    expect(tools[2].sides).toBeNull()
  })
  it('a failed read is unread on every tool, never nobody', async () => {
    state.items = null
    const [t] = await mapToolsOf([{ address: PLAYWRIGHT, in: 'mcp' }], NOW)
    expect(t).toMatchObject({ people: null, sides: null })
    expect(await wholeMap(NOW)).toBeNull()
  })
  it('an atom that exists in another letter case is used as it is, once', async () => {
    const tools = await mapToolsOf([{ address: 'github.com/acme/tool', in: 'package' }, { address: 'github.com/Acme/tool', in: 'package' }], NOW)
    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({ id: id('github.com/ACME/Tool'), address: 'github.com/ACME/Tool' })
  })
  it('the whole map is the list: spoken first, then the quiet seeds; an unlisted tool nobody holds is not on it', async () => {
    expect((await wholeMap(NOW))!.map((t) => t.address)).toEqual([PLAYWRIGHT, VIEM, 'github.com/supabase/mcp'])
  })
  it('survives the wire (bigints)', async () => {
    const tools = await mapToolsOf([{ address: PLAYWRIGHT, in: 'mcp' }], NOW)
    expect(decodeFromCache(JSON.parse(JSON.stringify(encodeForCache(tools))))).toEqual(tools)
  })
})

describe('the order', () => {
  const t = (address: string, p: Partial<MapTool>): MapTool => ({ id: address, address, name: null, kind: 'tool', in: 'package', from: null, listed: false, category: 'none', people: { for: 0, against: 0 }, sides: null, ...p })
  const npm = (name: string, p: Partial<MapTool> = {}) => t(`npmjs.com/package/${name}`, p)
  const names = (tools: MapTool[]) => tools.map((x) => shortName(x.address))
  const spoken = { people: { for: 1, against: 0 } }

  it('spoken about, SDKs, MCP, browser tools, then the rest as before: our list, a declared category, the others (run 1d)', () => {
    expect(names(inMapOrder([
      npm('rest'), npm('unread', { category: 'unread' }), npm('rest-spoken', { people: { for: 0, against: 1 } }), npm('declared', { category: 'data:npm' }), t('github.com/obra/superpowers', { listed: true, category: 'coding:list' }),
      npm('playwright-core'), npm('chrome-devtools-mcp'), t('github.com/makenotion/notion-mcp-server', { listed: true }), npm('some-server', { in: 'mcp' }), npm('@anthropic-ai/sdk'), npm('openai'), npm('mcp-spoken', { in: 'mcp', ...spoken }),
    ]))).toEqual(['mcp-spoken', 'rest-spoken', 'openai', '@anthropic-ai/sdk', 'some-server', 'notion-mcp-server', 'chrome-devtools-mcp', 'playwright-core', 'superpowers', 'declared', 'rest', 'unread'])
  })
  it('inside each part, what the main folder names goes before what only an app names (run 1b)', () => {
    expect(names(inMapOrder([
      npm('app-rest', { listed: true, from: ['apps/web/package.json'] }), npm('main-rest', { from: ['package.json'] }), npm('openai', { from: ['apps/web/package.json'] }),
      npm('ollama', { from: ['package.json'] }), npm('app-spoken', { from: ['apps/web/.mcp.json'], ...spoken }),
    ]))).toEqual(['app-spoken', 'ollama', 'openai', 'main-rest', 'app-rest'])
  })
  it('one npm scope takes one place in the picture, the first of it; the list keeps all, and one people spoke about keeps its own', () => {
    const tools = inMapOrder([npm('@modelcontextprotocol/client'), npm('@modelcontextprotocol/sdk'), npm('@modelcontextprotocol/server'), npm('@babel/parser'), npm('@babel/traverse', spoken), npm('zod')])
    expect(names(tools)).toHaveLength(6)
    expect(names(drawnOf(tools))).toEqual(['@babel/traverse', '@modelcontextprotocol/sdk', 'zod'])
    expect(names(drawnOf(inMapOrder([npm('@babel/parser', spoken), npm('@babel/traverse', spoken)])))).toHaveLength(2)
    // PyPI has no scopes: two names are two makers for all we know.
    expect(drawnOf([t('pypi.org/project/opentelemetry-api', {}), t('pypi.org/project/opentelemetry-sdk', {})])).toHaveLength(2)
  })
  it('sixteen at most, and no order changes a count', () => {
    const tools = Array.from({ length: 40 }, (_, i) => npm(`p${i}`, { from: [i % 3 ? 'package.json' : 'apps/a/package.json'] })).concat(npm('openai', { from: ['apps/a/package.json'] }))
    expect(drawnOf(inMapOrder(tools))).toHaveLength(DRAWN_MAX)
    expect(countedOf(inMapOrder(tools))).toEqual(countedOf(tools))
    expect(countedOf(tools)).toMatchObject({ main: 26, more: 15 })
  })
})

describe('a line is the same person saying both worked', () => {
  it('Trust on both, whatever the letter case; Against joins nothing', async () => {
    const tools = await mapToolsOf([{ address: PLAYWRIGHT, in: 'mcp' }, { address: VIEM, in: 'package' }], NOW)
    expect(sharedLines(tools)).toEqual([{ a: id(PLAYWRIGHT), b: id(VIEM), people: 1 }])
    const r = read()
    r.attestations[id(VIEM)] = [entry([], [person('0xa')])] as never
    state.items = r
    expect(sharedLines(await mapToolsOf([{ address: PLAYWRIGHT, in: 'mcp' }, { address: VIEM, in: 'package' }], NOW))).toEqual([])
  })
})

describe('what a browser may send', () => {
  it('addresses exactly as the parser writes them, and nothing else', () => {
    expect(namedFromBrowser([{ address: VIEM, in: 'list', extra: 'x' }])).toEqual([{ address: VIEM, in: 'list' }])
    for (const bad of [null, {}, ['x'], [{ address: `https://${VIEM}`, in: 'mcp' }], [{ address: 'sk-secret', in: 'mcp' }], [{ address: VIEM, in: 'env' }], Array(301).fill({ address: VIEM, in: 'mcp' })]) expect(namedFromBrowser(bad)).toBeNull()
  })
})

it('short names', () => {
  expect(['github.com/a/b', 'npmjs.com/package/@s/n', 'pypi.org/project/x', 'cursor.com', 'hub.docker.com/r/a/b', 'github.com/a/b?skill=pdf'].map(shortName)).toEqual(['b', '@s/n', 'x', 'cursor.com', 'b', 'pdf'])
})
