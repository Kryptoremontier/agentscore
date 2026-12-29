/**
 * The map's picture (Etap 16): one canvas that draws and moves what lib/map-layout.ts places. No React
 * and no reads: it is handed the tools and hands back the one that was tapped.
 *
 * - Lit = at least one person has spoken about it. Unread (its people could not be read) has a dashed
 *   edge and is never drawn as dark. The edge turns green or red only for the side the person at this
 *   screen has just chosen: Trust or Against.
 * - A gold line between two tools = the same person said both worked. A thin line runs from the thing
 *   in the middle to what it runs on, or from a tool to the middle of its category.
 * - "What we share" (run 2) has two things: the tools both run on stand between them with a line to
 *   each, and each side's own tools are small dots round it. A list of tools is a ring with nothing in
 *   the middle.
 * - It draws only while it is on screen in a visible tab. With reduced motion it draws the settled
 *   picture once and then only when something changes.
 * - A finger scrolls the page: only a mouse drags a node. A tap picks.
 */

import { SIDE_COLOR } from './people-block'
import { LABEL_LINE, SMALL, placeAround, placeShare, placeWhole, type Center, type PlacedGroup, type Places } from './map-layout'
import { MAP_COLORS, MAP_ICONS, WARNED, type MapIconId } from './map-icons'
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
  look(): { running: boolean; frames: number; settled: boolean; nodes: Array<{ id: string; x: number; y: number; r: number }> }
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
  /** Screen pixels per pixel of the picture: 1, unless its places were worked out before. */
  let scale = 1
  let raf = 0
  let last = 0
  let frames = 0
  let settled = false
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
      ? { ...placeAround(data.center?.name ?? '', data.tools.map((t) => t.name), W, measure, { ring: data.center === null }), groups: [] as PlacedGroup[] }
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
    settled = false
    wake()
  }

  function step(dt: number): number {
    const f = Math.min(dt / 16.7, 2)
    let moving = 0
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
    if (nodes.some((n) => n.ta === 0 && n.alpha < 0.02)) nodes = nodes.filter((n) => n.ta > 0 || n.alpha >= 0.02)
    return moving
  }

  /** A soft curve; with `phase`, two small lights travel along it. */
  function wire(x1: number, y1: number, x2: number, y2: number, bend: number, colour: string, width: number, alpha: number, phase: number | null, t: number) {
    const cx = (x1 + x2) / 2 - (y2 - y1) * bend
    const cy = (y1 + y2) / 2 + (x2 - x1) * bend
    g.globalAlpha = alpha
    g.strokeStyle = colour
    g.lineWidth = width
    g.beginPath()
    g.moveTo(x1, y1)
    g.quadraticCurveTo(cx, cy, x2, y2)
    g.stroke()
    if (phase === null || still.matches) return
    for (const o of [0, 0.5]) {
      const u = (t / 3800 + phase + o) % 1
      const v = 1 - u
      g.globalAlpha = Math.min(1, alpha * 1.7) * Math.sin(u * Math.PI)
      g.fillStyle = '#FFF3D2'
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

  function paint(t: number) {
    if (!data) return
    g.clearRect(0, 0, W, H)
    const whole = data.view === 'whole'
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const lift = (n: Node) => (still.matches || drag?.node === n ? 0 : Math.sin(t / 1500 + n.at) * 1.6)
    const spoken = nodes.reduce((s, n) => s + (n.ta ? n.glow : 0), 0)

    if (whole) for (const grp of groups) {
      for (const n of nodes) if (n.group === grp.id && n.alpha > 0.05) wire(grp.x, grp.y, n.x, n.y + lift(n), 0.12, THREAD, 1, 0.3 * n.alpha, null, t)
    }
    if (center && other) {
      // Two things: a line from each to what both run on, a thread from each to its own.
      for (const c of [center, other]) glow(c.x, c.y, c.r * 2 + Math.min(spoken, 9) * 6, 0.32 + c.glow * 0.4)
      for (const n of nodes) {
        if (n.alpha < 0.05) continue
        const y = n.y + lift(n)
        if (n.only) { const c = n.only === 'a' ? center : other; wire(c.x, c.y, n.x, y, 0.08, THREAD, 1, 0.4 * n.alpha, null, t); continue }
        const on = n.glow > 0.5
        wire(center.x, center.y, n.x, y, 0.1, on ? AMBER : '#B8AE98', on ? 1.6 : 1.1, (on ? 0.7 : 0.36) * n.alpha, on ? (n.at * 0.37) % 1 : null, t)
        wire(other.x, other.y, n.x, y, -0.1, on ? AMBER : '#B8AE98', on ? 1.6 : 1.1, (on ? 0.7 : 0.36) * n.alpha, on ? (n.at * 0.61) % 1 : null, t)
      }
    } else if (center) {
      // Alone in the middle, it is lit or dark like any other; with tools round it, it is where the light comes from.
      glow(center.x, center.y, center.r * 2 + Math.min(spoken, 9) * (whole ? 6 : 12), (nodes.length ? 0.32 : 0) + center.glow * 0.4)
      for (const n of nodes) {
        if ((whole && !n.mine) || n.alpha < 0.05) continue
        wire(center.x, center.y, n.x, n.y + lift(n), 0.06, n.glow > 0.5 ? AMBER : '#B8AE98', n.glow > 0.5 ? 1.6 : 1, (n.glow > 0.5 ? 0.7 : whole ? 0.14 : 0.3) * n.alpha, n.glow > 0.5 && !whole ? (n.at / 9) % 1 : null, t)
      }
    }
    data.lines.forEach((l, i) => {
      const [a, b] = [byId.get(l.a), byId.get(l.b)]
      if (a && b) wire(a.x, a.y + lift(a), b.x, b.y + lift(b), i % 2 ? 0.16 : -0.16, PALE, Math.min(1.3 + (l.people - 1) * 0.5, 3), 0.55 * Math.min(a.glow, b.glow), ((i * 7) % 10) / 10, t)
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
      label(n.lines, n.x, n.y + n.r + 17, '#F4F1EA', false, W)
    }
    g.globalAlpha = 1
    for (const grp of groups) label(grp.lines, grp.x, grp.labelY, '#D8C79A', true, W)
    // A node without a name (the whole map, a side's own dot) gets it while it is picked; the list under the picture has them all.
    const picked = data.selected ? byId.get(data.selected) : null
    if (picked && (whole || !picked.lines.length)) label([picked.name], picked.x, picked.y + picked.r + 17, '#FFFFFF', true, W)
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
    if (held && held.moved > 5) { held.node.tx = held.node.x; held.node.ty = held.node.y; wake(); return }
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
        && before.tools.length === next.tools.length && before.tools.every((t, i) => t.id === next.tools[i].id && t.name === next.tools[i].name && t.group === next.tools[i].group && t.mine === next.tools[i].mine && t.only === next.tools[i].only)
      if (!same) return place()
      const news = new Map(next.tools.map((t) => [t.id, t]))
      for (const n of nodes) { const t = news.get(n.id); if (t) { n.people = t.people; n.warned = t.warned } }
      wake()
    },
    resize() { if (Math.abs((canvas.parentElement?.clientWidth ?? W * scale) - W * scale) > 0.5) place() },
    look: () => ({ running: raf !== 0, frames, settled, nodes: nodes.filter((n) => n.ta).map((n) => ({ id: n.id, x: n.x * scale, y: n.y * scale, r: n.r * scale })) }),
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
