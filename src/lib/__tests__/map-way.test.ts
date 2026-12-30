/** The map opens from the inside (2026-12-30): the way in the link, what the browser's entry keeps, and what neither says. */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { FROM_MAX, fromOf, mapHref } from '../map-links'
import { NO_NOTE, historyOf, hrefOfRoot, noteOf, rootWords, wayTo } from '../map-way'

const A = 'github.com/openclaw/openclaw'
const SDK = 'npmjs.com/package/@modelcontextprotocol/sdk'
const HONO = 'npmjs.com/package/hono'
const fromIn = (href: string) => { const p = new URL(href, 'https://a.b').searchParams; return fromOf(p.get('from'), p.get('q')!) }

describe('the way in the link', () => {
  it('goes there and comes back as it was, and without one the link is as before', () => {
    expect(mapHref(HONO, undefined, [A, SDK])).toBe('/map?q=npmjs.com/package/hono&from=github.com/openclaw/openclaw,npmjs.com/package/%40modelcontextprotocol/sdk')
    expect(fromIn(mapHref(HONO, undefined, [A, SDK]))).toEqual([A, SDK])
    expect(mapHref(HONO)).toBe('/map?q=npmjs.com/package/hono')
    expect(fromOf(null, HONO)).toEqual([])
  })
  it('each entry is read as q is; a bad one is dropped, and the good ones keep their order', () => {
    expect(fromOf('openclaw/openclaw,,https://user:pw@x.dev/a?k=1,{"mcpServers":{}},https://www.npmjs.com/package/@modelcontextprotocol/sdk?tab=x', HONO)).toEqual([A, SDK])
    expect(fromOf(`${A},http://10.0.0.1/x,${SDK}`, HONO)).toEqual([A, SDK])
    // No word somebody wrote, no host, no person: none of these has a map a tool can be opened from.
    for (const bad of ['The best tool ever', 'https://mcp.x.dev/mcp?key=secret-1', 'mcp.x.dev', 'somebody.eth', '0x139219107C1eBE569f543C581b3B807Cf6740006', 'github.com/anthropics/skills?skill=pdf']) expect(fromOf(bad, HONO), bad).toEqual([])
  })
  it('at most four before the open one, the nearest; the open one and a second time the same one are not on it', () => {
    const many = Array.from({ length: 9 }, (_, i) => `npmjs.com/package/p${i}`)
    expect(fromOf(many.join(','), HONO)).toEqual(many.slice(-FROM_MAX))
    expect(fromOf(`${SDK},${A},${HONO},${SDK.toUpperCase().replace('NPMJS.COM/PACKAGE', 'npmjs.com/package')}`, HONO)).toHaveLength(2)
    expect(fromOf(`${HONO},${A}`, HONO)).toEqual([A])
  })
})

describe('one more step', () => {
  it('the open one is added at the end, and the entry says how many steps lie behind it', () => {
    expect(wayTo(A, [], null, 0)).toEqual({ from: [A], way: { view: 'yours', pasted: false, root: null, depth: 1 } })
    expect(wayTo(SDK, [A], null, 1)).toEqual({ from: [A, SDK], way: { view: 'yours', pasted: false, root: null, depth: 2 } })
  })
  it('a way that began with two sides, a list, the whole map or a pasted text keeps its beginning while there is room', () => {
    const root = { kind: 'share', a: A, b: 'github.com/intuition-box/Atlas' } as const
    expect(wayTo(null, [], root, 0)).toEqual({ from: [], way: { view: 'yours', pasted: false, root, depth: 1 } })
    expect(wayTo('npmjs.com/package/p3', ['npmjs.com/package/p1', 'npmjs.com/package/p2'], root, 3).way.root).toEqual(root)
    expect(wayTo('npmjs.com/package/p4', ['npmjs.com/package/p1', 'npmjs.com/package/p2', 'npmjs.com/package/p3'], root, 4).way.root).toBeNull()
    expect(rootWords(root)).toBe('openclaw and Atlas')
    expect(hrefOfRoot(root)).toBe('/map?q=github.com/openclaw/openclaw&with=github.com/intuition-box/Atlas')
    expect(rootWords({ kind: 'list', addresses: [A, SDK] })).toBe('2 tools on one map')
    expect(hrefOfRoot({ kind: 'whole', q: null })).toBe('/map')
    expect(rootWords({ kind: 'pasted' })).toBe('Your agent')
    expect(hrefOfRoot({ kind: 'pasted' })).toBe('/map')
  })
})

describe('the note on the browser\'s entry', () => {
  it('is read back as it was written, beside whatever else is on the entry', () => {
    const way = wayTo(SDK, [A], { kind: 'list', addresses: [A] }, 1).way
    expect(historyOf({ __NA: true, ...noteOf(way) })).toEqual(way)
  })
  it('an entry without one, or with a broken one, says nothing', () => {
    for (const s of [null, undefined, 3, {}, { mapWay: null }, { mapWay: 'x' }]) expect(historyOf(s)).toEqual(NO_NOTE)
    expect(historyOf({ mapWay: { view: 'elsewhere', pasted: 'yes', root: { kind: 'share', a: 5 }, depth: -2 } })).toEqual(NO_NOTE)
    expect(historyOf({ mapWay: { view: 'yours', depth: 1.5, root: { kind: 'list', addresses: [] } } })).toEqual({ ...NO_NOTE, view: 'yours' })
  })
  it('of a pasted text it says only that there was one', () => {
    const { way } = wayTo(null, [], { kind: 'pasted' }, 0)
    expect(JSON.stringify(noteOf(way))).toBe('{"mapWay":{"view":"yours","pasted":false,"root":{"kind":"pasted"},"depth":1}}')
    expect(Object.keys(NO_NOTE)).toEqual(['view', 'pasted', 'root', 'depth'])
  })
})

describe('what is asked', () => {
  const page = readFileSync(path.join(__dirname, '../../components/map/MapPage.tsx'), 'utf8')
  it('one place asks for an address\'s map, and it is reached by the link\'s own two addresses and by a tap', () => {
    expect(page.match(/fetchAddressMap\(/g)).toHaveLength(1)
    expect(page.match(/readMap\((?:q|w), leaving\.signal\)/g)).toHaveLength(2)
    expect(page.match(/readMap\(/g)).toHaveLength(3)
    expect(page).toMatch(/const openTool = \(tool: MapTool\) => \{[^]*?void readMap\(at\.q\)/)
    // A second tap while it is read asks nothing.
    expect(page).toContain("if (does === null || does === 'reading') return")
  })
  it('nothing about a pasted text is written to the entry', () => {
    for (const m of page.match(/(?:pushState|replaceState)\([^\n]*/g) ?? []) expect(m).not.toMatch(/pastedBefore|\.tools|\.read\b|text/)
  })
})
