/**
 * Families on the map (2026-12-30): tools that go together stand side by side, by what npm says and
 * never by a name's look. The sixteen tools are the ones drawn for the first outside person's repo
 * (intuition-box/signal-finder), with what npm's latest versions named on that day.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { HUB_FROM, familiesOf, familyPlaces, goesWith } from '../map-families'
import { LABEL_LINE, placeAround, roughMeasure } from '../map-layout'
import { sceneOf } from '../map-scene-data'
import { readRegistryDoc, refOfKey } from '../registry-docs'
import { mapGoesWith } from '../people-copy'
import type { MapTool } from '../map-tools'

const page = (name: string) => `npmjs.com/package/${name}`
const tool = (name: string, needs: string[] = [], over: Partial<MapTool> = {}): MapTool => ({
  id: name, address: page(name), name, group: null, category: 'none', in: 'package', from: null, people: null, needs: needs.map(page), ...over,
} as unknown as MapTool)
const HIS: MapTool[] = [
  tool('@0xintuition/protocol', ['viem']), tool('graphql-request', ['graphql']), tool('@testing-library/dom'), tool('@wagmi/connectors', ['viem']),
  tool('@web3-react/core'), tool('buffer'), tool('chart.js'), tool('ethers'), tool('react-chartjs-2', ['chart.js']), tool('stream-browserify'), tool('viem'),
  tool('wagmi', ['@wagmi/connectors', 'viem', '@tanstack/react-query']), tool('web-vitals'), tool('@tanstack/react-query'), tool('graphql'), tool('process'),
]
const sets = (tools: readonly MapTool[]) => familiesOf(tools).map((f) => [...f.members].sort())

describe('who goes with whom', () => {
  it('his three pairs, checked on npm; viem is named by three and makes no family', () => {
    expect(sets(HIS)).toEqual([['graphql', 'graphql-request'], ['@tanstack/react-query', '@wagmi/connectors', 'wagmi'], ['chart.js', 'react-chartjs-2']])
    expect(familiesOf(HIS).flatMap((f) => f.lines).flat()).not.toContain('viem')
    const words = (name: string) => goesWith(HIS.find((t) => t.name === name)!, HIS).map((t) => t.name!)
    expect(mapGoesWith(words('react-chartjs-2'))).toBe('Goes with chart.js (npm).')
    expect(mapGoesWith(words('chart.js'))).toBe('Goes with react-chartjs-2 (npm).')
    expect(mapGoesWith(words('wagmi'))).toBe('Goes with @wagmi/connectors and @tanstack/react-query (npm).')
    expect(words('viem')).toEqual([])
    expect(words('ethers')).toEqual([])
  })
  it('a hub is a tool that three of the drawn ones name; two still make a family', () => {
    expect(HUB_FROM).toBe(3)
    const named = (by: number) => [tool('react'), ...Array.from({ length: by }, (_, i) => tool(`part${i}`, ['react']))]
    expect(sets(named(2))).toEqual([['part0', 'part1', 'react']])
    expect(sets(named(3))).toEqual([])
  })
  it('one npm scope is a family with one line fewer than it has members; a scope that only looks alike is not', () => {
    const [f] = familiesOf([tool('@acme/a'), tool('@acme/b'), tool('@acme/c'), tool('@acme-x/d')])
    expect(f.members.sort()).toEqual(['@acme/a', '@acme/b', '@acme/c'])
    expect(f.lines).toHaveLength(2)
  })
  it('never by a name\'s look: nothing read, nothing named, another registry', () => {
    expect(sets([tool('chart.js'), tool('react-chartjs-2'), tool('graphql'), tool('graphql-request')])).toEqual([])
    const unread = HIS.map(({ needs: _, ...t }) => t as MapTool)
    expect(sets(unread)).toEqual([])
    // PyPI's openai is not npm's.
    expect(sets([tool('langchain', ['openai']), tool('openai', [], { address: 'pypi.org/project/openai' })])).toEqual([])
  })
  it('a listed tool is known by its packages\' npm pages', () => {
    const listed = tool('acme-mcp', [], { address: 'github.com/acme/mcp', via: [page('@acme/mcp')] } as Partial<MapTool>)
    expect(sets([listed, tool('acme-client', ['@acme/mcp'])])).toEqual([['acme-client', 'acme-mcp']])
  })
  it('the names come out of the document that is read anyway: dependencies and peerDependencies, not devDependencies', async () => {
    const asked: string[] = []
    const doc = await readRegistryDoc(refOfKey('npm:react-chartjs-2'), async (url) => {
      asked.push(url)
      return new Response(JSON.stringify({ name: 'react-chartjs-2', version: '5.3.0', peerDependencies: { 'chart.js': '^4', React: '^19' }, dependencies: { tslib: '1' }, devDependencies: { vitest: '3' } }), { status: 200 })
    }, () => 0)
    expect(asked, 'the one request of before').toHaveLength(1)
    expect(doc).toMatchObject({ found: true, needs: expect.arrayContaining(['chart.js', 'react', 'tslib']) })
    expect(JSON.stringify(doc)).not.toContain('vitest')
  })
})

describe('where they stand', () => {
  type Rect = { x0: number; x1: number; y0: number; y1: number }
  const crosses = (a: Rect, b: Rect) => a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5
  const placed = (tools: readonly MapTool[], width: number, tight = false) => {
    const families = familyPlaces({ tools, families: familiesOf(tools) })
    return { families, ...placeAround('signal-finder', tools.map((t) => t.name!), width, roughMeasure, { families, tight }) }
  }
  const holds = (tools: readonly MapTool[], width: number, tight = false) => {
    const p = placed(tools, width, tight)
    const rects = [p.center, ...p.nodes].map((o): Rect[] => {
      const half = Math.max(...o.lines.map(roughMeasure)) / 2
      return [{ x0: o.x - o.r, x1: o.x + o.r, y0: o.y - o.r, y1: o.y + o.r }, { x0: o.x - half, x1: o.x + half, y0: o.y + o.r + 4, y1: o.y + o.r + 4 + o.lines.length * LABEL_LINE }]
    })
    const wrong: string[] = []
    rects.forEach((mine, i) => {
      for (const r of mine) if (r.x0 < -0.5 || r.x1 > width + 0.5 || r.y0 < -0.5 || r.y1 > p.height + 0.5) wrong.push(`${width}: ${i} leaves the picture`)
      for (let j = i + 1; j < rects.length; j++) if (mine.some((a) => rects[j].some((b) => crosses(a, b)))) wrong.push(`${width}: ${i} and ${j} touch`)
    })
    expect(wrong).toEqual([])
    return p
  }
  const WIDTHS = [358, 390, 430, 520, 640, 768, 900, 1000, 1100, 1200]

  it('his sixteen, 358 to 1200 px: no name covers a name or a node, and a line of a family is short', () => {
    for (const w of WIDTHS) {
      const p = holds(HIS, w)
      expect(p.families).toHaveLength(3)
      for (const f of familiesOf(HIS)) for (const [a, b] of f.lines) {
        const [m, n] = [a, b].map((id) => p.nodes[HIS.findIndex((t) => t.id === id)])
        // Side by side: nobody else stands between the two.
        const between = p.nodes.filter((o) => o !== m && o !== n && Math.abs((n.x - m.x) * (m.y - o.y) - (m.x - o.x) * (n.y - m.y)) / Math.hypot(n.x - m.x, n.y - m.y) < o.r
          && (o.x - m.x) * (n.x - m.x) + (o.y - m.y) * (n.y - m.y) > 0 && (o.x - n.x) * (m.x - n.x) + (o.y - n.y) * (m.y - n.y) > 0)
        expect(between, `${w}: ${a} and ${b}`).toEqual([])
        expect(Math.hypot(m.x - n.x, m.y - n.y), `${w}: ${a} and ${b}`).toBeLessThanOrEqual(w < 520 ? 150 : 170)
      }
    }
  })
  it('the home page\'s two sizes, and one family of 2 to 16 among sixteen', () => {
    for (const w of [358, 520]) holds(HIS, w, true)
    for (const size of [2, 4, 5, 6, 9, 16]) {
      const some = Array.from({ length: 16 }, (_, i) => tool(i < size ? `@acme/a-longer-name-${i}` : `another-long-name-${i}`))
      for (const w of [358, 520, 1200]) holds(some, w)
    }
  })
  it('no family, no change: the picture is the one from before', () => {
    const names = HIS.map((t) => t.name!)
    expect(placeAround('x', names, 358, roughMeasure, { families: [] })).toEqual(placeAround('x', names, 358, roughMeasure))
  })
  it('only "Yours" and a list have them; the whole map stands by category', () => {
    expect(sceneOf('yours', 'signal-finder', HIS, new Set()).families).toHaveLength(3)
    expect(sceneOf('yours', null, HIS, new Set()).families).toHaveLength(3)
    expect(sceneOf('whole', null, HIS, new Set()).families).toEqual([])
  })
})

describe('it counts nothing', () => {
  it('only the map reads it (map-never-counts.test.ts walks every map-* file from the tier, the gate, the order and the stats)', () => {
    const walker = readFileSync(path.join(__dirname, 'map-never-counts.test.ts'), 'utf8')
    expect(walker).toMatch(/map-/)
    // The order and the choice of the sixteen take only the type's words from the same file, never a family.
    const tools = readFileSync(path.join(__dirname, '..', 'map-tools.ts'), 'utf8')
    expect(tools).not.toMatch(/import[^\n]*map-families'/)
    expect(tools).not.toMatch(/\.needs\b/)
  })
})
