/**
 * The map's picture (Etap 16): one canvas that draws and moves what lib/map-layout.ts places. No React
 * and no reads: it is handed the tools and hands back the one that was tapped.
 *
 * - Lit = at least one person has spoken about it. Unread (its people could not be read) has a dashed
 *   edge and is never drawn as dark. The edge turns green or red only for the side the person at this
 *   screen has just chosen: Trust or Against.
 * - A gold line between two tools = the same person said both worked, and no other line is gold. A
 *   thin line runs from the thing in the middle to what it runs on, a soft light one when it is lit, or
 *   from a tool to the middle of its category. Every line's colour is `MAP_LINES`' (lib/map-icons.ts).
 * - Tools that go together by what npm says (lib/map-families.ts) stand side by side with a short line.
 * - "What we share" (run 2) has two things: the tools both run on stand between them with a line to
 *   each, and each side's own tools are small dots round it. A list of tools is a ring with nothing in
 *   the middle.
 * - It draws only while it is on screen in a visible tab. With reduced motion it draws the settled
 *   picture once and then only when something changes.
 * - A finger scrolls the page: only a mouse drags a node. A tap picks.
 * - The map opens from the inside (2026-12-30): the chosen one that can be opened has a small "+". When the next
 *   picture has it in the middle, it glides there, its own tools grow out of it, what was in the middle before
 *   moves aside and stays, and the rest fades; the way back is the same movement turned round.
 */

import { SIDE_COLOR } from './people-block'
import { LABEL_LINE, SMALL, crosses, nameBaseline, nameRect, placeAround, placePicked, placeShare, placeWhole, type Center, type PlacedGroup, type Places, type Rect } from './map-layout'
import { controlOf, keepsClear, othersOf, passing, pointsOf, roundLines, shareLines, type ShareLine } from './map-lines'
import { MAP_COLORS, MAP_ICONS, MAP_LINES, WARNED, type MapIconId, type MapLineKind } from './map-icons'
import { familyPlaces, type Family } from './map-families'
import type { MapGroupId, SharedLine } from './map-tools'

export interface SceneTool {
  id: string
  name: string
  group: MapGroupId
  people: 'lit' | 'dark' | 'unread'
  /** One of the person's own: its repo or config names it. */
  mine: boolean
  /** Its registry warns about it (Etap 17, run B): a small amber mark, never a side's colour. */
  warned?: true
  /** "What we share": only this side runs on it, so it is a small dot round that side. Absent = both do (or it is another view). */
  only?: 'a' | 'b'
  /** It is on the way to the open map: marked, and not opened a second time inside itself. */
  passed?: true
}

export interface SceneCenter { id: string; name: string; icon: MapIconId; people: SceneTool['people'] }

export interface SceneData {
  view: 'yours' | 'whole' | 'share'
  /** The thing in the middle. null in "Yours" = a list of tools: a ring with nothing in the middle. */
  center: SceneCenter | null
  /** "What we share": the other side. The tools both run on come first in `tools`, then `only: 'a'`, then `only: 'b'`. */
  other?: SceneCenter | null
  tools: readonly SceneTool[]
  lines: readonly SharedLine[]
  /** Tools that go together: placed side by side, with a short thin line. Absent = none are known. */
  families?: readonly Family[]
  /** What stood in the middle before this one was opened: it stays in the picture, and a tap on it goes back. */
  back?: readonly SceneCenter[]
  /** The chosen one, when a tap opens it (a small "+"), or while what it runs on is read (it breathes). */
  open?: { id: string; reading: boolean } | null
  selected: string | null
  /** The side the person has chosen for one tool, before the dialog. */
  mark: { id: string; side: 'trust' | 'against' } | null
  nameOfGroup: (id: MapGroupId) => string
  /**
   * Places worked out before (the home page): the picture is these, scaled to the canvas's width, and
   * the first one starts settled, exactly over the still picture the page came with.
   */
  placed?: Places
}

interface Node extends SceneTool { back?: MapIconId; x: number; y: number; vx: number; vy: number; r: number; alpha: number; glow: number; tx: number; ty: number; tr: number; ta: number; lines: string[]; at: number }

interface Spot { id: string; x: number; y: number; r: number }
/** The middle: where it is drawn, and while the picture opens, where it comes from. */
type Middle = Center & { glow: number }

export interface Scene {
  set(data: SceneData): void
  /** The width changed. */
  resize(): void
  destroy(): void
  /** Where things stand now, in the canvas's own pixels, and whether it is drawing (the harness reads it). */
  look(): { running: boolean; frames: number; settled: boolean; nodes: Spot[]; picked: (Rect & { id: string; lines: string[] }) | null; ring: string | null; gliding: boolean; plus: { id: string; x: number; y: number } | null; middles: Spot[]; back: Spot[]; names: Array<Rect & { id: string }>; lines: Array<{ id: string; side: 'a' | 'b'; clear: boolean; points: Array<{ x: number; y: number }> }>; pairs: Array<readonly [string, string]> }
}

const INK = '#08080E'
const AMBER = '#F5A524'
const PALE = '#FFD27A'
const THREAD = '#8D8675'
/** How long the picture takes to open from the inside, or to go back. */
export const GLIDE_MS = 480
/** How far from the "+" a tap still is on it. */
const PLUS_R = 8

export function createScene(canvas: HTMLCanvasElement, onPick: (id: string) => void, onFirstFrame?: () => void): Scene {
  const g = canvas.getContext('2d')!
  // The page's own type, by the name it is loaded under.
  const FONT = getComputedStyle(canvas).fontFamily || 'system-ui, sans-serif'
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  const icons = new Map<MapIconId, Path2D[]>()
  const pathsOf = (id: MapIconId) => {
    let p = icons.get(id)
    if (!p) { p = MAP_ICONS[id].map((d) => new Path2D(d)); icons.set(id, p) }
    return p
  }

  let data: SceneData | null = null
  let nodes: Node[] = []
  let center: Middle | null = null
  let other: Middle | null = null
  /** The picture is opening or going back: everything moves from where it stood, by the clock. */
  let glide: { at: number; nodes: Map<Node, { x: number; y: number; r: number; alpha: number; glow: number }>; middle: { from: { x: number; y: number; r: number }; to: { x: number; y: number; r: number } } | null; was: string | null } | null = null
  let groups: PlacedGroup[] = []
  let W = 0
  let H = 0
  /** The curves from the middle (or the two middles), bent round every tool they do not go to; `bend` and `along` move to `to`. */
  let curves = new Map<string, ShareLine & { to: ShareLine }>()
  /** The pairs of a family whose line would run across another tool or a name: not drawn. */
  let across = new Set<string>()
  /** Screen pixels per pixel of the picture: 1, unless its places were worked out before. */
  let scale = 1
  let raf = 0
  let last = 0
  let frames = 0
  let settled = false
  /** The picked node's name, when the picture writes it only because it is picked: where it was last drawn. */
  let written: (Rect & { id: string; lines: string[] }) | null = null
  let onScreen = true
  let drag: { node: Node; sx: number; sy: number; moved: number } | null = null

  const labelFont = (bold: boolean) => `${bold ? 600 : 500} ${data?.placed?.type ?? 14}px ${FONT}`
  const measure = (text: string) => g.measureText(text).width

  /** `before`: what was drawn until now, when the picture changes to another one. */
  function place(before: SceneData | null = null) {
    if (!data) return
    const onPage = canvas.clientWidth || canvas.parentElement?.clientWidth || 340
    const given = data.placed
    W = given?.width ?? onPage
    scale = onPage / W
    g.font = labelFont(true)
    const old = new Map(nodes.map((n) => [n.id, n]))
    const settledAt = given && nodes.length === 0 && frames === 0
    const backs = given ? [] : data.back ?? []
    const all = [...data.tools.map((t): SceneTool & { back?: MapIconId } => t), ...backs.map((b) => ({ id: b.id, name: b.name, group: 'none' as const, people: b.people, mine: true, back: b.icon }))]
    // Where each thing stood, the middles too: what is in both pictures goes from the one place to the other.
    const stood = new Map<string, { x: number; y: number; r: number; alpha: number; glow: number }>(nodes.filter((n) => n.ta).map((n) => [n.id, n]))
    if (before) for (const [c, said] of [[center, before.center], [other, before.other]] as const) if (c && said?.id) stood.set(said.id, { ...c, alpha: 1 })
    const middleWas = data.center?.id && data.center.id !== before?.center?.id ? stood.get(data.center.id) ?? null : null
    const wentBack = [before?.center, before?.other].some((c) => !!c?.id && c.id !== data!.center?.id && all.some((t) => t.id === c.id))
    const gliding = !!before && !given && (middleWas !== null || wentBack)
    const both = data.view === 'share' && data.center && data.other
      ? placeShare(data.center.name, data.other.name, data.tools.filter((t) => !t.only).map((t) => t.name), data.tools.filter((t) => t.only === 'a').length, data.tools.filter((t) => t.only === 'b').length, W, measure)
      : null
    const placed = given ? { ...given, groups: [] as PlacedGroup[] } : both ? { ...both, center: both.centers[0], groups: [] as PlacedGroup[] } : data.view !== 'whole'
      ? { ...placeAround(data.center?.name ?? '', all.map((t) => t.name), W, measure, { ring: data.center === null, low: W < SMALL, families: familyPlaces(data) }), groups: [] as PlacedGroup[] }
      : placeWhole(data.tools, data.nameOfGroup, data.center !== null, W, measure)
    H = placed.height
    groups = placed.groups
    center = data.center ? { ...placed.center, glow: center?.glow ?? 0 } : null
    other = both && data.other ? { ...both.centers[1], glow: other?.glow ?? 0 } : null
    const source = middleWas ?? center ?? { x: W / 2, y: H / 2 }
    const kept = all.map((t, i): Node => {
      const p = placed.nodes[i]
      const was = gliding ? (stood.has(t.id) ? { vx: 0, vy: 0, ...stood.get(t.id)! } : { x: source.x, y: source.y, vx: 0, vy: 0, r: 0, alpha: 0, glow: 0 }) : old.get(t.id)
      old.delete(t.id)
      const from = was ?? (settledAt ? { x: p.x, y: p.y, vx: 0, vy: 0, r: p.r, alpha: 1, glow: t.people === 'lit' ? 1 : 0 } : null) ?? { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 0, alpha: 0, glow: 0 }
      return { ...t, x: from.x, y: from.y, vx: from.vx, vy: from.vy, r: from.r, alpha: from.alpha, glow: from.glow, tx: p.x, ty: p.y, tr: p.r, ta: 1, lines: p.lines, at: i }
    })
    // What left the picture fades: outward when another picture comes, where it stands when this one opens.
    const leaving = [...old.values()].filter((n) => n.alpha > 0.05 && !(gliding && n.id === data!.center?.id)).map((n) => ({ ...n, tx: gliding ? n.x : W / 2 + (n.x - W / 2) * 1.4, ty: gliding ? n.y : H / 2 + (n.y - H / 2) * 1.4, tr: 3, ta: 0, lines: [] }))
    nodes = [...leaving, ...kept]
    glide = null
    if (gliding) {
      const to = center && { x: center.x, y: center.y, r: center.r }
      glide = { at: 0, nodes: new Map(nodes.map((n) => [n, { x: n.x, y: n.y, r: n.r, alpha: n.alpha, glow: n.glow }])), middle: center && to && middleWas ? { from: { x: middleWas.x, y: middleWas.y, r: middleWas.r }, to } : null, was: before?.center?.id || null }
      if (center && middleWas) { center.x = middleWas.x; center.y = middleWas.y; center.r = middleWas.r; center.glow = middleWas.glow }
    }
    const d = Math.min(window.devicePixelRatio || 1, 2)
    canvas.style.height = `${H * scale}px`
    canvas.width = Math.round(W * scale * d)
    canvas.height = Math.round(H * scale * d)
    g.setTransform(d * scale, 0, 0, d * scale, 0, 0)
    route()
    settled = false
    wake()
  }

  /** Bends each line round the tools it does not go to, and in "Yours" round their names: where they will stand, and again as one is dragged. The home page's places come with their lines. */
  function route() {
    across = new Set()
    if (!data || data.view === 'whole' || data.placed) { curves = new Map(); return }
    // A canvas that was given its size has forgotten its letters: without this the names are measured too narrow, and a line crosses their edges.
    g.font = labelFont(true)
    const at = nodes.filter((n) => n.ta).sort((a, b) => a.at - b.at)
    const stand = at.map((n) => (drag?.node === n ? { x: n.x, y: n.y, r: n.tr } : { x: n.tx, y: n.ty, r: n.tr }))
    const words = at.map((n, i) => nameRect(n.lines, stand[i].x, nameBaseline(n.lines.length, stand[i], H), W, measure))
    const middles = [glide?.middle?.to ?? center, other].filter((c) => c !== null)
    const middleWords = [center, other].flatMap((c, i) => (c && middles[i] && c.lines.length ? [nameRect(c.lines, middles[i].x, middles[i].y + middles[i].r + 17, W, measure)] : []))
    for (const f of data.families ?? []) for (const [from, to] of f.lines) {
      const [a, b] = [at.findIndex((n) => n.id === from), at.findIndex((n) => n.id === to)]
      if (a < 0 || b < 0) continue
      const rest = <T,>(all: readonly T[]) => all.filter((_, i) => i !== a && i !== b)
      if (!keepsClear(stand[a], stand[b], [...middles, ...rest(stand)], [...middleWords, ...rest(words)])) across.add(`${from} ${to}`)
    }
    if (!center) { curves = new Map(); return }
    const old = curves
    const lines = other
      ? shareLines([center, other], stand, at.map((n) => n.only), W, H)
      : roundLines(glide?.middle?.to ?? center, stand, words, W, H)
    curves = new Map(lines.map((to) => {
      const key = `${to.side}${at[to.node].id}`
      const was = old.get(key)
      return [key, { ...to, bend: was?.bend ?? to.bend, along: was?.along ?? to.along, to }]
    }))
  }

  /** One step of the picture opening: from where each thing stood to its place, soon fast and slow at the end. */
  function glideStep(dt: number): number {
    if (!glide) return 0
    glide.at += dt
    const u = Math.min(1, glide.at / GLIDE_MS)
    const e = 1 - Math.pow(1 - u, 3)
    for (const n of nodes) {
      const was = glide.nodes.get(n)
      if (!was) continue
      n.x = was.x + (n.tx - was.x) * e
      n.y = was.y + (n.ty - was.y) * e
      n.r = was.r + (n.tr - was.r) * e
      n.alpha = was.alpha + (n.ta - was.alpha) * (n.ta ? e : Math.min(1, e * 1.5))
      n.glow = was.glow + ((n.people === 'lit' && n.ta ? 1 : 0) - was.glow) * e
      n.vx = n.vy = 0
    }
    if (center && glide.middle) {
      const { from, to } = glide.middle
      center.x = from.x + (to.x - from.x) * e
      center.y = from.y + (to.y - from.y) * e
      center.r = from.r + (to.r - from.r) * e
    }
    if (u === 1) { glide = null; nodes = nodes.filter((n) => n.ta > 0) }
    return 10
  }

  function step(dt: number): number {
    const f = Math.min(dt / 16.7, 2)
    if (glide) {
      const ease = 1 - Math.pow(0.9, f)
      if (center) center.glow += ((data?.center?.people === 'lit' ? 1 : 0) - center.glow) * ease
      return glideStep(dt)
    }
    let moving = 0
    if (drag && drag.moved > 5) route()
    if (drag && data) for (const l of data.lines) {
      const other = l.a === drag.node.id ? l.b : l.b === drag.node.id ? l.a : null
      const o = other && nodes.find((n) => n.id === other)
      if (o) { o.vx += (drag.node.x - o.x) * 0.0012 * f; o.vy += (drag.node.y - o.y) * 0.0012 * f }
    }
    const ease = 1 - Math.pow(0.9, f)
    const damp = Math.pow(0.86, f)
    for (const n of nodes) {
      if (drag?.node !== n) {
        n.vx = (n.vx + (n.tx - n.x) * 0.012 * f) * damp
        n.vy = (n.vy + (n.ty - n.y) * 0.012 * f) * damp
        n.x += n.vx * f
        n.y += n.vy * f
      }
      n.r += (n.tr - n.r) * ease
      n.alpha += (n.ta - n.alpha) * ease
      n.glow += ((n.people === 'lit' ? 1 : 0) - n.glow) * ease * 0.8
      moving += Math.abs(n.vx) + Math.abs(n.vy) + Math.abs(n.ta - n.alpha) + Math.abs(n.tr - n.r) * 0.1
    }
    if (center) center.glow += ((data?.center?.people === 'lit' ? 1 : 0) - center.glow) * ease
    if (other) other.glow += ((data?.other?.people === 'lit' ? 1 : 0) - other.glow) * ease
    for (const c of curves.values()) {
      const [b, a] = [c.to.bend - c.bend, c.to.along - c.along]
      c.bend += b * ease
      c.along += a * ease
      moving += (Math.abs(b) + Math.abs(a)) * 10
    }
    if (nodes.some((n) => n.ta === 0 && n.alpha < 0.02)) nodes = nodes.filter((n) => n.ta > 0 || n.alpha >= 0.02)
    return moving
  }

  /** A soft curve; with `phase`, two small lights travel along it. `faint`: which of its pieces pass behind something. */
  function wire(x1: number, y1: number, x2: number, y2: number, bend: number, kind: MapLineKind, width: number, alpha: number, phase: number | null, t: number, along = 0.5, faint: readonly boolean[] | null = null) {
    const { x: cx, y: cy } = controlOf({ x: x1, y: y1, r: 0 }, { x: x2, y: y2, r: 0 }, { along, bend })
    g.strokeStyle = MAP_LINES[kind]
    g.lineWidth = width
    if (faint) {
      const at = pointsOf({ x: x1, y: y1, r: 0 }, { x: x2, y: y2, r: 0 }, { along, bend })
      faint.forEach((f, i) => {
        g.globalAlpha = f ? alpha * 0.2 : alpha
        g.beginPath()
        g.moveTo(at[i].x, at[i].y)
        g.lineTo(at[i + 1].x, at[i + 1].y)
        g.stroke()
      })
      return
    }
    g.globalAlpha = alpha
    g.beginPath()
    g.moveTo(x1, y1)
    g.quadraticCurveTo(cx, cy, x2, y2)
    g.stroke()
    if (phase === null || still.matches) return
    for (const o of [0, 0.5]) {
      const u = (t / 3800 + phase + o) % 1
      const v = 1 - u
      g.globalAlpha = Math.min(1, alpha * 1.7) * Math.sin(u * Math.PI)
      g.fillStyle = kind === 'together' ? '#FFF3D2' : '#FFFFFF'
      g.beginPath()
      g.arc(v * v * x1 + 2 * v * u * cx + u * u * x2, v * v * y1 + 2 * v * u * cy + u * u * y2, width + 0.7, 0, 7)
      g.fill()
    }
  }

  function glow(x: number, y: number, r: number, alpha: number) {
    if (alpha < 0.01) return
    const q = g.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, `rgba(245,165,36,${alpha})`)
    q.addColorStop(0.4, `rgba(245,165,36,${alpha * 0.35})`)
    q.addColorStop(1, 'rgba(245,165,36,0)')
    g.globalAlpha = 1
    g.fillStyle = q
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }

  function icon(id: MapIconId, x: number, y: number, size: number, colour: string) {
    g.save()
    g.translate(x - size / 2, y - size / 2)
    g.scale(size / 24, size / 24)
    g.strokeStyle = colour
    g.lineWidth = 2
    g.lineCap = g.lineJoin = 'round'
    for (const p of pathsOf(id)) g.stroke(p)
    g.restore()
  }

  function label(lines: readonly string[], x: number, y: number, colour: string, bold: boolean, max: number) {
    g.font = labelFont(bold)
    g.textAlign = 'center'
    g.lineJoin = 'round'
    g.lineWidth = 4
    g.strokeStyle = INK
    lines.forEach((line, i) => {
      const half = measure(line) / 2 + 2
      const at = Math.max(half, Math.min(max - half, x))
      g.strokeText(line, at, y + i * LABEL_LINE)
      g.fillStyle = colour
      g.fillText(line, at, y + i * LABEL_LINE)
    })
  }

  /** Takes the lines away under a name, one row of it at a time. */
  function rub(lines: readonly string[], x: number, y: number) {
    lines.forEach((line, i) => {
      const half = measure(line) / 2 + 2
      const at = Math.max(half, Math.min(W - half, x))
      g.clearRect(at - half - 2, y + i * LABEL_LINE - 13, 2 * half + 4, LABEL_LINE + 3)
    })
  }

  /** Does the picked name stand on words of the picture: a group's name, another tool's, or a thing in the middle and its name? */
  function coversWords(at: Rect, whole: boolean): boolean {
    if (whole && groups.some((grp) => crosses(at, nameRect(grp.lines, grp.x, grp.labelY, W, measure)))) return true
    if (nodes.some((n) => n.lines.length > 0 && crosses(at, nameRect(n.lines, n.x, nameBaseline(n.lines.length, n, H), W, measure)))) return true
    return [center, other].some((c) => c !== null && (crosses(at, { x0: c.x - c.r, x1: c.x + c.r, y0: c.y - c.r, y1: c.y + c.r })
      || (!whole && crosses(at, nameRect(c.lines, c.x, c.y + c.r + 17, W, measure)))))
  }
  /** The dark ground a picked name gets where it stands on other words: only it can be read there. */
  function plate(at: Rect) {
    g.globalAlpha = 0.92
    g.fillStyle = INK
    g.beginPath()
    if (g.roundRect) g.roundRect(at.x0 - 3, at.y0, at.x1 - at.x0 + 6, at.y1 - at.y0, 5)
    else g.rect(at.x0 - 3, at.y0, at.x1 - at.x0 + 6, at.y1 - at.y0)
    g.fill()
    g.globalAlpha = 1
  }

  /** A thing in the middle, or one that was there before: dark, with an amber edge. */
  function middleAt(x: number, y: number, r: number, said: Pick<SceneCenter, 'id' | 'icon' | 'people'>, alpha: number, edge: number) {
    const chosen = data?.selected === said.id
    g.globalAlpha = alpha
    g.fillStyle = '#14110A'
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
    g.lineWidth = chosen ? edge + 1 : edge
    g.strokeStyle = data?.mark?.id === said.id ? SIDE_COLOR[data.mark.side] : chosen ? '#FFFFFF' : AMBER
    if (said.people === 'unread') g.setLineDash([4, 4])
    g.stroke()
    g.setLineDash([])
    if (r > 7) icon(said.icon, x, y, r * 1.05, PALE)
  }

  /** Where the small "+" of the chosen one is: on its lower right, inside the picture. null = a tap on it opens nothing. */
  function plusAt(): { id: string; x: number; y: number } | null {
    const open = data?.open
    if (!open || open.reading || glide) return null
    const at = data!.center?.id === open.id ? center : data!.other?.id === open.id ? other : nodes.find((n) => n.ta && n.id === open.id)
    if (!at) return null
    const d = Math.max(at.r * 0.74, at.r - 3)
    return { id: open.id, x: Math.min(W - PLUS_R - 2, at.x + d), y: Math.min(H - PLUS_R - 2, at.y + d * 0.72) }
  }

  function paint(t: number) {
    if (!data) return
    g.clearRect(0, 0, W, H)
    const whole = data.view === 'whole'
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const lift = (n: Node) => (still.matches || drag?.node === n ? 0 : Math.sin(t / 1500 + n.at) * 1.6)
    const spoken = nodes.reduce((s, n) => s + (n.ta && !n.back ? n.glow : 0), 0)
    // The one being read breathes; nothing else in the picture changes while it is.
    const breath = (id: string) => (data?.open?.reading && data.open.id === id && !still.matches ? 1 + Math.sin(t / 210) * 0.12 : 1)

    if (whole) for (const grp of groups) {
      for (const n of nodes) if (n.group === grp.id && n.alpha > 0.05) wire(grp.x, grp.y, n.x, n.y + lift(n), 0.12, 'thread', 1, 0.3 * n.alpha, null, t)
    }
    // What fades while the picture opens keeps its line to the one it stood round.
    const stoodRound = glide?.was ? nodes.find((n) => n.ta && n.id === glide!.was) ?? null : null
    if (glide) for (const n of nodes) if (!n.ta && n.alpha > 0.05 && stoodRound) wire(stoodRound.x, stoodRound.y, n.x, n.y, 0.06, 'dark', 1, 0.3 * n.alpha, null, t)
    // The light of the middle. Alone there, it is lit or dark like any other; with tools round it, it is where the light comes from.
    const light = () => {
      if (center && other) for (const c of [center, other]) glow(c.x, c.y, c.r * 2 + Math.min(spoken, 9) * 6, 0.32 + c.glow * 0.4)
      else if (center) glow(center.x, center.y, center.r * 2 + Math.min(spoken, 9) * (whole ? 6 : 12), (nodes.length ? 0.32 : 0) + center.glow * 0.4)
    }
    // Over the home page's still picture nothing may differ from it: its light is under its lines, and its lines are whole.
    if (data.placed) light()
    if (center && other) {
      // Two things: a line from each to what both run on, a thread from each to its own.
      const stand = nodes.filter((n) => n.ta)
      for (const n of nodes) {
        if (n.alpha < 0.05 || (glide && !n.ta)) continue
        const y = n.y + lift(n)
        for (const side of ['a', 'b'] as const) {
          if (n.only && n.only !== side) continue
          const c = side === 'a' ? center : other
          const curve = curves.get(`${side}${n.id}`)
          const bend = curve?.bend ?? (side === 'a' ? 0.1 : -0.1)
          // No curve kept clear of the others: fainter where it passes behind one.
          const faint = curve && !curve.to.clear ? passing(pointsOf(c, n, curve), othersOf({ side, node: stand.indexOf(n) }, [center, other], stand)) : null
          if (n.only) { wire(c.x, c.y, n.x, y, bend, 'thread', 1, 0.4 * n.alpha, null, t, curve?.along, faint); continue }
          const on = n.glow > 0.5
          wire(c.x, c.y, n.x, y, bend, on ? 'lit' : 'dark', on ? 1.6 : 1.1, (on ? 0.55 : 0.36) * n.alpha, on ? (n.at * (side === 'a' ? 0.37 : 0.61)) % 1 : null, t, curve?.along, faint)
        }
      }
    } else if (center) {
      for (const n of nodes) {
        if ((whole && !n.mine) || n.alpha < 0.05 || (glide && !n.ta)) continue
        const curve = curves.get(`a${n.id}`)
        const bend = curve?.bend ?? 0.06
        // To where the person came from: a plain thread, never one of the lines to what it runs on.
        if (n.back) { wire(center.x, center.y, n.x, n.y + lift(n), bend, 'thread', 1.6, 0.7 * n.alpha, null, t, curve?.along); continue }
        wire(center.x, center.y, n.x, n.y + lift(n), bend, n.glow > 0.5 ? 'lit' : 'dark', n.glow > 0.5 ? 1.6 : 1, (n.glow > 0.5 ? 0.55 : whole ? 0.14 : 0.3) * n.alpha, n.glow > 0.5 && !whole ? (n.at / 9) % 1 : null, t, curve?.along)
      }
    }
    for (const f of data.families ?? []) for (const [from, to] of f.lines) {
      const [a, b] = [byId.get(from), byId.get(to)]
      if (a && b && !across.has(`${from} ${to}`)) wire(a.x, a.y + lift(a), b.x, b.y + lift(b), 0, 'family', 1.2, 0.8 * Math.min(a.alpha, b.alpha), null, t)
    }
    data.lines.forEach((l, i) => {
      const [a, b] = [byId.get(l.a), byId.get(l.b)]
      if (a && b) wire(a.x, a.y + lift(a), b.x, b.y + lift(b), i % 2 ? 0.16 : -0.16, 'together', Math.min(1.3 + (l.people - 1) * 0.5, 3), 0.55 * Math.min(a.glow, b.glow), ((i * 7) % 10) / 10, t)
    })
    if (!data.placed) {
      // No line runs through a name (Etap 18): what lies under one is rubbed out before anything stands on it.
      g.font = labelFont(true)
      if (!whole) for (const c of [center, other]) if (c) rub(c.lines, c.x, c.y + c.r + 17)
      for (const n of nodes) if (n.alpha >= 0.4) rub(n.lines, n.x, nameBaseline(n.lines.length, n, H))
      for (const grp of groups) rub(grp.lines, grp.x, grp.labelY)
      light()
    }
    if (whole) for (const grp of groups) {
      g.globalAlpha = 0.9
      g.fillStyle = THREAD
      g.beginPath()
      g.arc(grp.x, grp.y, 2.5, 0, 7)
      g.fill()
    }

    for (const n of nodes) {
      if (n.alpha < 0.03) continue
      const [x, y, r] = [n.x, n.y + lift(n), n.r * (1 + (n.back ? 0 : n.glow * 0.12)) * breath(n.id)]
      if (n.back) { middleAt(x, y, r, { id: n.id, icon: n.back, people: n.people }, n.alpha, 1.5); continue }
      const chosen = n.id === data.selected
      const side = data.mark?.id === n.id ? data.mark.side : null
      if (n.glow > 0.02) glow(x, y, r * 2.7, 0.6 * n.glow)
      const q = g.createLinearGradient(x - r, y - r, x + r, y + r)
      q.addColorStop(0, MAP_COLORS[n.group])
      q.addColorStop(1, '#12121A')
      g.globalAlpha = n.alpha
      g.fillStyle = '#12121A'
      g.beginPath()
      g.arc(x, y, r, 0, 7)
      g.fill()
      g.globalAlpha = n.alpha * (0.34 + 0.66 * n.glow)
      g.fillStyle = q
      g.fill()
      g.globalAlpha = n.alpha
      g.lineWidth = side || chosen ? 2.5 : 1
      g.strokeStyle = side ? SIDE_COLOR[side] : chosen ? '#FFFFFF' : n.glow > 0.5 ? PALE : THREAD
      if (n.people === 'unread') g.setLineDash([3, 3])
      g.stroke()
      g.setLineDash([])
      if (n.passed && !side) {
        // On the way to this map: a second, amber ring.
        g.lineWidth = 1.5
        g.strokeStyle = AMBER
        g.beginPath()
        g.arc(x, y, r + 4, 0, 7)
        g.stroke()
      }
      if (side) {
        g.lineWidth = 1.5
        g.strokeStyle = '#FFFFFF'
        g.beginPath()
        g.arc(x, y, r + 4, 0, 7)
        g.stroke()
      }
      if (r > 7) { g.globalAlpha = n.alpha * (0.66 + 0.34 * n.glow); icon(n.group, x, y, r * 1.05, '#FFFFFF') }
      if (n.warned && r > 7) {
        // A small amber dot on the circle's upper right, with a dark rim so it reads on any group's colour.
        const m = Math.max(3.5, r * 0.26)
        g.globalAlpha = n.alpha
        g.fillStyle = '#12121A'
        g.beginPath()
        g.arc(x + r * 0.72, y - r * 0.72, m + 1.5, 0, 7)
        g.fill()
        g.fillStyle = WARNED
        g.beginPath()
        g.arc(x + r * 0.72, y - r * 0.72, m, 0, 7)
        g.fill()
      }
    }

    for (const [c, said] of [[center, data.center], [other, data.other ?? null]] as const) {
      if (!c || !said) continue
      middleAt(c.x, c.y, c.r * breath(said.id), said, 1, 2)
      if (!whole) label(c.lines, c.x, c.y + c.r + 17, PALE, true, W)
    }
    for (const n of nodes) {
      if (n.alpha < 0.4 || !n.lines.length) continue
      g.globalAlpha = n.alpha
      label(n.lines, n.x, nameBaseline(n.lines.length, n, H), n.back ? PALE : '#F4F1EA', false, W)
    }
    g.globalAlpha = 1
    for (const grp of groups) label(grp.lines, grp.x, grp.labelY, '#D8C79A', true, W)
    // A node without a name (the whole map, a side's own dot) gets it while it is picked; the list under the picture has them all.
    const picked = data.selected ? byId.get(data.selected) : null
    written = null
    if (picked && (whole || !picked.lines.length)) {
      g.font = labelFont(true)
      const name = placePicked(picked.name, picked, W, H, measure)
      written = { ...name.rect, id: picked.id, lines: name.lines }
      if (coversWords(name.rect, whole)) plate(name.rect)
      label(name.lines, name.x, name.y, '#FFFFFF', true, W)
    }
    const plus = plusAt()
    if (plus) {
      g.globalAlpha = 1
      g.fillStyle = '#FFFFFF'
      g.strokeStyle = INK
      g.lineWidth = 2
      g.beginPath()
      g.arc(plus.x, plus.y, PLUS_R, 0, 7)
      g.fill()
      g.stroke()
      g.beginPath()
      g.moveTo(plus.x - 4, plus.y)
      g.lineTo(plus.x + 4, plus.y)
      g.moveTo(plus.x, plus.y - 4)
      g.lineTo(plus.x, plus.y + 4)
      g.stroke()
    }
    if (frames++ === 0) onFirstFrame?.()
  }

  function loop(t: number) {
    raf = 0
    const dt = last ? t - last : 16
    last = t
    const moving = step(dt)
    settled = moving < 0.6
    paint(t)
    if (still.matches && moving < 0.05 && !drag) return
    run()
  }
  const run = () => { if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(loop) }
  const rest = () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0 }
  function wake() {
    // Reduced motion: things are where they belong at once.
    if (still.matches && !drag) for (let i = 0; i < 240; i++) step(16)
    run()
  }

  const watcher = new IntersectionObserver((e) => { onScreen = e[e.length - 1].isIntersecting; if (onScreen) run(); else rest() })
  watcher.observe(canvas)
  const onVisibility = () => { if (document.hidden) rest(); else run() }
  document.addEventListener('visibilitychange', onVisibility)
  still.addEventListener('change', wake)

  function under(e: PointerEvent): { x: number; y: number; node: Node | null; id: string | null } {
    const box = canvas.getBoundingClientRect()
    const [x, y] = [(e.clientX - box.left) / scale, (e.clientY - box.top) / scale]
    // The "+" is over its node's edge, where another one may be nearer. A finger on another one means that one.
    const plus = plusAt()
    if (plus && Math.hypot(plus.x - x, plus.y - y) <= PLUS_R + 4 && !nodes.some((n) => n.ta && n.id !== plus.id && Math.hypot(n.x - x, n.y - y) <= n.r)) return { x, y, node: null, id: plus.id }
    let node: Node | null = null
    let near = 16
    for (const n of nodes) if (n.ta) { const d = Math.hypot(n.x - x, n.y - y) - n.r; if (d < near) { near = d; node = n } }
    for (const [c, said] of [[center, data?.center], [other, data?.other]] as const) {
      if (c && said) { const d = Math.hypot(c.x - x, c.y - y) - c.r; if (d < near) return { x, y, node: null, id: said.id } }
    }
    return { x, y, node, id: (node as Node | null)?.id ?? null }
  }
  let pressed: { id: string; sx: number; sy: number } | null = null
  const down = (e: PointerEvent) => {
    const p = under(e)
    if (!p.id) return
    pressed = { id: p.id, sx: p.x, sy: p.y }
    if (e.pointerType === 'mouse' && p.node) {
      drag = { node: p.node, sx: p.x, sy: p.y, moved: 0 }
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = 'grabbing'
      wake()
    }
  }
  const move = (e: PointerEvent) => {
    const p = under(e)
    if (!drag) { if (e.pointerType === 'mouse') canvas.style.cursor = p.id ? 'pointer' : 'default'; return }
    drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.sx, p.y - drag.sy))
    if (drag.moved > 5) {
      drag.node.x = Math.max(8, Math.min(W - 8, p.x))
      drag.node.y = Math.max(8, Math.min(H - 8, p.y))
      drag.node.vx = drag.node.vy = 0
    }
  }
  const up = (e: PointerEvent) => {
    const was = pressed
    const held = drag
    pressed = null
    drag = null
    canvas.style.cursor = 'default'
    if (held && held.moved > 5) { held.node.tx = held.node.x; held.node.ty = held.node.y; route(); wake(); return }
    if (e.type !== 'pointerup' || !was) return
    const p = under(e)
    if (Math.hypot(p.x - was.sx, p.y - was.sy) <= 10) onPick(was.id)
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)

  const spotOf = (n: Spot): Spot => ({ id: n.id, x: n.x * scale, y: n.y * scale, r: n.r * scale })

  return {
    set(next) {
      const before = data
      data = next
      const same = before && before.view === next.view && before.placed === next.placed && before.center?.id === next.center?.id && before.center?.name === next.center?.name
        && before.other?.id === next.other?.id && before.other?.name === next.other?.name
        && before.tools.length === next.tools.length && JSON.stringify(before.families ?? []) === JSON.stringify(next.families ?? []) && (before.back ?? []).map((b) => b.id).join() === (next.back ?? []).map((b) => b.id).join() && before.tools.every((t, i) => t.id === next.tools[i].id && t.name === next.tools[i].name && t.group === next.tools[i].group && t.mine === next.tools[i].mine && t.only === next.tools[i].only)
      if (!same) return place(before)
      const news = new Map(next.tools.map((t) => [t.id, t]))
      for (const n of nodes) { const t = news.get(n.id); if (t) { n.people = t.people; n.warned = t.warned; n.passed = t.passed } }
      wake()
    },
    resize() { if (Math.abs((canvas.parentElement?.clientWidth ?? W * scale) - W * scale) > 0.5) place() },
    look: () => ({ running: raf !== 0, frames, settled, nodes: nodes.filter((n) => n.ta && !n.back).map(spotOf),
      gliding: glide !== null, back: nodes.filter((n) => n.ta && n.back).map(spotOf),
      middles: ([[center, data?.center], [other, data?.other]] as const).flatMap(([c, said]) => (c && said ? [spotOf({ id: said.id, x: c.x, y: c.y, r: c.r })] : [])),
      plus: (() => { const p = plusAt(); return p && { id: p.id, x: p.x * scale, y: p.y * scale } })(),
      picked: written && { ...written, x0: written.x0 * scale, x1: written.x1 * scale, y0: written.y0 * scale, y1: written.y1 * scale },
      ring: nodes.find((n) => n.ta && n.id === data?.selected)?.id ?? [data?.center, data?.other].find((c) => c && c.id === data?.selected)?.id ?? null,
      names: (() => {
        g.font = labelFont(true)
        const at = (id: string, lines: readonly string[], x: number, y: number) => { const b = nameRect(lines, x, y, W, measure); return { id, x0: b.x0 * scale, x1: b.x1 * scale, y0: b.y0 * scale, y1: b.y1 * scale } }
        return [
          ...(data?.view === 'whole' ? [] : [center, other]).flatMap((c) => (c && c.lines.length ? [at('middle', c.lines, c.x, c.y + c.r + 17)] : [])),
          ...nodes.filter((n) => n.ta && n.lines.length).map((n) => at(n.id, n.lines, n.x, nameBaseline(n.lines.length, n, H))),
        ]
      })(),
      lines: nodes.filter((n) => n.ta).flatMap((n) => (['a', 'b'] as const).flatMap((side) => {
        const [c, curve] = [side === 'a' ? center : other, curves.get(`${side}${n.id}`)]
        return c && curve ? [{ id: n.id, side, clear: curve.to.clear, points: pointsOf(c, n, curve).map((p) => ({ x: p.x * scale, y: p.y * scale })) }] : []
      })),
      pairs: (data?.families ?? []).flatMap((f) => f.lines.filter(([a, b]) => !across.has(`${a} ${b}`))) }),
    destroy() {
      rest()
      watcher.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      still.removeEventListener('change', wake)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
    },
  }
}
