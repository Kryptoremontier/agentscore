/** The picture opens from the inside (2026-12-30): what glides, what stays, what grows, how long it takes, and what a tap is on. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GLIDE_MS, createScene, type SceneCenter, type SceneData, type SceneTool } from '../map-scene'
import { placeAround, roughMeasure } from '../map-layout'

const tool = (id: string, over: Partial<SceneTool> = {}): SceneTool => ({ id, name: id, group: 'coding', people: 'dark', mine: true, ...over })
const mid = (id: string): SceneCenter => ({ id, name: id, icon: 'coding', people: 'dark' })
const data = (center: string | null, tools: string[], over: Partial<SceneData> = {}): SceneData => ({
  view: 'yours', center: center === null ? null : mid(center), tools: tools.map((t) => tool(t)), lines: [], selected: null, mark: null, nameOfGroup: (g) => g, ...over,
})
const CLAW = data('openclaw', ['sdk', 'zod', 'viem', 'react'], { selected: 'sdk', open: { id: 'sdk', reading: false } })
const SDK = data('sdk', ['hono', 'zod', 'jose'], { back: [mid('openclaw')], selected: 'hono', open: { id: 'hono', reading: false } })
const W = 358

let frame: ((t: number) => void) | null = null
let calm = false
const on: Record<string, (e: unknown) => void> = {}
beforeEach(() => {
  calm = false
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm }, addEventListener() {}, removeEventListener() {} }), devicePixelRatio: 1 })
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('getComputedStyle', () => ({ fontFamily: 'Inter' }))
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { frame = f; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => vi.unstubAllGlobals())

function open(onPick: (id: string) => void = () => {}) {
  const g = new Proxy({ font: '' } as Record<string, unknown>, {
    get: (o, k: string) => k in o ? o[k] : k === 'measureText' ? (text: string) => ({ width: roughMeasure(text) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {},
    set: (o, k: string, v) => { o[k] = v; return true },
  })
  const canvas = { clientWidth: W, style: {}, getContext: () => g, addEventListener: (k: string, f: (e: unknown) => void) => { on[k] = f }, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) }
  const scene = createScene(canvas as unknown as HTMLCanvasElement, onPick)
  let now = 0
  /** Runs the picture for so long, a frame every 16 ms. */
  const run = (ms: number) => { for (let t = 0; t < ms; t += 16) { now += 16; const f = frame; frame = null; f?.(now) } }
  const tap = (x: number, y: number) => { const e = { clientX: x, clientY: y, pointerType: 'touch', pointerId: 1 }; on.pointerdown({ ...e, type: 'pointerdown' }); on.pointerup({ ...e, type: 'pointerup' }) }
  return { scene, run, tap }
}
const at = (spots: ReadonlyArray<{ id: string; x: number; y: number }>, id: string) => spots.find((s) => s.id === id)!
const placesOf = (d: SceneData) => placeAround(d.center!.name, [...d.tools.map((t) => t.name), ...(d.back ?? []).map((b) => b.name)], W, roughMeasure)

describe('a tool opens', () => {
  it('glides from where it stood to the middle; its own tools grow out of it; the old middle moves aside and stays; under 600 ms', () => {
    expect(GLIDE_MS).toBeLessThan(600)
    const { scene, run } = open()
    scene.set(CLAW); run(6000)
    const was = scene.look()
    const [sdk, claw] = [at(was.nodes, 'sdk'), was.middles[0]]
    scene.set(SDK)
    const first = scene.look()
    expect(first.gliding).toBe(true)
    expect(first.middles[0].id).toBe('sdk')
    expect([first.middles[0].x, first.middles[0].y]).toEqual([sdk.x, sdk.y])
    // The one that stood in the middle is where it stood, and what it did not have before starts at the opened one, as a point.
    expect([first.back[0].id, first.back[0].x, first.back[0].y]).toEqual(['openclaw', claw.x, claw.y])
    for (const id of ['hono', 'jose']) expect([at(first.nodes, id).x, at(first.nodes, id).y, at(first.nodes, id).r]).toEqual([sdk.x, sdk.y, 0])
    // A tool both run on goes from its one place to the other.
    expect(at(first.nodes, 'zod').x).toBeCloseTo(at(was.nodes, 'zod').x, 0)

    run(160)
    const half = scene.look()
    expect(half.gliding).toBe(true)
    expect(Math.hypot(half.middles[0].x - sdk.x, half.middles[0].y - sdk.y)).toBeGreaterThan(1)
    run(600 - 160)
    const end = scene.look()
    expect(end.gliding).toBe(false)
    const to = placesOf(SDK)
    expect(end.middles[0].x).toBeCloseTo(to.center.x, 1)
    expect(end.middles[0].y).toBeCloseTo(to.center.y, 1)
    end.nodes.forEach((n, i) => { expect(n.x).toBeCloseTo(to.nodes[i].x, 0); expect(n.y).toBeCloseTo(to.nodes[i].y, 0) })
    expect(end.back[0].x).toBeCloseTo(to.nodes[3].x, 0)
    expect(end.nodes.map((n) => n.id)).toEqual(['hono', 'zod', 'jose'])
  })
  it('and back: the same turned round', () => {
    const { scene, run } = open()
    scene.set(CLAW); run(4000)
    scene.set(SDK); run(700)
    const inside = scene.look()
    scene.set(CLAW)
    const first = scene.look()
    expect(first.gliding).toBe(true)
    expect([first.middles[0].x, first.middles[0].y]).toEqual([inside.back[0].x, inside.back[0].y])
    expect([at(first.nodes, 'sdk').x, at(first.nodes, 'sdk').y]).toEqual([inside.middles[0].x, inside.middles[0].y])
    run(600)
    expect(scene.look().gliding).toBe(false)
    expect(scene.look().back).toEqual([])
    expect(scene.look().ring).toBe('sdk')
  })
  it('reduced motion: it is there at once', () => {
    calm = true
    const { scene, run } = open()
    scene.set(CLAW); run(32)
    scene.set(SDK)
    const now = scene.look()
    expect(now.gliding).toBe(false)
    expect(now.middles[0].x).toBeCloseTo(placesOf(SDK).center.x, 1)
  })
  it('from a list, which has nothing in the middle, and back to it', () => {
    const { scene, run } = open()
    const list = data(null, ['sdk', 'zod', 'viem'], { selected: 'sdk' })
    scene.set(list); run(4000)
    const sdk = at(scene.look().nodes, 'sdk')
    scene.set({ ...SDK, back: [] })
    expect(scene.look().middles[0].x).toBe(sdk.x)
    run(700)
    const middle = scene.look().middles[0]
    scene.set(list)
    expect(at(scene.look().nodes, 'sdk').x).toBe(middle.x)
  })
  it('of two sides one opens: the other moves aside', () => {
    const { scene, run } = open()
    scene.set({ ...data('a', ['zod', 'react']), view: 'share', other: mid('b'), selected: 'b' }); run(4000)
    const [a, b] = scene.look().middles
    scene.set(data('b', ['zod', 'react', 'next'], { back: [mid('a')] }))
    expect(scene.look().middles[0]).toMatchObject({ id: 'b', x: b.x, y: b.y })
    expect(scene.look().back[0]).toMatchObject({ id: 'a', x: a.x, y: a.y })
  })
  it('another address typed is another picture: nothing glides', () => {
    const { scene, run } = open()
    scene.set(CLAW); run(4000)
    scene.set(data('elsewhere', ['numpy', 'zod']))
    expect(scene.look().gliding).toBe(false)
  })
})

describe('the chosen one', () => {
  it('has the "+" inside the picture, a tap on it is a tap on the tool, and there is none when nothing opens', () => {
    const picked: string[] = []
    const { scene, run, tap } = open((id) => picked.push(id))
    for (const id of ['sdk', 'zod', 'viem', 'react']) {
      scene.set({ ...CLAW, selected: id, open: { id, reading: false } }); run(4000)
      const plus = scene.look().plus!
      expect(plus.id).toBe(id)
      expect(plus.x).toBeLessThanOrEqual(W)
      expect(Math.hypot(plus.x - at(scene.look().nodes, id).x, plus.y - at(scene.look().nodes, id).y)).toBeLessThan(at(scene.look().nodes, id).r + 8)
      tap(plus.x, plus.y)
      expect(picked.pop()).toBe(id)
    }
    scene.set({ ...CLAW, open: null })
    expect(scene.look().plus).toBeNull()
  })
  it('while it is read it breathes, has no "+", and nothing else in the picture moves from its place', () => {
    const { scene, run } = open()
    scene.set(CLAW); run(6000)
    const before = scene.look()
    scene.set({ ...CLAW, open: { id: 'sdk', reading: true } }); run(400)
    const now = scene.look()
    expect(now.plus).toBeNull()
    now.nodes.forEach((n, i) => { expect(n.x).toBeCloseTo(before.nodes[i].x, 0); expect(n.y).toBeCloseTo(before.nodes[i].y, 0) })
  })
  it('a tap on what stood in the middle before is that one\'s', () => {
    const picked: string[] = []
    const { scene, run, tap } = open((id) => picked.push(id))
    scene.set(CLAW); run(3000); scene.set(SDK); run(700)
    const back = scene.look().back[0]
    tap(back.x, back.y)
    expect(picked).toEqual(['openclaw'])
  })
})
