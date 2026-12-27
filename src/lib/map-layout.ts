/**
 * Where everything on the map stands (Etap 16). Pure, no canvas and no clock: the page and the link
 * preview place the same nodes, and a test holds the two promises of the picture on any width from a
 * phone's: no name covers another name or a node, and nothing leaves the picture.
 *
 * Names are never cut: a long one goes on more lines, broken where it has a mark (`-`, `/`, `.`).
 */

import type { MapGroupId } from './map-tools'

export type Measure = (text: string) => number
/** Close enough for a server with no canvas: Inter at 13 px, on the wide side. */
export const roughMeasure: Measure = (text) => text.length * 7.2

export const LABEL_LINE = 15
const LABEL_GAP = 6
/** Under this width the picture is a phone's. */
export const SMALL = 520

/** A name on as many lines as it takes, none wider than `max`. Nothing is left out. */
export function wrapName(name: string, max: number, measure: Measure): string[] {
  const parts = name.split(/(?<=[-/._ ])/)
  const lines: string[] = []
  let line = ''
  for (let part of parts) {
    if (measure(line + part) <= max) { line += part; continue }
    if (line) { lines.push(line); line = '' }
    while (measure(part) > max && part.length > 1) {
      let n = part.length - 1
      while (n > 1 && measure(part.slice(0, n)) > max) n--
      lines.push(part.slice(0, n))
      part = part.slice(n)
    }
    line = part
  }
  if (line) lines.push(line)
  return lines.map((l) => l.trim()).filter(Boolean)
}

/** A thing that takes room: a node with its name under it, or a group. x, y is the node's (the group's) own centre. */
interface Box { x: number; y: number; hw: number; up: number; down: number; homeX: number; homeY: number; fixed?: boolean }

const gapOf = (a: Box, b: Box) => {
  const dx = b.x - a.x
  // The boxes' middles are not the nodes' centres: a name hangs under its node.
  const ay = a.y + (a.down - a.up) / 2
  const by = b.y + (b.down - b.up) / 2
  return { dx, dy: by - ay, ox: a.hw + b.hw - Math.abs(dx), oy: (a.up + a.down + b.up + b.down) / 2 - Math.abs(by - ay) }
}

/** Do any two boxes cover each other? */
function covers(boxes: readonly Box[]): boolean {
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const g = gapOf(boxes[i], boxes[j])
    if (g.ox > 0.5 && g.oy > 0.5) return true
  }
  return false
}

/** Rounds: pulled home until the first, parted up and down from the second, given up at the third. */
type Rounds = readonly [pulled: number, upDown: number, end: number]
const PATIENT: Rounds = [300, 400, 600]
/** For a picture tried in many ways: a way that is not settled soon is left for the next. */
const QUICK: Rounds = [100, 160, 240]

/** Push apart what covers, pull back towards home, keep inside. The same input gives the same picture. */
function settle(boxes: Box[], W: number, H: number, [pulled, parted, end]: Rounds = PATIENT): boolean {
  for (let round = 0; round < end; round++) {
    const pull = round < pulled ? 0.02 : 0
    // Two things that keep passing each other sideways are parted up and down: there the picture can grow.
    const upDown = round >= parted
    for (const b of boxes) if (!b.fixed) { b.x += (b.homeX - b.x) * pull; b.y += (b.homeY - b.y) * pull }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]]
      if (Math.abs(b.x - a.x) >= a.hw + b.hw) continue // most pairs are nowhere near each other
      const g = gapOf(a, b)
      if (g.oy <= 0) continue
      const share = a.fixed || b.fixed ? 1 : 0.5
      if (g.ox < g.oy && !upDown) {
        const d = (g.ox + 0.6) * share * (g.dx < 0 ? -1 : 1)
        if (!a.fixed) a.x -= d
        if (!b.fixed) b.x += d
      } else {
        const d = (g.oy + 0.6) * share * (g.dy < 0 ? -1 : 1)
        if (!a.fixed) a.y -= d
        if (!b.fixed) b.y += d
      }
    }
    for (const b of boxes) if (!b.fixed) {
      b.x = Math.max(b.hw, Math.min(W - b.hw, b.x))
      b.y = Math.max(b.up, Math.min(H - b.down, b.y))
    }
    if (round >= pulled && !covers(boxes)) return true
  }
  return !covers(boxes)
}

export interface Placed { x: number; y: number; r: number; lines: string[] }
export interface Center extends Placed { shown: boolean }

/** The same scatter for the same place in the order: a picture that does not jump between two visits. */
const scatter = (i: number) => { const x = Math.sin(i * 127.1 + 3) * 43758.5; return x - Math.floor(x) }

/** How far out each third of the tools stands, when there are three rings; the first is /map's. */
const RINGS = [[1, 0.55, 0.78], [1, 0.6, 1], [1, 0.8, 0.5]] as const

/**
 * One thing in the middle, its tools around it. `atLeast`: a height it does not go under, so several
 * pictures shown in one place are all the same size. `tight`: as low as it goes: every height is tried
 * with several turns and rings before the picture grows (the home page, worked out on the server).
 */
export function placeAround(center: string, names: readonly string[], width: number, measure: Measure, { atLeast = 0, tight = false }: { atLeast?: number; tight?: boolean } = {}): { height: number; center: Center; nodes: Placed[] } {
  const small = width < SMALL
  const n = names.length
  const cr = small ? 28 : 38
  const r = n === 0 ? 0 : Math.round(Math.max(small ? 15 : 20, Math.min(small ? 22 : 32, (small ? 72 : tight ? 104 : 120) / Math.sqrt(n))))
  const labelMax = small ? Math.max(76, width / 4 - 8) : tight ? 162 : 128
  const nodes = names.map((name) => ({ lines: wrapName(name, labelMax, measure) }))
  const centerLines = wrapName(center, small ? 150 : 220, measure)
  const boxOf = (lines: string[], radius: number, gap: number): Omit<Box, 'x' | 'y' | 'homeX' | 'homeY'> => ({
    hw: Math.max(radius + 6, Math.max(...lines.map(measure), 0) / 2 + gap), up: radius + 7, down: radius + LABEL_GAP + lines.length * LABEL_LINE + 6,
  })
  const middle = boxOf(centerLines, cr, 6)
  const sizes = nodes.map((o) => boxOf(o.lines, r, small ? 4 : 7))
  const area = [middle, ...sizes].reduce((s, b) => s + 2 * b.hw * (b.up + b.down), 0)
  let height = n === 0 ? (small ? 250 : 320) : Math.round(Math.max(small ? 330 : 440, (area * (tight ? 1.05 : small ? 1.5 : 1.9)) / width))
  height = Math.max(height, atLeast)
  const turns = tight ? 12 * RINGS.length : 1
  const last = tight ? 40 * turns : 12
  for (let tries = 0; ; tries++) {
    const cx = width / 2
    const cy = height / 2 - 6
    const boxes: Box[] = [{ ...middle, x: cx, y: cy, homeX: cx, homeY: cy, fixed: true }]
    const rings = n > (small ? 14 : tight ? 11 : 18) ? 3 : n > (small ? 7 : 11) ? 2 : 1
    sizes.forEach((s, i) => {
      const t = -Math.PI / 2 + 0.35 + ((i + (tight ? (tries % 12) / 12 : 0)) * 2 * Math.PI) / n + (scatter(i) - 0.5) * 0.25
      const k = rings === 3 ? RINGS[tight ? Math.floor(tries / 12) % RINGS.length : 0][i % 3] : rings === 2 ? (i % 2 ? 0.98 : 0.6) : 0.84 + scatter(i + 9) * 0.16
      const x = cx + Math.cos(t) * (cx - s.hw) * k
      const y = cy + Math.sin(t) * (height / 2 - s.down) * k
      boxes.push({ ...s, x, y, homeX: x, homeY: y })
    })
    if (settle(boxes, width, height, tight ? QUICK : PATIENT) || tries === last) {
      return {
        height,
        center: { x: cx, y: cy, r: cr, lines: centerLines, shown: true },
        nodes: nodes.map((o, i) => ({ x: boxes[i + 1].x, y: boxes[i + 1].y, r, lines: o.lines })),
      }
    }
    if ((tries + 1) % turns === 0) height += tight ? 12 : 40
  }
}

/** A whole picture's places, worked out once (the home page's, on the server): drawn at any width by scaling. `type`: the size of its names. */
export interface Places { width: number; height: number; type: number; center: Center; nodes: Placed[] }

export interface PlacedGroup { id: MapGroupId; x: number; y: number; labelY: number; lines: string[] }

/** Every tool on the list, each group round its own middle; the person's own thing in the middle of all when there is one. */
export function placeWhole(
  tools: ReadonlyArray<{ group: MapGroupId; mine: boolean }>, nameOfGroup: (id: MapGroupId) => string, hasCenter: boolean, width: number, measure: Measure,
): { height: number; center: Center; nodes: Placed[]; groups: PlacedGroup[] } {
  const small = width < SMALL
  const r = small ? 10 : 12
  const byGroup = new Map<MapGroupId, number[]>()
  tools.forEach((t, i) => byGroup.set(t.group, [...(byGroup.get(t.group) ?? []), i]))
  // Largest first, on alternating sides: the picture stays balanced as the list grows.
  const order = [...byGroup.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))
  const step = small ? 15 : 19
  /** A tool alone in its group stands in its middle. */
  const spread = (j: number, of: number) => of === 1 ? 0 : step * Math.sqrt(j + 1) + (small ? 5 : 8)
  const cr = small ? 17 : 24
  const groups = order.map(([id, members]) => {
    const lines = wrapName(nameOfGroup(id), small ? 130 : 200, measure)
    const reach = spread(members.length - 1, members.length) + r + (small ? 5 : 8)
    return { id, members, lines, reach, hw: Math.max(reach, Math.max(...lines.map(measure)) / 2 + 5), up: reach + lines.length * LABEL_LINE + 5, down: reach }
  })
  const middle = { hw: cr + 14, up: cr + 14, down: cr + 14 }
  const area = groups.reduce((s, g) => s + 2 * g.hw * (g.up + g.down), hasCenter ? 4 * middle.hw * middle.up : 0)
  let height = Math.round(Math.max(small ? 560 : 520, (area * (small ? 1.25 : 1.4)) / width))
  for (let tries = 0; ; tries++) {
    const cx = width / 2
    const cy = height / 2
    const boxes: Box[] = groups.map((g, i) => {
      const t = -Math.PI * 0.8 + i * 2.399963
      const k = Math.sqrt((i + 0.8) / groups.length)
      const x = Math.max(g.hw, Math.min(width - g.hw, cx + Math.cos(t) * width * 0.5 * k))
      const y = Math.max(g.up, Math.min(height - g.down, cy + Math.sin(t) * height * 0.5 * k))
      return { hw: g.hw, up: g.up, down: g.down, x, y, homeX: x, homeY: y }
    })
    if (hasCenter) boxes.push({ ...middle, x: cx, y: cy, homeX: cx, homeY: cy, fixed: true })
    if (settle(boxes, width, height) || tries === 16) {
      const nodes: Placed[] = new Array(tools.length)
      groups.forEach((g, i) => g.members.forEach((at, j) => {
        const turn = j * 2.4 + i
        nodes[at] = { x: boxes[i].x + Math.cos(turn) * spread(j, g.members.length), y: boxes[i].y + Math.sin(turn) * spread(j, g.members.length), r: tools[at].mine ? r + (small ? 2 : 3) : r, lines: [] }
      }))
      return {
        height, center: { x: cx, y: cy, r: cr, lines: [], shown: hasCenter }, nodes,
        groups: groups.map((g, i) => ({ id: g.id, x: boxes[i].x, y: boxes[i].y, labelY: boxes[i].y - g.reach - (g.lines.length - 1) * LABEL_LINE - 3, lines: g.lines })),
      }
    }
    height += 50
  }
}
