/**
 * The name of the node a person picked (a bug from the first outside tester, 2026-12-29: picking
 * figma/mcp-server-guide on the whole map drew its name cut in half by the picture's bottom edge).
 * Whole and inside the picture on all four sides, for every tool on the list, wherever a node is dragged,
 * and readable where it stands on other words. The last part runs the picture itself on a canvas that
 * only writes down what it was told to draw.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { placePicked, placeShare, placeWhole, roughMeasure, type Rect } from '../map-layout'
import { createScene, type SceneData } from '../map-scene'
import { groupName } from '../map-scene-data'
import { shortName } from '../map-tools'
import { SEED_ITEMS } from '../seed-items'

const WIDTHS = [358, 390, 700, 1000, 1200]
const FIGMA = 'github.com/figma/mcp-server-guide'
const LIST = SEED_ITEMS.map((s) => ({ address: s.address, name: shortName(s.address), group: s.ourCategory, mine: false }))

function inside(r: Rect, width: number, height: number, what: string) {
  expect(r.x0, `${what}: left`).toBeGreaterThanOrEqual(0)
  expect(r.x1, `${what}: right`).toBeLessThanOrEqual(width)
  expect(r.y0, `${what}: top`).toBeGreaterThanOrEqual(0)
  expect(r.y1, `${what}: bottom`).toBeLessThanOrEqual(height)
}

describe('the picked name is inside the picture', () => {
  it('for every tool on the list, at every width, with and without a thing in the middle', () => {
    let over = 0
    for (const w of WIDTHS) for (const middle of [true, false]) {
      const p = placeWhole(LIST, groupName, middle, w, roughMeasure)
      LIST.forEach((t, i) => {
        const at = placePicked(t.name, p.nodes[i], w, p.height, roughMeasure)
        inside(at.rect, w, p.height, `${w} px, ${t.address}`)
        expect(at.lines.join('')).toBe(t.name)
        // It stands clear of its own node, under it unless there is no room.
        const [node, under] = [p.nodes[i], at.rect.y0 >= p.nodes[i].y]
        if (under) expect(at.rect.y0).toBeGreaterThanOrEqual(node.y + node.r)
        else { over++; expect(at.rect.y1).toBeLessThanOrEqual(node.y - node.r); expect(node.y + node.r + 17 + 5, 'only when it does not fit under').toBeGreaterThan(p.height) }
      })
    }
    expect(over, 'the list still has a tool this is about').toBeGreaterThan(0)
  })
  it('wherever its node is dragged, and a name wider than the picture goes on more lines', () => {
    const wide = 'a-very-long-tool-name/with-many-parts-that-no-phone-has-room-for-on-one-line-of-its-picture'
    const wrong: string[] = []
    let looked = 0
    for (const [w, h] of [[358, 250], [390, 710], [1200, 520]]) for (const name of ['uv', 'mcp-server-guide', wide]) {
      for (let x = 8; x <= w - 8; x += 25) for (let y = 8; y <= h - 8; y += 3) for (const r of [5, 12, 32]) {
        const at = placePicked(name, { x, y, r }, w, h, roughMeasure)
        // Over a hundred thousand places: looked at with plain numbers and asserted once, or a slow machine runs out of time.
        const { x0, x1, y0, y1 } = at.rect
        if (!(x0 >= 0 && x1 <= w && y0 >= 0 && y1 <= h) || at.lines.join('') !== name) wrong.push(`${name} at ${x}, ${y} of ${w} x ${h}`)
        looked++
      }
    }
    expect(wrong).toEqual([])
    expect(looked).toBeGreaterThan(100_000)
    expect(placePicked(wide, { x: 100, y: 100, r: 10 }, 358, 700, roughMeasure).lines.length).toBeGreaterThan(1)
  })
  it('the small dots of "What we share"', () => {
    for (const w of WIDTHS) for (const n of [0, 1, 9, 18]) {
      const p = placeShare('agentscore', 'Atlas', LIST.slice(0, n).map((t) => t.name), 12, 12, w, roughMeasure)
      p.nodes.slice(n).forEach((dot, i) => inside(placePicked(LIST[i].name, dot, w, p.height, roughMeasure).rect, w, p.height, `${w} px, dot ${i}`))
    }
  })
})

describe('the picture itself', () => {
  type Said = { text: string; x: number; y: number; font: string }
  let said: Said[] = []
  let plates = 0
  let frame: ((t: number) => void) | null = null
  const canvasOf = (width: number) => {
    const g = new Proxy({ font: '' } as Record<string, unknown>, {
      get: (o, k: string) => k in o ? o[k]
        : k === 'measureText' ? (text: string) => ({ width: roughMeasure(text) })
        : k === 'fillText' ? (text: string, x: number, y: number) => said.push({ text, x, y, font: String(o.font) })
        : k === 'roundRect' ? () => { plates++ }
        : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {},
      set: (o, k: string, v) => { o[k] = v; return true },
    })
    return { clientWidth: width, style: {}, getContext: () => g, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
  }
  beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), devicePixelRatio: 1 })
    vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} })
    vi.stubGlobal('getComputedStyle', () => ({ fontFamily: 'Inter' }))
    vi.stubGlobal('Path2D', class {})
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { frame = f; return 1 })
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })
  afterEach(() => vi.unstubAllGlobals())

  /** One settled picture (reduced motion) with this tool picked: its look, and what was written last. */
  const draw = (data: SceneData, width: number) => {
    said = []; plates = 0; frame = null
    const canvas = canvasOf(width)
    const scene = createScene(canvas, () => {})
    scene.set(data)
    frame!(0)
    return { look: scene.look(), height: parseFloat(canvas.style.height), last: said[said.length - 1] }
  }
  const tools = LIST.map((t) => ({ id: t.address, name: t.name, group: t.group, people: 'dark' as const, mine: false }))

  it('writes the name it placed, for every tool on the list', () => {
    let onWords = 0
    for (const w of WIDTHS) for (const t of tools) {
      const { look, height, last } = draw({ view: 'whole', center: null, tools, lines: [], selected: t.id, mark: null, nameOfGroup: groupName }, w)
      expect(look.picked?.id).toBe(t.id)
      inside(look.picked!, w, height, `${w} px, ${t.id}`)
      expect(last.text, 'written last, over everything').toBe(look.picked!.lines[look.picked!.lines.length - 1])
      expect(last.y).toBeLessThanOrEqual(look.picked!.y1)
      // On a group's name it gets its own dark ground, and only there.
      const names = said.slice(0, -look.picked!.lines.length).map((s) => ({ x0: s.x - roughMeasure(s.text) / 2, x1: s.x + roughMeasure(s.text) / 2, y0: s.y - 9, y1: s.y + 3 }))
      const p = look.picked!
      if (names.some((n) => n.x0 < p.x1 && p.x0 < n.x1 && n.y0 < p.y1 && p.y0 < n.y1)) { onWords++; expect(plates, `${w} px, ${t.id}`).toBe(1) }
      if (t.id === FIGMA) expect(p.lines).toEqual(['mcp-server-guide'])
    }
    expect(onWords, 'some name does land on a group’s name').toBeGreaterThan(0)
  })
  it('a side’s own dot, with its name on its own ground where it stands on the thing in the middle', () => {
    const own = tools.slice(0, 24).map((t, i) => ({ ...t, mine: true, only: i < 12 ? 'a' as const : 'b' as const }))
    const side = (name: string) => ({ id: name, name, icon: 'coding' as const, people: 'dark' as const })
    for (const w of WIDTHS) for (const t of own) {
      const { look, height, last } = draw({ view: 'share', center: side('agentscore'), other: side('Atlas'), tools: own, lines: [], selected: t.id, mark: null, nameOfGroup: groupName }, w)
      inside(look.picked!, w, height, `${w} px, ${t.name}`)
      expect(last.text).toBe(t.name)
    }
  })
})
