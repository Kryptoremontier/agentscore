/** Under the picture the map asks (2026-12-29: a stranger mapped his repo and said nothing about any tool): which tool it names, and that it chooses nothing else. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { askedAbout, drawnOf, inMapOrder, type MapTool } from '../map-tools'
import { MAP_ASK, mapAskFor } from '../people-copy'

const tool = (address: string, over: Partial<MapTool> = {}): MapTool => ({
  id: address, address, name: null, kind: 'tool', in: 'package', from: ['package.json'], listed: false, category: 'none', people: { for: 0, against: 0 }, sides: null, ...over,
} as MapTool)
const npm = (name: string, over: Partial<MapTool> = {}) => tool(`npmjs.com/package/${name}`, over)
const LIT = { people: { for: 1, against: 0 } }

describe('which tool the map asks about', () => {
  it('a dark one, never the one somebody already spoke about', () => {
    const drawn = drawnOf(inMapOrder([npm('react'), npm('@0xintuition/protocol', { ...LIT, category: 'crypto:npm' }), npm('viem', { category: 'crypto:npm' }), npm('react-dom')]))
    expect(drawn[0].address).toContain('@0xintuition/protocol')
    expect(askedAbout(drawn)?.address).toBe('npmjs.com/package/viem')
  })
  it('not a base library when there is a choice: the order of map-first.ts, whatever order the picture has', () => {
    const list = [npm('react'), npm('playwright'), npm('@modelcontextprotocol/sdk'), npm('viem', { category: 'crypto:npm' }), npm('openai')]
    expect(askedAbout(list)?.address).toBe('npmjs.com/package/openai')
    expect(askedAbout(list.slice(0, 4))?.address).toBe('npmjs.com/package/@modelcontextprotocol/sdk')
    expect(askedAbout(list.slice(0, 2))?.address).toBe('npmjs.com/package/playwright')
    expect(askedAbout(list.slice(0, 1))?.address, 'nothing else to name').toBe('npmjs.com/package/react')
  })
  it('a registry’s warning puts a tool first in the picture, not in the question', () => {
    const warned = npm('request', { warnings: ['npm says: “deprecated”'] })
    expect(inMapOrder([npm('openai'), warned])[0]).toBe(warned)
    expect(askedAbout([warned, npm('openai')])?.address).toBe('npmjs.com/package/openai')
  })
  it('all lit, or none of them read: nothing to name', () => {
    expect(askedAbout([npm('viem', LIT), npm('openai', { people: { for: 0, against: 2 } })])).toBeNull()
    expect(askedAbout([npm('viem', { people: null }), npm('openai', LIT)])).toBeNull()
    expect(askedAbout([])).toBeNull()
  })
  it('"What we share": what both run on goes before a side’s own', () => {
    const both = [npm('react')]
    const own = [npm('openai')]
    expect(askedAbout([...both, ...own], both)?.address).toBe('npmjs.com/package/react')
    expect(askedAbout([npm('react', LIT), ...own], [npm('react', LIT)])?.address).toBe('npmjs.com/package/openai')
  })
})

describe('on the page', () => {
  const page = readFileSync('src/components/map/MapPage.tsx', 'utf8')
  it('one line and one button, directly under the picture and over the legend; no button on the whole map', () => {
    expect(MAP_ASK).toBe('Used one of these? Tap it and say if it worked.')
    expect(mapAskFor('viem')).toBe('Say it for viem')
    const [picture, ask, legend] = [page.indexOf('<MapPicture'), page.indexOf('data-testid="map-ask"'), page.indexOf('<Legend share')]
    expect(picture).toBeLessThan(ask)
    expect(ask).toBeLessThan(legend)
    expect(page).toContain("{ask && view !== 'whole' && <button")
  })
  it('the panel opens on that tool when nobody has picked, after the picked and the linked one; no side and no context is chosen', () => {
    expect(page).toContain('const chosen = (picked && known.get(picked)) || linked || ask || (')
    const press = page.slice(page.indexOf('const askNow = () => {'), page.indexOf('// A link to one tool shows'))
    expect(press.match(/setMark\(([^)]*)\)/)?.[1]).toBe('NO_MARK')
    expect(press).toContain("tellFromMap('button')")
  })
})
