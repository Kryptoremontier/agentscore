/** Etap 16, run 1d: the living map on the home page: its words and numbers are the read's, and all of it is in the HTML. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))

import type { MapAnswer } from '../map-address'
import type { MapTool } from '../map-tools'
import { HOME_MAPS, HOME_TYPE, HOME_WIDTHS, homeMapsOf, type HomeSize } from '../map-home'
import { readHomeMaps } from '../map-home-data'
import { LABEL_LINE } from '../map-layout'
import { HomeMap } from '../../components/landing/HomeMap'

afterEach(() => vi.restoreAllMocks())

const tool = (address: string, p: Partial<MapTool> = {}): MapTool =>
  ({ id: `0x${address.length}${address}`, address, name: null, kind: 'tool', in: 'package', from: ['package.json'], listed: false, category: 'none', people: { for: 0, against: 0 }, sides: null, ...p })
const LONG = ['@anthropic-ai/claude-agent-sdk', 'opentelemetry-exporter-otlp-proto-http', '@radix-ui/react-dropdown-menu', '@modelcontextprotocol/sdk']
const repo = (address: string, n: number, p: (i: number) => Partial<MapTool> = () => ({})): MapAnswer => ({
  status: 'repo', found: { repo: address } as never, center: tool(address, { kind: 'agent' }),
  tools: Array.from({ length: n }, (_, i) => tool(`npmjs.com/package/${LONG[i] ?? `some-package-${i}`}`, p(i))),
})
const at = '2026-12-27T20:00:00.000Z'
const good = () => homeMapsOf([{ answer: repo(HOME_MAPS[0].address, 72), readAt: at }, { answer: repo(HOME_MAPS[1].address, 10), readAt: at }, { answer: repo(HOME_MAPS[2].address, 51), readAt: at }])

describe('what is said over it', () => {
  it('the number is the main folder\'s, as on /map; the second sentence is about the people read', () => {
    const [m] = homeMapsOf([{ answer: repo(HOME_MAPS[0].address, 83, (i) => ({ from: [i < 72 ? 'package.json' : 'apps/web/package.json'] })), readAt: at }])
    expect(m).toMatchObject({ status: 'read', count: 72, said: 'Nobody has said if they work.', readAt: at })
    const [spoken] = homeMapsOf([{ answer: repo(HOME_MAPS[0].address, 72, (i) => (i === 3 ? { people: { for: 1, against: 0 } } : {})), readAt: at }])
    expect(spoken.said).toBe('People have spoken about 1 of them.')
    expect(spoken.scene.tools[0]).toMatchObject({ id: `npmjs.com/package/${LONG[3]}`, people: 'lit' })
    const [unread] = homeMapsOf([{ answer: repo(HOME_MAPS[0].address, 72, () => ({ people: null })), readAt: at }])
    expect(unread.said).toBe('Couldn’t read who has spoken about them.')
  })
  it.each([['nothing answered', null], ['GitHub asks to slow down', { status: 'slow' }], ['none of the files', { status: 'no-files', repo: 'a/b', center: tool('github.com/a/b') }], ['files with no tools', repo('github.com/a/b', 0)]])('%s: no number, no tools, and it says so', (_what, answer) => {
    const maps = homeMapsOf([{ answer: answer as MapAnswer | null, readAt: at }])
    expect(maps).toHaveLength(HOME_MAPS.length)
    expect(maps[0]).toMatchObject({ status: 'unread', count: null, said: null, readAt: null, scene: { tools: [] } })
    const html = renderToStaticMarkup(createElement(HomeMap, { maps }))
    expect(html).toContain('Couldn’t read what OpenClaw runs on right now.')
    expect(html).not.toMatch(/\d+ tools?|Nobody has said/)
  })
})

describe('the read', () => {
  it('one that fails or never ends is unread; the others are drawn', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const maps = await readHomeMaps((async (q: string) => {
      if (q === HOME_MAPS[0].address) throw new Error('down')
      if (q === HOME_MAPS[1].address) return new Promise(() => {})
      return repo(q, 51)
    }) as never, 20)
    expect(maps.map((m) => [m.name, m.status, m.count])).toEqual([['OpenClaw', 'unread', null], ['Claude Code Action', 'unread', null], ['Hermes Agent', 'read', 51]])
  })
})

describe('what the home page asks for (2026-12-30)', () => {
  it('only the tools it draws: the read is told so', async () => {
    const asked: unknown[][] = []
    await readHomeMaps((async (...a: unknown[]) => { asked.push(a); return repo(a[0] as string, 5) }) as never)
    expect(asked).toEqual(HOME_MAPS.map((m) => [m.address, true]))
  })
})

describe('where everything stands', () => {
  it('one height for the three maps, in both sizes; no name covers another, and none leaves the picture', () => {
    const maps = good()
    for (const size of ['phone', 'wide'] as HomeSize[]) {
      expect(new Set(maps.map((m) => m.places[size].height)).size, size).toBe(1)
      for (const m of maps) {
        const p = m.places[size]
        expect(p.width).toBe(HOME_WIDTHS[size])
        const rects = [p.center, ...p.nodes].map((o) => {
          const half = Math.max(o.r, ...o.lines.map((l) => l.length * 7.2 * (HOME_TYPE[size] / 13) / 2))
          return { x0: o.x - half, x1: o.x + half, y0: o.y + o.r + 4, y1: o.y + o.r + 4 + o.lines.length * LABEL_LINE }
        })
        rects.forEach((a, i) => {
          expect(a.x0, `${m.name} ${size} ${i}`).toBeGreaterThanOrEqual(-1)
          expect(a.x1, `${m.name} ${size} ${i}`).toBeLessThanOrEqual(p.width + 1)
          expect(a.y1).toBeLessThanOrEqual(p.height + 1)
          rects.slice(i + 1).forEach((b, j) => expect(a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1, `${m.name} ${size}: ${i} and ${i + 1 + j}`).toBe(false))
        })
      }
    }
  })
  it('a phone\'s picture is short enough for its middle to be on the first screen', () => {
    expect(good()[0].places.phone.height).toBeLessThanOrEqual(560)
  })
})

describe('the HTML the server sends', () => {
  it('the sentences, the number in the accent, a still picture in both sizes with every name, and a link on every tool', () => {
    const maps = good()
    const html = renderToStaticMarkup(createElement(HomeMap, { maps }))
    expect(html).toContain('OpenClaw runs on <span class="text-accent">72 tools</span>.')
    expect(html).toContain('Nobody has said if they work.')
    expect(html).toContain('data-testid="home-map-still-phone"')
    expect(html).toContain('data-testid="home-map-still-wide"')
    expect(html).not.toContain('<canvas')
    for (const t of maps[0].scene.tools) {
      expect(html, t.id).toContain(`href="/map?q=github.com/openclaw/openclaw&amp;tool=${encodeURIComponent(t.id).replace(/%2F/g, '/')}" aria-label="${t.name}"`)
    }
    expect(html).toContain('href="/map?q=github.com/openclaw/openclaw" aria-label="openclaw"')
    for (const m of HOME_MAPS) expect(html).toContain(`>${m.name}</button>`)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  })
})
