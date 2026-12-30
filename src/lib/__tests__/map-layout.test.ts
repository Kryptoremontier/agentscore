/** Etap 16: the picture's promises on any width: nothing covers a name, nothing is cut, nothing leaves the picture. */
import { describe, expect, it } from 'vitest'
import { LABEL_LINE, OWN_DOTS_MAX, SHARED_DRAWN_MAX, placeAround, placeShare, placeWhole, roughMeasure, wrapName } from '../map-layout'
import { MAP_COLORS, MAP_ICONS } from '../map-icons'
import { HOME_TYPE, HOME_WIDTHS } from '../map-home'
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

type Thing = { x: number; y: number; r: number; lines: string[] }
/** The name under a node, as a rectangle; null = it has none. */
const nameOf = (o: Thing, of: number): Rect | null => {
  if (!o.lines.length) return null
  const half = Math.max(...o.lines.map(roughMeasure)) / 2
  return { x0: o.x - half, x1: o.x + half, y0: o.y + o.r + 4, y1: o.y + o.r + 4 + o.lines.length * LABEL_LINE, of }
}
/** Nothing leaves the picture; no two nodes touch; no name covers another name or another thing's node. */
function holds(things: readonly Thing[], width: number, height: number, what: string) {
  const names = things.map(nameOf)
  things.forEach((o, i) => {
    for (const r of [{ x0: o.x - o.r, x1: o.x + o.r, y0: o.y - o.r, y1: o.y + o.r, of: i }, ...(names[i] ? [names[i]!] : [])]) {
      expect(r.x0, what).toBeGreaterThanOrEqual(-0.5)
      expect(r.x1, what).toBeLessThanOrEqual(width + 0.5)
      expect(r.y0, what).toBeGreaterThanOrEqual(-0.5)
      expect(r.y1, what).toBeLessThanOrEqual(height + 0.5)
    }
    for (let j = i + 1; j < things.length; j++) {
      const b = things[j]
      expect(Math.hypot(o.x - b.x, o.y - b.y), `${what}: nodes ${i} and ${j}`).toBeGreaterThanOrEqual(o.r + b.r - 0.5)
      if (names[i] && names[j]) expect(crosses(names[i]!, names[j]!), `${what}: names ${i} and ${j}`).toBe(false)
    }
    things.forEach((b, j) => {
      if (j !== i && names[i]) expect(crosses(names[i]!, { x0: b.x - b.r, x1: b.x + b.r, y0: b.y - b.r, y1: b.y + b.r, of: j }), `${what}: the name of ${i} and node ${j}`).toBe(false)
    })
  })
}

describe('a list of tools: a ring with nothing in the middle (run 2)', () => {
  it('no name covers a name or a node for 1 to 12 tools, and nothing stands in the middle of more than one', () => {
    for (const w of WIDTHS) for (let n = 1; n <= 12; n++) {
      const p = placeAround('', NAMES.slice(0, n), w, roughMeasure, { ring: true })
      expect(p.center.shown).toBe(false)
      expect(p.center.lines).toEqual([])
      expect(p.nodes).toHaveLength(n)
      holds(p.nodes, w, p.height, `${w} px, ${n} tools`)
      expect(p.height, `${w}/${n}`).toBeLessThanOrEqual(w < 520 ? 1000 : 900)
    }
  })
  it('one tool stands in the middle of its picture', () => {
    const p = placeAround('', ['viem'], 390, roughMeasure, { ring: true })
    expect(Math.abs(p.nodes[0].x - 195)).toBeLessThan(1)
  })
})

describe('two repos and what they share (run 2)', () => {
  it('no name covers a name, a node or a dot, on any width, for 0 to 18 shared tools', () => {
    const many = [...NAMES, 'langchain-community', '@anthropic-ai/sdk']
    for (const w of WIDTHS) for (const n of [0, 1, 2, 5, 6, 9, 12, 13, 18]) for (const [ownA, ownB] of [[0, 0], [3, 12], [40, 7]]) {
      const p = placeShare('agentscore', 'a-rather-long-repository-name', many.slice(0, n), ownA, ownB, w, roughMeasure)
      expect(p.nodes).toHaveLength(n + Math.min(ownA, OWN_DOTS_MAX) + Math.min(ownB, OWN_DOTS_MAX))
      holds([...p.centers, ...p.nodes], w, p.height, `${w} px, ${n} shared, ${ownA}/${ownB} own`)
      expect(p.height, `${w}/${n}`).toBeLessThanOrEqual(1300)
    }
  })
  it('draws at most 18 shared tools and 12 dots a side; the same input gives the same picture', () => {
    const names = Array.from({ length: 30 }, (_, i) => `tool-${i}`)
    const p = placeShare('a', 'b', names, 50, 50, 390, roughMeasure)
    expect(p.nodes).toHaveLength(SHARED_DRAWN_MAX + 2 * OWN_DOTS_MAX)
    expect(placeShare('a', 'b', names, 50, 50, 390, roughMeasure)).toEqual(p)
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

describe('the picture a person shares (2026-12-30)', () => {
  const scoped = ['@modelcontextprotocol/sdk', '@opentelemetry/api', '@agentclientprotocol/sdk', '@anthropic-ai/sdk', ...NAMES].filter((n, i, a) => a.indexOf(n) === i)
  const piecesOf = (n: string) => n.split(/(?<=[-/._ ])/)
  /** No line ends inside a word: every line is whole pieces of the name. */
  const whole = (name: string, lines: readonly string[]) => {
    expect(lines.join('')).toBe(name)
    const ends = new Set(piecesOf(name).reduce<number[]>((at, p) => [...at, (at[at.length - 1] ?? 0) + p.length], []))
    let at = 0
    for (const l of lines) { at += l.length; expect(ends.has(at), `${name}: ${lines.join(' | ')}`).toBe(true) }
  }
  it('no name is cut inside a word, on any width, around one and between two; nothing covers anything', () => {
    for (const w of [340, 420, 500, 580, 660, 740, 820]) for (const n of [1, 5, 10, 12]) {
      const p = placeAround('agentscore', scoped.slice(0, n), w, roughMeasure, { uncut: true })
      p.nodes.forEach((o, i) => whole(scoped[i], o.lines))
      holds([p.center, ...p.nodes], w, p.height, `${w} px, ${n}`)
      const s = placeShare('viewpoint', 'agentscore', scoped.slice(0, n), 3, 12, w, roughMeasure, true)
      s.nodes.slice(0, n).forEach((o, i) => whole(scoped[i], o.lines))
      holds([...s.centers, ...s.nodes], w, s.height, `two, ${w} px, ${n}`)
    }
  })
})

describe('a scope is broken at its slash (2026-12-30)', () => {
  // What the home page's three maps drew on 2026-12-30.
  const HOME = [
    ['openai', '@anthropic-ai/sdk', '@google/genai', '@agentclientprotocol/sdk', '@modelcontextprotocol/sdk', 'chrome-devtools-mcp', 'playwright-core', '@earendil-works/pi-tui', '@opentelemetry/api', '@babel/generator', '@clack/core', '@grammyjs/transformer-throttler', '@homebridge/ciao', '@lydell/node-pty', '@mozilla/readability', '@resvg/resvg-js'],
    ['@anthropic-ai/claude-agent-sdk', '@modelcontextprotocol/sdk', '@actions/core', '@octokit/graphql', 'node-fetch', 'shell-quote', 'zod'],
    ['openai', '@modelcontextprotocol/server', 'browser-harness', '@playwright/test', 'fire', 'tomli-w', 'ruamel-yaml', 'ruamel-yaml-clib', 'requests', 'js-yaml', 'semver', 'certifi', 'truststore', 'python-dotenv', 'httpx', 'rich'],
  ]
  const scopeWhole = (name: string, lines: readonly string[], where: string) => {
    const scope = /^@[^/]+\//.exec(name)?.[0]
    // The scope's own marks may break it ("@earendil-" / "works/"); a letter never stands apart from its word.
    if (scope) expect(name.startsWith(scope) && lines.slice(0, -1).every((_, i) => /[-/._]$/.test(lines.slice(0, i + 1).join(''))), `${where}: ${lines.join(' | ')}`).toBe(true)
  }
  it('on the home page\'s three maps, at both sizes', () => {
    for (const size of ['phone', 'wide'] as const) for (const names of HOME) {
      const p = placeAround('OpenClaw', names, HOME_WIDTHS[size], (text) => (text.length * 7.2 * HOME_TYPE[size]) / 13, { tight: true })
      p.nodes.forEach((n, i) => scopeWhole(names[i], n.lines, size))
    }
  })
  it('on /map and between two sides, on any width', () => {
    for (const w of WIDTHS) for (const names of HOME) {
      placeAround('x', names, w, roughMeasure).nodes.forEach((n, i) => scopeWhole(names[i], n.lines, `${w}`))
      placeShare('viewpoint', 'agentscore', names, 3, 3, w, roughMeasure).nodes.slice(0, names.length).forEach((n, i) => scopeWhole(names[i], n.lines, `two, ${w}`))
    }
  })
  it('a word that has to be cut never leaves two or three letters alone', () => {
    expect(wrapName('@modelcontextprotocol/sdk', 140, roughMeasure)[0]).toBe('@modelcontextproto')
    for (const w of [60, 76, 100, 128]) for (const l of wrapName('opentelemetryexporterotlpprotohttp', w, roughMeasure)) expect(l.length).toBeGreaterThanOrEqual(4)
  })
})
