/**
 * The legend tells the truth (2026-12-30, the first outside person's map): it said "a gold line: the
 * same person said both worked", and the line from the middle to every lit tool was gold too. Each
 * picture is painted here and what it paints is read against the legend's words: the page's canvas,
 * the link preview, the home page's still picture (the same marks) and the README picture.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createScene, type SceneData, type SceneTool } from '../map-scene'
import { MAP_LINES } from '../map-icons'
import { mapImage } from '../map-image'
import { mapSvg } from '../map-svg'
import { roughMeasure } from '../map-layout'
import { HOW_QUESTIONS, MAP_LEGEND, MAP_LEGEND_FAMILY, MAP_LEGEND_SHARE, MAP_LEGEND_TOGETHER } from '../people-copy'

const GOLD = MAP_LINES.together
/** Gold or amber: clearly more red than blue, and bright. The words "gold" and "light" are held to this. */
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const golden = (hex: string) => { const [r, , b] = channels(hex); return r > 200 && r - b > 60 }

// Two lit tools two different people spoke about, two that one person spoke about, a dark one, a family.
const t = (id: string, people: SceneTool['people']): SceneTool => ({ id, name: id, group: 'coding', people, mine: true } as SceneTool)
const TOOLS = [t('ada-only', 'lit'), t('bob-only', 'lit'), t('one', 'lit'), t('two', 'lit'), t('quiet', 'dark'), t('kin', 'dark')]
const scene = (over: Partial<SceneData> = {}): SceneData => ({
  view: 'yours', center: { id: 'mid', name: 'signal-finder', icon: 'agent', people: 'dark' }, tools: TOOLS,
  lines: [{ a: 'one', b: 'two' }] as unknown as SceneData['lines'], families: [{ members: ['quiet', 'kin'], lines: [['quiet', 'kin']] }],
  selected: null, mark: null, nameOfGroup: (g) => g, ...over,
})
const share = scene({ view: 'share', other: { id: 'other', name: 'atlas', icon: 'agent', people: 'dark' }, lines: [], families: [], tools: [...TOOLS, { ...t('own', 'dark'), only: 'a' }] })

describe('the words', () => {
  it('gold is only between two tools the same person said worked; a family has its own line', () => {
    expect(MAP_LEGEND_TOGETHER).toBe('A gold line between two tools: the same person said both worked.')
    expect(MAP_LEGEND_FAMILY).toBe('A short line, side by side: they go together, by what npm says.')
    for (const l of [...MAP_LEGEND, ...MAP_LEGEND_SHARE]) expect(l.text).not.toMatch(/gold/i)
    expect(golden(GOLD)).toBe(true)
    for (const kind of ['lit', 'dark', 'thread', 'family'] as const) expect(golden(MAP_LINES[kind]), kind).toBe(false)
    // "A soft light one": the brightest of the lines that are not gold.
    expect(Math.min(...channels(MAP_LINES.lit))).toBeGreaterThan(220)
  })
  it('/how says the same', () => {
    const how = readFileSync(path.join(__dirname, '..', 'people-copy.ts'), 'utf8').match(/id: 'the-map'[\s\S]*?link:/)![0]
    expect(HOW_QUESTIONS.some((q) => q.id === 'the-map')).toBe(true)
    expect(how).toContain('A gold line between two tools means one thing: the same person said both worked.')
    expect(how).toContain('A line from the middle is never gold; it is light when its tool is lit.')
  })
  it('the legend draws its little lines in the picture\'s own colours, each only when the picture has one', () => {
    const page = readFileSync(path.join(__dirname, '../../components/map/MapPage.tsx'), 'utf8')
    expect(page).toContain("id === 'line' ? MAP_LINES.lit : id === 'together' ? MAP_LINES.together : id === 'family' ? MAP_LINES.family : null")
    expect(page).toContain("scene.lines.length > 0 ? ['together' as const]")
    expect(page).toContain("(scene.families?.length ?? 0) > 0 ? ['family' as const]")
    // The one line under the picture has the short words, the row under it the whole sentences.
    expect(page).toContain('together: MAP_LEGEND_TOGETHER, family: MAP_LEGEND_FAMILY')
  })
})

describe('the page\'s canvas', () => {
  type Stroke = { colour: string; from: [number, number]; to: [number, number] }
  let strokes: Stroke[] = []
  let frame: ((t: number) => void) | null = null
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
  const paint = (data: SceneData, width: number) => {
    strokes = []; frame = null
    let from: [number, number] | null = null
    let to: [number, number] | null = null
    const g = new Proxy({ font: '', strokeStyle: '' } as Record<string, unknown>, {
      get: (o, k: string) => k in o ? o[k]
        : k === 'measureText' ? (text: string) => ({ width: roughMeasure(text) })
        : k === 'beginPath' ? () => { from = to = null }
        : k === 'moveTo' ? (x: number, y: number) => { from = [x, y] }
        : k === 'lineTo' ? (x: number, y: number) => { to = [x, y] }
        : k === 'quadraticCurveTo' ? (_: number, __: number, x: number, y: number) => { to = [x, y] }
        // A stroke with a start and an end is a line of the picture; a circle's edge and an icon are not.
        : k === 'stroke' ? (icon?: unknown) => { if (!icon && from && to) strokes.push({ colour: String(o.strokeStyle), from, to }) }
        : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {},
      set: (o, k: string, v) => { o[k] = v; return true },
    })
    const s = createScene({ clientWidth: width, style: {}, getContext: () => g, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement, () => {})
    s.set(data)
    frame!(0)
    return strokes
  }

  it('one gold line for one pair, and it starts at a tool; the lines from the middle are light or dim', () => {
    for (const w of [358, 700, 1200]) {
      const all = paint(scene(), w)
      const starts = new Map<string, number>()
      for (const l of all) starts.set(String(l.from), (starts.get(String(l.from)) ?? 0) + 1)
      const middle = [...starts].sort((a, b) => b[1] - a[1])[0]
      expect(middle[1], 'a line from the middle to every tool').toBe(TOOLS.length)
      const out = all.filter((l) => String(l.from) === middle[0])
      expect(out.map((l) => l.colour).sort()).toEqual([MAP_LINES.dark, MAP_LINES.dark, MAP_LINES.lit, MAP_LINES.lit, MAP_LINES.lit, MAP_LINES.lit].sort())
      const others = all.filter((l) => String(l.from) !== middle[0])
      expect(others.map((l) => l.colour).sort()).toEqual([MAP_LINES.family, GOLD].sort())
      for (const l of others) expect([String(l.from), String(l.to)]).not.toContain(middle[0])
    }
  })
  it('his map: two lit tools two people spoke about, and not one gold line', () => {
    const his = scene({ lines: [], families: [], tools: TOOLS.filter((x) => x.id !== 'one' && x.id !== 'two') })
    expect(paint(his, 358).filter((l) => golden(l.colour))).toEqual([])
  })
  it('"What we share" has no gold line at all', () => {
    const all = paint(share, 700)
    expect(all.length).toBeGreaterThan(8)
    expect(all.filter((l) => golden(l.colour))).toEqual([])
  })
})

describe('the still pictures', () => {
  const linesOf = (svg: string) => [...svg.matchAll(/<path d="M([\d.-]+) ([\d.-]+)[^"]*" fill="none" stroke="(#\w+)"[^>]*data-line="(\w+)"/g)].map((m) => ({ from: `${m[1]},${m[2]}`, colour: m[3], kind: m[4] }))
  it('the link preview and the home page: the same rule', () => {
    const lines = linesOf(mapImage(scene(), 640).svg)
    expect(lines.filter((l) => l.kind === 'together')).toHaveLength(1)
    for (const l of lines) { expect(l.colour).toBe(MAP_LINES[l.kind as keyof typeof MAP_LINES]); expect(golden(l.colour), l.kind).toBe(l.kind === 'together') }
    expect(lines.filter((l) => l.kind === 'lit')).toHaveLength(4)
    expect(linesOf(mapImage(share, 640).svg).filter((l) => golden(l.colour))).toEqual([])
  })
  it('the README picture has only lines from the middle, so none is gold', () => {
    const svg = mapSvg({ v: 1, name: 'a/b', tools: 3, dots: [['coding', true], ['coding', true], ['coding', false]], spoken: { for: 2, against: 0, people: 2 } } as unknown as Parameters<typeof mapSvg>[0])
    const lines = [...svg.matchAll(/<path d="M[\d.]+ [\d.]+L[\d.]+ [\d.]+" stroke="(#\w+)"/g)].map((m) => m[1])
    expect(lines.sort()).toEqual([MAP_LINES.lit, MAP_LINES.lit, '#6b6a66'].sort())
    expect(lines.filter(golden)).toEqual([])
  })
  it('no picture takes a line\'s colour from anywhere else', () => {
    const scenes = readFileSync(path.join(__dirname, '..', 'map-scene.ts'), 'utf8')
    expect(scenes).toMatch(/function wire\([^)]*kind: MapLineKind/)
    expect(scenes.match(/wire\([^\n]*'together'/g)).toHaveLength(1)
  })
})
