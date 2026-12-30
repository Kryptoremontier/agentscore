/** Under the picture the map asks (2026-12-29: a stranger mapped his repo and said nothing about any tool): which tool it names, and that it chooses nothing else. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { askedAbout, drawnOf, inMapOrder, type MapTool } from '../map-tools'
import { MAP_ASK_OTHER, MAP_ASK_WHOLE, MAP_SAY, mapAsk } from '../people-copy'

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
  const panel = readFileSync('src/components/map/MapPanel.tsx', 'utf8')
  it('the words: one question, the panel\'s two answers, and the way to another tool', () => {
    expect(mapAsk('react')).toBe('Used react? Did it work?')
    expect(MAP_SAY).toEqual({ trust: 'Trust: it worked', against: 'Against: it didn’t' })
    expect(MAP_ASK_OTHER).toBe('Or tap another tool.')
    expect(MAP_ASK_WHOLE).toBe('Tap a tool you’ve used.')
    const [picture, ask, legend] = [page.indexOf('<MapPicture'), page.indexOf('data-testid="map-ask"'), page.indexOf('<Legend items')]
    expect(picture).toBeLessThan(ask)
    expect(ask).toBeLessThan(legend)
    expect(page).not.toContain('Say it for')
  })
  it('one tool for the ring, the question and the panel; the whole map asks only after a tap', () => {
    expect(page).toContain('const chosen = (picked && known.get(picked)) || linked || ask || (')
    expect(page).toContain("const askedTool = view === 'whole' && !(picked && known.has(picked)) ? null : chosen")
    expect(page).toContain('selected: chosen?.id ?? null')
    expect(page).toContain('mapAsk(nameOf(askedTool))')
    expect(page).toContain('key={chosen.id} tool={chosen}')
  })
  it('a press picks the side for that tool and counts one number; it never picks a trust context', () => {
    const press = page.slice(page.indexOf('const sayFor = (side: Side) => {'), page.indexOf('// A link to one tool shows'))
    expect(press).toContain("tellFromMap('button')")
    expect(press).toContain('marked({ ...mark, side })')
    expect(press).not.toMatch(/context:/)
  })
  it('on a phone the panel asks nothing: only the side chosen, and a way to change it', () => {
    expect(panel).toContain("mark.side ? '' : 'hidden lg:block'")
    expect(panel).toContain("mark.side === side ? '' : 'hidden lg:block'")
    expect(panel).toMatch(/data-testid="map-say-change"\n\s*className="[^"]*lg:hidden"/)
  })
})

describe('bringing something into sight respects reduced motion', () => {
  // `html { scroll-behavior: smooth }` turns `behavior: 'auto'` into a moving scroll: 'instant' is the one that does not move.
  it('no scroll on the map or the list says "auto"', () => {
    for (const file of ['src/components/map/MapPage.tsx', 'src/app/agents/agents-client.tsx']) {
      expect(readFileSync(join(process.cwd(), file), 'utf8'), file).not.toMatch(/behavior: [^,)}]*'auto'/)
    }
  })
})
