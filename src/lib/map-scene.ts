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
 */

import { SIDE_COLOR } from './people-block'
import { LABEL_LINE, SMALL, crosses, nameBaseline, nameRect, placeAround, placePicked, placeShare, placeWhole, type Center, type PlacedGroup, type Places, type Rect } from './map-layout'
import { controlOf, othersOf, passing, pointsOf, shareLines, type ShareLine } from './map-lines'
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

interface Node extends SceneTool { x: number; y: number; vx: number; vy: number; r: number; alpha: number; glow: number; tx: number; ty: number; tr: number; ta: number; lines: string[]; at: number }

export interface Scene {
  set(data: SceneData): void
  /** The width changed. */
  resize(): void
  destroy(): void
  /** Where things stand now, in the canvas's own pixels, and whether it is drawing (the harness reads it). */
  look(): { running: boolean; frames: number; settled: boolean; nodes: Array<{ id: string; x: number; y: number; r: number }>; picked: (Rect & { id: string; lines: string[] }) | null; ring: string | null; lines: Array<{ id: string; side: 'a' | 'b'; points: Array<{ x: number; y: number }> }> }
}

const INK = '#08080E'
const AMBER = '#F5A524'
const PALE = '#FFD27A'
const THREAD = '#8D8675'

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
  let center: (Center & { glow: number }) | null = null
  let other: (Center & { glow: number }) | null = null
  let groups: PlacedGroup[] = []
  let W = 0
  let H = 0
  /** "What we share": the curves, bent round every tool they do not go to; `bend` and `along` move to `to`. */
  let curves = new Map<string, ShareLine & { to: ShareLine }>()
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

  const labelFont = (bold: boolean, small = W < SMALL) => `${bold ? 600 : 500} ${data?.placed?.type ?? (small ? 12.5 : 13)}px ${FONT}`
  const measure = (text: string) => g.measureText(text).width

  function place() {
    if (!data) return
    const onPage = canvas.clientWidth || canvas.parentElement?.clientWidth || 340
    const given = data.placed
    W = given?.width ?? onPage
    scale = onPage / W
    g.font = labelFont(true)
    const old = new Map(nodes.map((n) => [n.id, n]))
    const settledAt = given && nodes.length === 0 && frames === 0
    const both = data.view === 'share' && data.center && data.other
      ? placeShare(data.center.name, data.other.name, data.tools.filter((t) => !t.only).map((t) => t.name), data.tools.filter((t) => t.only === 'a').length, data.tools.filter((t) => t.only === 'b').length, W, measure)
      : null
    const placed = given ? { ...given, groups: [] as PlacedGroup[] } : both ? { ...both, center: both.centers[0], groups: [] as PlacedGroup[] } : data.view !== 'whole'
      ? { ...placeAround(data.center?.name ?? '', data.tools.map((t) => t.name), W, measure, { ring: data.center === null, families: familyPlaces(data) }), groups: [] as PlacedGroup[] }
      : placeWhole(data.tools, data.nameOfGroup, data.center !== null, W, measure)
    H = placed.height
    groups = placed.groups
    center = data.center ? { ...placed.center, glow: center?.glow ?? 0 } : null
    other = both && data.other ? { ...both.centers[1], glow: other?.glow ?? 0 } : null
    const kept = data.tools.map((t, i): Node => {
      const p = placed.nodes[i]
      const was = old.get(t.id)
      old.delete(t.id)
      const from = was ?? (settledAt ? { x: p.x, y: p.y, vx: 0, vy: 0, r: p.r, alpha: 1, glow: t.people === 'lit' ? 1 : 0 } : null) ?? { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 0, alpha: 0, glow: 0 }
      return { ...t, x: from.x, y: from.y, vx: from.vx, vy: from.vy, r: from.r, alpha: from.alpha, glow: from.glow, tx: p.x, ty: p.y, tr: p.r, ta: 1, lines: p.lines, at: i }
    })
    // What left the picture fades outward instead of vanishing.
    const leaving = [...old.values()].filter((n) => n.alpha > 0.05).map((n) => ({ ...n, tx: W / 2 + (n.x - W / 2) * 1.4, ty: H / 2 + (n.y - H / 2) * 1.4, tr: 3, ta: 0, lines: [] }))
    nodes = [...leaving, ...kept]
    const d = Math.min(window.devicePixelRatio || 1, 2)
    canvas.style.height = `${H * scale}px`
    canvas.width = Math.round(W * scale * d)
    canvas.height = Math.round(H * scale * d)
    g.setTransform(d * scale, 0, 0, d * scale, 0, 0)
    route()
    settled = false
    wake()
  }

  /** Bends each line of "What we share" round the tools it does not go to: where they will stand, and again as one is dragged. */
  function route() {
    if (!center || !other || !data) { curves = new Map(); return }
    const at = nodes.filter((n) => n.ta).sort((a, b) => a.at - b.at)
    const stand = at.map((n) => (drag?.node === n ? { x: n.x, y: n.y, r: n.tr } : { x: n.tx, y: n.ty, r: n.tr }))
    const old = curves
    curves = new Map(shareLines([center, other], stand, at.map((n) => n.only), W, H).map((to) => {
      const key = `${to.side}${at[to.node].id}`
      const was = old.get(key)
      return [key, { ...to, bend: was?.bend ?? to.bend, along: was?.along ?? to.along, to }]
    }))
  }

  function step(dt: number): number {
    const f = Math.min(dt / 16.7, 2)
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

  function paint(t: number) {
    if (!data) return
    g.clearRect(0, 0, W, H)
    const whole = data.view === 'whole'
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const lift = (n: Node) => (still.matches || drag?.node === n ? 0 : Math.sin(t / 1500 + n.at) * 1.6)
    const spoken = nodes.reduce((s, n) => s + (n.ta ? n.glow : 0), 0)

    if (whole) for (const grp of groups) {
      for (const n of nodes) if (n.group === grp.id && n.alpha > 0.05) wire(grp.x, grp.y, n.x, n.y + lift(n), 0.12, 'thread', 1, 0.3 * n.alpha, null, t)
    }
    if (center && other) {
      // Two things: a line from each to what both run on, a thread from each to its own.
      for (const c of [center, other]) glow(c.x, c.y, c.r * 2 + Math.min(spoken, 9) * 6, 0.32 + c.glow * 0.4)
      const stand = nodes.filter((n) => n.ta)
      for (const n of nodes) {
        if (n.alpha < 0.05) continue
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
      // Alone in the middle, it is lit or dark like any other; with tools round it, it is where the light comes from.
      glow(center.x, center.y, center.r * 2 + Math.min(spoken, 9) * (whole ? 6 : 12), (nodes.length ? 0.32 : 0) + center.glow * 0.4)
      for (const n of nodes) {
        if ((whole && !n.mine) || n.alpha < 0.05) continue
        wire(center.x, center.y, n.x, n.y + lift(n), 0.06, n.glow > 0.5 ? 'lit' : 'dark', n.glow > 0.5 ? 1.6 : 1, (n.glow > 0.5 ? 0.55 : whole ? 0.14 : 0.3) * n.alpha, n.glow > 0.5 && !whole ? (n.at / 9) % 1 : null, t)
      }
    }
    for (const f of data.families ?? []) for (const [from, to] of f.lines) {
      const [a, b] = [byId.get(from), byId.get(to)]
      if (a && b) wire(a.x, a.y + lift(a), b.x, b.y + lift(b), 0, 'family', 1.2, 0.8 * Math.min(a.alpha, b.alpha), null, t)
    }
    data.lines.forEach((l, i) => {
      const [a, b] = [byId.get(l.a), byId.get(l.b)]
      if (a && b) wire(a.x, a.y + lift(a), b.x, b.y + lift(b), i % 2 ? 0.16 : -0.16, 'together', Math.min(1.3 + (l.people - 1) * 0.5, 3), 0.55 * Math.min(a.glow, b.glow), ((i * 7) % 10) / 10, t)
    })
    if (whole) for (const grp of groups) {
      g.globalAlpha = 0.9
      g.fillStyle = THREAD
      g.beginPath()
      g.arc(grp.x, grp.y, 2.5, 0, 7)
      g.fill()
    }

    for (const n of nodes) {
      if (n.alpha < 0.03) continue
      const [x, y, r] = [n.x, n.y + lift(n), n.r * (1 + n.glow * 0.12)]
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
      g.globalAlpha = 1
      g.fillStyle = '#14110A'
      g.beginPath()
      g.arc(c.x, c.y, c.r, 0, 7)
      g.fill()
      g.lineWidth = data.selected === said.id ? 3 : 2
      g.strokeStyle = data.mark?.id === said.id ? SIDE_COLOR[data.mark.side] : data.selected === said.id ? '#FFFFFF' : AMBER
      if (said.people === 'unread') g.setLineDash([4, 4])
      g.stroke()
      g.setLineDash([])
      icon(said.icon, c.x, c.y, c.r * 1.05, PALE)
      if (!whole) label(c.lines, c.x, c.y + c.r + 17, PALE, true, W)
    }
    for (const n of nodes) {
      if (n.alpha < 0.4 || !n.lines.length) continue
      g.globalAlpha = n.alpha
      label(n.lines, n.x, nameBaseline(n.lines.length, n, H), '#F4F1EA', false, W)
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

  return {
    set(next) {
      const before = data
      data = next
      const same = before && before.view === next.view && before.placed === next.placed && before.center?.id === next.center?.id && before.center?.name === next.center?.name
        && before.other?.id === next.other?.id && before.other?.name === next.other?.name
        && before.tools.length === next.tools.length && JSON.stringify(before.families ?? []) === JSON.stringify(next.families ?? []) && before.tools.every((t, i) => t.id === next.tools[i].id && t.name === next.tools[i].name && t.group === next.tools[i].group && t.mine === next.tools[i].mine && t.only === next.tools[i].only)
      if (!same) return place()
      const news = new Map(next.tools.map((t) => [t.id, t]))
      for (const n of nodes) { const t = news.get(n.id); if (t) { n.people = t.people; n.warned = t.warned } }
      wake()
    },
    resize() { if (Math.abs((canvas.parentElement?.clientWidth ?? W * scale) - W * scale) > 0.5) place() },
    look: () => ({ running: raf !== 0, frames, settled, nodes: nodes.filter((n) => n.ta).map((n) => ({ id: n.id, x: n.x * scale, y: n.y * scale, r: n.r * scale })),
      picked: written && { ...written, x0: written.x0 * scale, x1: written.x1 * scale, y0: written.y0 * scale, y1: written.y1 * scale },
      ring: nodes.find((n) => n.ta && n.id === data?.selected)?.id ?? null,
      lines: nodes.filter((n) => n.ta).flatMap((n) => (['a', 'b'] as const).flatMap((side) => {
        const [c, curve] = [side === 'a' ? center : other, curves.get(`${side}${n.id}`)]
        return c && curve ? [{ id: n.id, side, points: pointsOf(c, n, curve).map((p) => ({ x: p.x * scale, y: p.y * scale })) }] : []
      })) }),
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
