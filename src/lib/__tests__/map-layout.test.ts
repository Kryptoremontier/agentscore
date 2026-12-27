/** Etap 16: the picture's promises on any width: nothing covers a name, nothing is cut, nothing leaves the picture. */
import { describe, expect, it } from 'vitest'
import { LABEL_LINE, placeAround, placeWhole, roughMeasure, wrapName } from '../map-layout'
import { MAP_COLORS, MAP_ICONS } from '../map-icons'
import type { MapGroupId } from '../map-tools'

const NAMES = ['@radix-ui/react-dropdown-menu', 'viem', '@modelcontextprotocol/sdk', 'class-variance-authority', '@tanstack/react-query', 'wagmi', 'next', 'framer-motion',
  'playwright-mcp', '@0xintuition/protocol', 'opentelemetry-exporter-otlp-proto-http', 'zod', 'mcp-server-cloudflare', 'tailwindcss-animate', 'docs.mcp.cloudflare.com', 'react']
const WIDTHS = [328, 358, 390, 520, 640, 760]
type Rect = { x0: number; x1: number; y0: number; y1: number; of: number }
const crosses = (a: Rect, b: Rect) => a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5

describe('one thing in the middle', () => {
  it('no name covers a name or a node, from a phone to a desktop, for 0 to 16 tools', () => {
    for (const w of WIDTHS) for (let n = 0; n <= NAMES.length; n++) {
      const p = placeAround('agentscore', NAMES.slice(0, n), w, roughMeasure)
      const rects: Rect[] = [p.center, ...p.nodes].flatMap((o, of) => {
        const half = Math.max(...o.lines.map(roughMeasure)) / 2
        return [{ x0: o.x - o.r, x1: o.x + o.r, y0: o.y - o.r, y1: o.y + o.r, of }, { x0: o.x - half, x1: o.x + half, y0: o.y + o.r + 4, y1: o.y + o.r + 4 + o.lines.length * LABEL_LINE, of }]
      })
      for (const r of rects) {
        expect(r.x0, `${w}/${n}`).toBeGreaterThanOrEqual(-0.5)
        expect(r.x1).toBeLessThanOrEqual(w + 0.5)
        expect(r.y0).toBeGreaterThanOrEqual(-0.5)
        expect(r.y1).toBeLessThanOrEqual(p.height + 0.5)
      }
      for (const a of rects) for (const b of rects) if (a.of < b.of) expect(crosses(a, b), `${w} px, ${n} tools: ${a.of} and ${b.of}`).toBe(false)
      expect(p.height, `${w}/${n}`).toBeLessThanOrEqual(w < 520 ? 1000 : 900)
    }
  })
  it('the same names give the same picture', () => {
    expect(placeAround('a', NAMES, 358, roughMeasure)).toEqual(placeAround('a', NAMES, 358, roughMeasure))
  })
})

describe('a name is never cut', () => {
  it('every letter is there, on lines that fit', () => {
    for (const name of [...NAMES, 'a'.repeat(60)]) {
      const lines = wrapName(name, 82, roughMeasure)
      expect(lines.join('')).toBe(name)
      for (const l of lines) expect(roughMeasure(l)).toBeLessThanOrEqual(82)
    }
  })
})

describe('the whole map', () => {
  const ids = Object.keys(MAP_COLORS) as MapGroupId[]
  it('groups never cover each other; every tool stands in its own group, inside the picture', () => {
    for (const w of WIDTHS) for (const center of [true, false]) {
      const tools = ids.flatMap((group, i) => Array.from({ length: i === 0 ? 22 : 1 + (i * 5) % 9 }, (_, j) => ({ group, mine: j === 0 })))
      const p = placeWhole(tools, (id) => (id === 'none' ? 'No category declared' : id), center, w, roughMeasure)
      p.nodes.forEach((o, i) => {
        expect(o.x - o.r).toBeGreaterThanOrEqual(-0.5)
        expect(o.x + o.r).toBeLessThanOrEqual(w + 0.5)
        expect(o.y - o.r).toBeGreaterThanOrEqual(-0.5)
        expect(o.y + o.r).toBeLessThanOrEqual(p.height + 0.5)
        for (let j = i + 1; j < p.nodes.length; j++) if (tools[i].group !== tools[j].group) {
          expect(Math.hypot(o.x - p.nodes[j].x, o.y - p.nodes[j].y), `${w}: ${tools[i].group} and ${tools[j].group}`).toBeGreaterThanOrEqual(o.r + p.nodes[j].r - 0.5)
        }
      })
    }
  })
})

it('every group has an icon and a colour, and no colour is a green or a red', () => {
  for (const [id, hex] of Object.entries(MAP_COLORS)) {
    expect(MAP_ICONS[id as MapGroupId].length).toBeGreaterThan(0)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    expect(g > r * 1.15 && g > b * 1.15, `${id} is green`).toBe(false)
    expect(r > g * 2 && r > b * 2, `${id} is red`).toBe(false)
  }
})
