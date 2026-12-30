/** Etap 16: people on the map are the list's own read, counted as the list counts them. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ItemsRead } from '../item-tiles'

const state = vi.hoisted(() => ({ items: null as unknown, categories: {} as Record<string, unknown>, warnings: {} as Record<string, string[]>, needs: {} as Record<string, string[]>, asks: true, warmed: [] as string[][], order: [] as string[] }))
vi.mock('../agents-page-data', () => ({ loadItems: vi.fn(async () => { if (!state.items) throw new Error('down'); return state.items }) }))
vi.mock('../item-category-read', () => ({ categoryOfAddress: vi.fn(async (a: string) => state.categories[a] ?? { status: 'none' }) }))
// What a registry says (Etap 17, run B) is its own read: here it answers what the test puts in, and reaches no network.
vi.mock('../registry-facts-read', () => ({
  factsOfAddress: vi.fn(async (a: string) => { state.order.push(`facts ${a}`); return { status: 'read', warnings: (state.warnings[a] ?? []).map((text) => ({ kind: 'deprecated', text })), ...(state.needs[a] ? { parts: { doc: { source: 'npm', found: true, needs: state.needs[a] } } } : {}) } }),
  warmFacts: vi.fn(async (addresses: readonly string[]) => { state.order.push('warm'); state.warmed.push([...addresses]) }),
}))
// The rule for a pasted address is one switch (lib/paste-rule.ts); a test turns it to read both sides of it.
vi.mock('../paste-rule', () => ({ get PASTED_ASKS_REGISTRIES() { return state.asks } }))
vi.mock('../item-data', () => ({ lookupItemForServer: vi.fn(async (a: string) => ({ status: 'no-atom', card: { id: `id-of-${a}`, item: { address: a } } })) }))

import { drawnToolsOf, mapToolsOf, mayAskRegistry, namedFromBrowser, toolLookup, wholeMap } from '../map-data'
import { categoryOfAddress } from '../item-category-read'
import { lookupItemForServer } from '../item-data'
import { factsOfAddress } from '../registry-facts-read'
import { readFileSync } from 'node:fs'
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

beforeEach(() => { state.items = read(); state.categories = {}; state.warnings = {}; state.needs = {}; state.asks = true; state.warmed = []; state.order = []; vi.mocked(factsOfAddress).mockClear(); vi.mocked(loadItems).mockClear(); vi.mocked(categoryOfAddress).mockClear(); vi.mocked(lookupItemForServer).mockClear() })

describe('the home page asks a registry only about what it draws (2026-12-30)', () => {
  const named = Array.from({ length: 60 }, (_, i) => ({ address: `pypi.org/project/lib${i}`, in: 'package' as const }))
  const many = [...named, { address: VIEM, in: 'package' as const }, { address: 'pypi.org/project/openai', in: 'package' as const }]
  it('16 of 62 are asked about; people and the count are over all of them', async () => {
    const tools = await drawnToolsOf(many, NOW)
    expect(tools).toHaveLength(62)
    const asked = vi.mocked(categoryOfAddress).mock.calls.map(([a]) => a)
    expect(asked).toHaveLength(DRAWN_MAX)
    expect(state.warmed.flat().sort()).toEqual([...asked].sort())
    expect(countedOf(tools)).toEqual(countedOf(await mapToolsOf(many, NOW)))
    expect(tools.find((t) => t.address === VIEM)!.people).toEqual({ for: 1, against: 0 })
  })
  it('the ones it draws are the ones it asked about, whatever the registries answer', async () => {
    for (let round = 0; round < 40; round++) {
      // Names of their own per round: a category this process has read is kept.
      const pages = named.map((t) => t.address.replace('lib', `r${round}lib`))
      pages.forEach((a, i) => { state.categories[a] = (i * 7 + round) % 3 ? { status: 'none' } : { status: 'declared', category: 'coding-agents', source: 'pypi', words: [] } })
      state.warnings = Object.fromEntries(pages.filter((_, i) => (i + round) % 5 === 0).map((a) => [a, ['Deprecated.']]))
      state.warmed = []
      const drawn = drawnOf(inMapOrder(await drawnToolsOf([...pages.map((address) => ({ address, in: 'package' as const })), ...many.slice(60)], NOW))).map((t) => t.address)
      expect(new Set(drawn)).toEqual(new Set(state.warmed.flat()))
    }
  })
  it('the first ones are the map\'s own: who spoke, then the kinds of map-first.ts', async () => {
    expect((await drawnToolsOf(many, NOW)).slice(0, 2).map((t) => t.address)).toEqual([VIEM, 'pypi.org/project/openai'])
  })
})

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

describe('what npm says goes together (2026-12-30)', () => {
  const CHART = 'npmjs.com/package/chart.js'
  const REACT_CHART = 'npmjs.com/package/react-chartjs-2'
  it('the names come from the facts already read: only the ones on this map, and one read per address as before', async () => {
    state.needs = { [REACT_CHART]: ['chart.js', 'tslib', 'react-chartjs-2'] }
    const tools = await mapToolsOf([{ address: CHART, in: 'package' }, { address: REACT_CHART, in: 'package' }], NOW)
    expect(tools.find((t) => t.address === REACT_CHART)!.needs).toEqual([CHART])
    expect(tools.find((t) => t.address === CHART)).not.toHaveProperty('needs')
    expect(vi.mocked(factsOfAddress).mock.calls.map(([a]) => a).sort()).toEqual([CHART, REACT_CHART])
  })
  it('a document that was not read names nothing', async () => {
    vi.mocked(factsOfAddress).mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'))
    for (const t of await mapToolsOf([{ address: CHART, in: 'package' }, { address: REACT_CHART, in: 'package' }], NOW)) expect(t).not.toHaveProperty('needs')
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
  it('a tool its registry warns about (Etap 17, run B) stands right after the ones people spoke about, is drawn among the sixteen, and keeps its own place', async () => {
    const warned = { warnings: ['Deprecated. npm says: "gone"'] }
    const many = Array.from({ length: 40 }, (_, i) => npm(`p${i}`, i % 2 ? { listed: true } : {}))
    const tools = inMapOrder([...many, npm('openai'), npm('@babel/parser'), npm('@babel/old', warned), npm('quiet-and-last', warned), npm('spoken', spoken)])
    expect(names(tools).slice(0, 4)).toEqual(['spoken', '@babel/old', 'quiet-and-last', 'openai'])
    const drawn = drawnOf(tools)
    expect(drawn).toHaveLength(DRAWN_MAX)
    expect(names(drawn)).toEqual(expect.arrayContaining(['@babel/old', 'quiet-and-last']))
    // One npm scope takes one place (the warned one's, which stands first), and two warned packages of one scope both keep theirs.
    expect(names(drawnOf(inMapOrder([npm('@babel/parser'), npm('@babel/old', warned), npm('@babel/core')])))).toEqual(['@babel/old'])
    expect(names(drawnOf(inMapOrder([npm('@babel/parser'), npm('@babel/old', warned), npm('@babel/older', warned)])))).toEqual(['@babel/old', '@babel/older'])
    // An empty list of warnings is no warning; and the mark is only an order: no count reads it.
    expect(names(inMapOrder([npm('a', { warnings: [] }), npm('b', warned)]))).toEqual(['b', 'a'])
    expect(countedOf(tools)).toEqual(countedOf(tools.map(({ warnings: _w, ...t }) => t as MapTool)))
    // The picture's data marks it, and the still picture draws the amber mark for it and for no other.
    const { sceneOf } = await import('../map-scene-data')
    const { mapImage } = await import('../map-image')
    const { WARNED } = await import('../map-icons')
    const scene = sceneOf('whole', 'my config', drawn, new Set())
    expect(scene.tools.filter((x) => x.warned).map((x) => x.name).sort()).toEqual(['@babel/old', 'quiet-and-last'])
    const svg = mapImage(scene, 390).svg
    expect(svg.match(/data-warned=""/g)).toHaveLength(2)
    expect(WARNED).toBe('#E0A94A')
    expect(svg).toContain(`fill="${WARNED}" data-warned=""`)
    expect(mapImage(sceneOf('whole', 'my config', drawn.map(({ warnings: _w, ...t }) => t as MapTool), new Set()), 390).svg).not.toContain('data-warned')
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

describe('Etap 17: where an address from a pasted text goes', () => {
  const PRIVATE = 'npmjs.com/package/@example-corp-private/secret-tool'
  const PRIVATE_PY = 'pypi.org/project/example-corp-internal'
  const PRIVATE_REPO = 'github.com/example-corp-private/monorepo'
  const LISTED = 'github.com/upstash/context7'
  const pasted = [{ address: PRIVATE, in: 'package' as const }, { address: PRIVATE_PY, in: 'package' as const }, { address: PRIVATE_REPO, in: 'list' as const }, { address: PLAYWRIGHT, in: 'mcp' as const }, { address: LISTED, in: 'mcp' as const }]
  const askedOfRegistries = () => [...new Set([...vi.mocked(categoryOfAddress).mock.calls.map((c) => c[0]), ...vi.mocked(factsOfAddress).mock.calls.map((c) => c[0])])].sort()

  it('the rule is one switch, and it is on: a ticked address is passed on (run B)', async () => {
    const { PASTED_ASKS_REGISTRIES } = await vi.importActual<typeof import('../paste-rule')>('../paste-rule')
    expect(PASTED_ASKS_REGISTRIES).toBe(true)
    for (const a of [PRIVATE, PRIVATE_PY, PRIVATE_REPO, PLAYWRIGHT, LISTED]) expect(mayAskRegistry(a, true)).toBe(true)
    // The words beside the ticks say where a ticked address goes: the same switch picks them.
    expect(readFileSync('src/components/map/MapPaste.tsx', 'utf8')).toContain('data-testid="map-paste-where">{mapPasteWhere(PASTED_ASKS_REGISTRIES)}')
  })
  it('run B: every address that was sent is asked about, with what its registry warns about; the people are still the list\'s one read', async () => {
    state.warnings = { [PRIVATE]: ['Deprecated. npm says: "gone"'] }
    const tools = await mapToolsOf(pasted, NOW, true)
    expect(askedOfRegistries()).toEqual([PRIVATE, PRIVATE_PY, PRIVATE_REPO, PLAYWRIGHT, LISTED].sort())
    expect(vi.mocked(loadItems).mock.calls).toEqual([[]])
    const of = (a: string) => tools.find((t) => t.address === a)!
    for (const t of tools) expect(t.asked).toBeUndefined()
    expect(of(PRIVATE).warnings).toEqual(['Deprecated. npm says: "gone"'])
    expect(of(PRIVATE_PY).warnings).toBeUndefined()
    expect(of(PLAYWRIGHT).people).toEqual({ for: 2, against: 1 })
  })
  it('a package of a listed tool: its own page is asked, and its warning names the package', async () => {
    const page = 'npmjs.com/package/@playwright/mcp'
    state.warnings = { [page]: ['Deprecated. npm says: "moved"'] }
    const [tool] = await mapToolsOf([{ address: PLAYWRIGHT, in: 'mcp', via: [page] }], NOW, true)
    expect(vi.mocked(factsOfAddress).mock.calls.map((c) => c[0]).sort()).toEqual([PLAYWRIGHT, page].sort())
    expect(tool).toMatchObject({ address: PLAYWRIGHT, via: [page], warnings: ['@playwright/mcp: Deprecated. npm says: "moved"'] })
    // Before any of them is read, all are warmed in one moment (every document, then every advisory question):
    // OSV gets one request for the whole map, not one per moment a document happened to arrive in.
    expect(state.warmed).toEqual([[PLAYWRIGHT, page]])
    expect(state.order[0]).toBe('warm')
    // Its people are the tool's: a package page adds none.
    expect(tool.people).toEqual({ for: 2, against: 1 })
  })
  it('a registry read that fails is no warning line on the map, and never an error for the whole map', async () => {
    vi.mocked(factsOfAddress).mockRejectedValueOnce(new Error('npm is down'))
    const tools = await mapToolsOf([{ address: PRIVATE, in: 'package' }], NOW, true)
    expect(tools).toHaveLength(1)
    expect(tools[0].warnings).toBeUndefined()
  })

  describe('with the switch back (run A\'s rule)', () => {
    beforeEach(() => { state.asks = false })
    it('which addresses may be asked about: any that was typed as an address, and of a pasted text only our list\'s', () => {
      expect(mayAskRegistry(PRIVATE, true)).toBe(false)
      expect(mayAskRegistry(PRIVATE_PY, true)).toBe(false)
      expect(mayAskRegistry(PRIVATE_REPO, true)).toBe(false)
      expect(mayAskRegistry(PLAYWRIGHT, true)).toBe(true)
      expect(mayAskRegistry(LISTED, true)).toBe(true)
      expect(mayAskRegistry(PRIVATE, false)).toBe(true)
      expect(mayAskRegistry(PRIVATE, true, false)).toBe(false)
    })
    it('the map of a paste: only the listed tools are asked about; the private names reach no registry reader', async () => {
      const tools = await mapToolsOf(pasted, NOW, true)
      // (A category this process was told a moment ago is not asked for twice.)
      for (const a of askedOfRegistries()) expect([PLAYWRIGHT, LISTED]).toContain(a)
      expect(vi.mocked(factsOfAddress).mock.calls.map((c) => c[0]).sort()).toEqual([PLAYWRIGHT, LISTED].sort())
      // The list's own read is one request for the whole list: no pasted address is in it.
      expect(vi.mocked(loadItems).mock.calls).toEqual([[]])
      const of = (a: string) => tools.find((t) => t.address === a)!
      for (const a of [PRIVATE, PRIVATE_PY, PRIVATE_REPO]) {
        expect(of(a).asked).toBe(false)
        expect(of(a).category).toBe('none')
        expect(of(a).listed).toBe(false)
        expect(of(a).people).toEqual({ for: 0, against: 0 })
        expect(of(a).warnings).toBeUndefined()
      }
      expect(of(PLAYWRIGHT).asked).toBeUndefined()
      expect(of(PLAYWRIGHT).people).toEqual({ for: 2, against: 1 })
    })
    it('before a statement: a pasted, unlisted address is answered "ask-first" and nobody is asked; with the person\'s go-ahead it is looked up', async () => {
      expect(await toolLookup(PRIVATE, true)).toEqual({ status: 'ask-first' })
      expect(await toolLookup(PRIVATE_REPO, true, false)).toEqual({ status: 'ask-first' })
      expect(vi.mocked(lookupItemForServer)).not.toHaveBeenCalled()
      expect(await toolLookup(PRIVATE, true, true)).toEqual({ status: 'ready', id: `id-of-${PRIVATE}`, address: PRIVATE })
      expect(await toolLookup(PLAYWRIGHT, true)).toMatchObject({ status: 'ready' })
      expect(vi.mocked(lookupItemForServer).mock.calls.map((c) => c[0])).toEqual([PRIVATE, PLAYWRIGHT])
    })
  })
  it('the same addresses on a repo\'s map (read from public files) are asked about, whatever the switch says', async () => {
    state.asks = false
    await mapToolsOf(pasted.slice(0, 3), NOW)
    expect(vi.mocked(factsOfAddress).mock.calls.map((c) => c[0]).sort()).toEqual([PRIVATE, PRIVATE_PY, PRIVATE_REPO].sort())
  })
  it('the paste\'s route says the addresses came from a paste, and the lookup\'s takes the address in the body', () => {
    expect(readFileSync('src/app/api/map/tools/route.ts', 'utf8')).toMatch(/mapToolsOf\(named, Date\.now\(\), true\)/)
    const tool = readFileSync('src/app/api/map/tool/route.ts', 'utf8')
    expect(tool).toMatch(/toolLookup\(address, body\?\.pasted === true, body\?\.allowed === true\)/)
    // The browser asks with the address in the body: it is in no URL.
    const client = readFileSync('src/lib/map-client.ts', 'utf8')
    expect(client).toMatch(/ask\('\/api\/map\/tool', \{ method: 'POST'/)
    expect(client).not.toMatch(/\/api\/map\/tool\?address=/)
  })
})
