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

/** The fewest letters a cut word leaves on its last line. */
const END_MIN = 4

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
      // Cut inside a word all the same: never one that leaves two or three letters alone on a line.
      if (part.length - n < END_MIN && part.length >= 2 * END_MIN) n = part.length - END_MIN
      lines.push(part.slice(0, n))
      part = part.slice(n)
    }
    line = part
  }
  if (line) lines.push(line)
  return lines.map((l) => l.trim()).filter(Boolean)
}

/** The widest piece of these names that has no mark to break at: with this much room, none is cut inside a word. */
export const widestPiece = (names: readonly string[], measure: Measure): number => Math.max(0, ...names.flatMap((n) => n.split(/(?<=[-/._ ])/)).map((p) => measure(p)))

/**
 * The room of one name: `max`, or as much as its widest piece asks for, up to `most`. So a name whose scope is a
 * little too wide (`@modelcontextprotocol/`) is broken at its slash, never inside a word, and only that name is wider.
 */
export const roomOf = (name: string, max: number, most: number, measure: Measure): number => Math.max(max, Math.min(widestPiece([name], measure) + 0.5, most))

/** What a name takes round its baselines, its dark rim included: over the first one, and under the last one. */
const NAME_UP = 13
const NAME_DOWN = 5
/** A rectangle in the picture. */
export interface Rect { x0: number; y0: number; x1: number; y1: number }
export const crosses = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** The rectangle of a name whose first baseline is at `y`, moved sideways so that it stays inside `width`. */
export function nameRect(lines: readonly string[], x: number, y: number, width: number, measure: Measure): Rect {
  const half = Math.max(0, ...lines.map(measure)) / 2 + 2
  const at = Math.max(half, Math.min(width - half, x))
  return { x0: at - half, x1: at + half, y0: y - NAME_UP, y1: y + (lines.length - 1) * LABEL_LINE + NAME_DOWN }
}

/**
 * The first baseline of a node's name, wherever the node stands (a person can drag it): under the node;
 * over it when there is no room under it; and never past the picture's upper or lower edge.
 */
export function nameBaseline(lines: number, node: { y: number; r: number }, height: number): number {
  const more = (lines - 1) * LABEL_LINE
  const under = node.y + node.r + 17
  if (under + more + NAME_DOWN <= height) return under
  const over = node.y - node.r - 11 - more
  if (over >= NAME_UP) return over
  // No room for all of it on either side: the end that has more, moved in from the edge.
  const last = height - NAME_DOWN - more
  return node.y > height / 2 ? Math.max(NAME_UP, Math.min(over, last)) : Math.max(NAME_UP, Math.min(under, last))
}

/** The name of the node a person picked, where the picture has no room kept for it: whole, and inside the picture on all four sides. */
export function placePicked(name: string, node: { x: number; y: number; r: number }, width: number, height: number, measure: Measure): { lines: string[]; x: number; y: number; rect: Rect } {
  const lines = wrapName(name, width - 12, measure)
  const y = nameBaseline(lines.length, node, height)
  const rect = nameRect(lines, node.x, y, width, measure)
  return { lines, x: (rect.x0 + rect.x1) / 2, y, rect }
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

/** Where the middle stands, from the top of the picture; the first is tried first at every height. */
const MIDDLES = [0.5, 0.36, 0.64, 0.5, 0.4, 0.6] as const

/** How many places on the next tool stands in one pass: 1 first, then others that still visit every place. */
const stride = (pass: number, places: number): number => {
  const share = (a: number, b: number): number => (b === 0 ? a : share(b, a % b))
  const ways = [1, 2, 3, 4, 5].filter((s) => share(s, places) === 1)
  return ways[Math.floor(pass / 3) % ways.length] ?? 1
}

/** The same for two rings. */
const TWO_RINGS = [[0.6, 0.98], [0.98, 0.6], [0.8, 1]] as const

/** What stands in one place round the middle: a tool, or a family side by side. `at`: its members' places from the unit's own middle. */
interface Unit { members: readonly number[]; at: Array<{ x: number; y: number }>; hw: number; up: number; down: number }

/** The most of the picture's width one name's widest piece may take. */
const PIECE_MOST = 0.5

/** How many of one family stand as one block. */
const FAMILY_MAX = 5

/** A family as one thing that takes room: rows of its members, the first one in the middle of a row of three, so that lines are short. */
function familyUnit(members: readonly number[], sizes: ReadonlyArray<Pick<Box, 'hw' | 'up' | 'down'>>, width: number, low = false): Unit {
  const rowsOf = (cols: number): number[][] => {
    const rows: number[][] = []
    for (let i = 0; i < members.length; i += cols) rows.push(members.slice(i, i + cols))
    return rows.map((r) => (r.length === 3 ? [r[1], r[0], r[2]] : r))
  }
  const wide = (row: readonly number[]) => row.reduce((s, i) => s + 2 * sizes[i].hw, 0)
  let cols = Math.min(members.length === 4 ? 2 : 3, members.length)
  const most = width * (low ? 0.8 : width < SMALL ? 0.62 : 0.6)
  while (cols > 1 && Math.max(...rowsOf(cols).map(wide)) > most) cols--
  let rows = rowsOf(cols)
  if (cols === 1 && members.length > 2) {
    // One wide name does not put them all under each other: each goes in the first row that has room.
    rows = []
    for (const i of members) {
      const row = rows.find((r) => r.length < 3 && wide([...r, i]) <= most)
      if (row) row.push(i)
      else rows.push([i])
    }
  }
  const at = new Map<number, { x: number; y: number }>()
  let y = 0
  let hw = 0
  for (const row of rows) {
    let x = -wide(row) / 2
    hw = Math.max(hw, -x)
    const up = Math.max(...row.map((i) => sizes[i].up))
    for (const i of row) { at.set(i, { x: x + sizes[i].hw, y: y + up }); x += 2 * sizes[i].hw }
    y += up + Math.max(...row.map((i) => sizes[i].down))
  }
  return { members, at: members.map((i) => ({ x: at.get(i)!.x, y: at.get(i)!.y - y / 2 })), hw, up: y / 2, down: y / 2 }
}

/**
 * One thing in the middle, its tools around it. `families`: tools that stand side by side
 * (lib/map-families.ts), by their places in `names`; a family takes the place of its first one. `atLeast`: a height it does not go under, so several
 * pictures shown in one place are all the same size. `uncut`: a name has the room of its widest piece, so it is broken only at a mark (the picture a person shares). `tight`: as low as it goes: every height is tried
 * with several turns and rings before the picture grows (the home page, worked out on the server). `low`: /map on a phone (Etap 18), where
 * the question under the picture stands on the first screen: the middle may stand higher or lower too, and a family lies in a wider row.
 */
export function placeAround(center: string, names: readonly string[], width: number, measure: Measure, { atLeast = 0, tight = false, low = false, ring = false, families = [], uncut = false }: { atLeast?: number; tight?: boolean; low?: boolean; ring?: boolean; uncut?: boolean; families?: ReadonlyArray<readonly number[]> } = {}): { height: number; center: Center; nodes: Placed[] } {
  const small = width < SMALL
  const n = names.length
  const cr = small ? 28 : 38
  const r = n === 0 ? 0 : Math.round(Math.max(small ? 15 : 20, Math.min(small ? 22 : 32, (small ? 72 : tight ? 104 : 120) / Math.sqrt(n))))
  const roomFor = small ? Math.max(76, width / 4 - 8) : tight ? 162 : 128
  const labelMax = uncut ? Math.max(roomFor, Math.min(widestPiece(names, measure) + 0.5, width * 0.6)) : roomFor
  const nodes = names.map((name) => ({ lines: wrapName(name, roomOf(name, labelMax, width * PIECE_MOST, measure), measure) }))
  const centerLines = wrapName(center, roomOf(center, small ? 150 : 220, width * PIECE_MOST, measure), measure)
  const boxOf = (lines: string[], radius: number, gap: number): Omit<Box, 'x' | 'y' | 'homeX' | 'homeY'> => ({
    hw: Math.max(radius + 6, Math.max(...lines.map(measure), 0) / 2 + gap), up: radius + 7, down: radius + LABEL_GAP + lines.length * LABEL_LINE + 6,
  })
  const middle = boxOf(centerLines, cr, 6)
  const sizes = nodes.map((o) => boxOf(o.lines, r, small ? 4 : 7))
  const units: Unit[] = []
  // More than a handful side by side would leave no room round the middle: a large family stands as several.
  const together = families.flatMap((f) => Array.from({ length: Math.ceil(f.length / FAMILY_MAX) }, (_, k) => f.slice(k * FAMILY_MAX, (k + 1) * FAMILY_MAX)))
  names.forEach((_, i) => {
    const family = together.find((f) => f.includes(i))
    if (!family) units.push({ ...sizes[i], members: [i], at: [{ x: 0, y: 0 }] })
    else if (!units.some((u) => u.members.includes(i))) units.push(familyUnit(family, sizes, width, low))
  })
  const places = units.length
  const area = [...(ring ? [] : [middle]), ...units].reduce((s, b) => s + 2 * b.hw * (b.up + b.down), 0)
  let height = n === 0 ? (small ? 250 : 320) : Math.round(Math.max(ring ? (small ? 260 : 340) : small ? 330 : 440, (area * (low ? 0.9 : tight ? 1.05 : small ? 1.5 : 1.9)) / width))
  height = Math.max(height, atLeast)
  // On a phone, or with one wide scope among them: other turns and rings are tried too before the picture grows.
  const many = tight || low || (!uncut && (small || [center, ...names].some((name) => widestPiece([name], measure) > roomFor)))
  // A wide name has no room beside the middle on a phone: the middle may stand higher or lower, so more of them fit over or under it.
  const heights = low && !ring ? MIDDLES : MIDDLES.slice(0, 1)
  const turns = many ? 12 * RINGS.length * heights.length : 1
  const last = many ? 40 * turns : 12
  for (let tries = 0; ; tries++) {
    const cx = width / 2
    const cy = height * heights[Math.floor(tries / (12 * RINGS.length)) % heights.length] - 6
    // A ring (a list of tools, Etap 16 run 2) has nothing in the middle: no box is kept free there.
    // Every other pass goes round in steps of two or three, so two wide names that kept meeting get other neighbours.
    const step = stride(Math.floor(tries / (12 * RINGS.length)) % heights.length, places)
    const order = (i: number) => (i * step) % Math.max(1, places)
    const boxes: Box[] = ring ? [] : [{ ...middle, x: cx, y: cy, homeX: cx, homeY: cy, fixed: true }]
    const first = boxes.length
    const rings = ring ? 1 : places > (small ? 14 : tight ? 11 : 18) ? 3 : places > (small ? 7 : 11) ? 2 : 1
    units.forEach((s, i) => {
      const t = ring ? -Math.PI / 2 + (i * 2 * Math.PI) / places : -Math.PI / 2 + 0.35 + ((order(i) + (many ? (tries % 12) / 12 : 0)) * 2 * Math.PI) / places + (scatter(i) - 0.5) * 0.25
      const k = ring ? (places === 1 ? 0 : 0.92) : rings === 3 ? RINGS[many ? Math.floor(tries / 12) % RINGS.length : 0][i % 3] : rings === 2 ? TWO_RINGS[many ? Math.floor(tries / 12) % TWO_RINGS.length : 0][i % 2] : 0.84 + scatter(i + 9) * 0.16
      const x = cx + Math.cos(t) * (cx - s.hw) * k
      const y = cy + Math.sin(t) * ((Math.sin(t) < 0 ? cy + 6 : height - cy - 6) - s.down) * k
      boxes.push({ hw: s.hw, up: s.up, down: s.down, x, y, homeX: x, homeY: y })
    })
    if (settle(boxes, width, height, many ? QUICK : PATIENT) || tries === last) {
      return {
        height,
        center: { x: cx, y: cy, r: cr, lines: ring ? [] : centerLines, shown: !ring },
        nodes: nodes.map((o, i) => {
          const u = units.findIndex((unit) => unit.members.includes(i))
          const { x, y } = units[u].at[units[u].members.indexOf(i)]
          return { x: boxes[u + first].x + x, y: boxes[u + first].y + y, r, lines: o.lines }
        }),
      }
    }
    // A phone works this out itself: bigger steps, so many ways a height cost no more than fewer did.
    if ((tries + 1) % turns === 0) height += many ? (low ? 28 : 12) : 40
  }
}

/** How many shared tools are drawn between two repos, and how many of each side's own stand as dots round it. The lists have all. */
export const SHARED_DRAWN_MAX = 18
export const OWN_DOTS_MAX = 12
const DOT_R = 5

/**
 * Two things and what they both run on (Etap 16, run 2): on a phone one above the other with the
 * shared tools between them, on a wider picture one on each side. Each side's own tools are small
 * dots on two arcs over it, without names. `nodes`: the shared ones, then `ownA` dots, then `ownB`.
 */
export function placeShare(a: string, b: string, shared: readonly string[], ownA: number, ownB: number, width: number, measure: Measure, uncut = false): { height: number; centers: [Center, Center]; nodes: Placed[] } {
  const small = width < SMALL
  const m = Math.min(shared.length, SHARED_DRAWN_MAX)
  const cr = small ? 24 : 32
  const reach = cr + 28 + DOT_R + 4 // how far the dots stand over a middle
  const lines = [a, b].map((name) => wrapName(name, roomOf(name, small ? 150 : 170, width * PIECE_MOST, measure), measure))
  const unit = lines.map((l) => ({ hw: Math.max(reach, Math.max(...l.map(measure), 0) / 2 + 6), up: reach, down: cr + LABEL_GAP + l.length * LABEL_LINE + 8 }))
  const r = m > 12 ? 15 : m > 6 ? 17 : 20

  // Where the shared tools may stand: a strip between the two (phone), or the middle between two side columns.
  const sideX = small ? width / 2 : Math.max(width * 0.14, unit[0].hw + 8, unit[1].hw + 8)
  const left = small ? 0 : sideX + unit[0].hw + 10
  const regionW = small ? width : Math.max(160, width - 2 * left)
  const piece = uncut ? Math.min(widestPiece(shared.slice(0, m), measure) + 0.5, regionW - 12) : 0
  const cols = Math.max(1, Math.min(m, small ? 3 : m > 12 ? 3 : m > 5 ? 2 : 1, Math.floor(regionW / Math.max(104, piece + 12))))
  const rows = Math.ceil(m / cols)
  const labelMax = Math.max(76, piece, Math.min(150, regionW / cols - 12))
  // One wide scope is given its room, and its neighbours move: the columns stay.
  const names = shared.slice(0, m).map((name) => wrapName(name, roomOf(name, labelMax, Math.min(regionW, 170), measure), measure))
  const sizes = names.map((l) => ({ hw: Math.max(r + 6, Math.max(...l.map(measure), 0) / 2 + (small ? 4 : 7)), up: r + 7, down: r + LABEL_GAP + l.length * LABEL_LINE + 6 }))
  const tallest = sizes.reduce((h, s) => Math.max(h, s.up + s.down), 0)
  const unitH = Math.max(unit[0].up + unit[0].down, unit[1].up + unit[1].down)
  let h = m === 0 ? (small ? 36 : unitH + 20) : Math.max(small ? 0 : unitH + 20, rows * (tallest + 8))
  let boxes: Box[] = []
  for (let tries = 0; m > 0; tries++) {
    boxes = sizes.map((s, i) => {
      const [c, w] = [i % cols, Math.floor(i / cols)]
      const inRow = w === rows - 1 && m % cols ? m % cols : cols
      const x = (regionW * (c + 0.5 + (cols - inRow) / 2)) / cols
      const y = rows < 2 ? (h - s.up - s.down) / 2 + s.up : s.up + ((h - s.up - s.down) * w) / (rows - 1)
      return { ...s, x, y, homeX: x, homeY: y }
    })
    if (settle(boxes, regionW, h) || tries === 30) break
    h += 30
  }
  const top = small ? unit[0].up + unit[0].down + 8 : 10
  const height = Math.round(small ? top + h + unit[1].up + unit[1].down + 10 : h + 20)
  const at = (i: 0 | 1): { x: number; y: number } => small
    ? { x: width / 2, y: i === 0 ? unit[0].up + 4 : top + h + unit[1].up + 4 }
    : { x: i === 0 ? sideX : width - sideX, y: height / 2 + (unit[i].up - unit[i].down) / 2 }
  const centers = [0, 1].map((i) => ({ ...at(i as 0 | 1), r: cr, lines: lines[i], shown: true })) as [Center, Center]
  /** Six on the inner arc, the rest on the outer one, over the upper half: the name is under the middle. */
  const dots = (c: Center, n: number): Placed[] => Array.from({ length: Math.min(n, OWN_DOTS_MAX) }, (_, j) => {
    const inner = Math.min(n, OWN_DOTS_MAX) <= 6 ? Math.min(n, OWN_DOTS_MAX) : 6
    const [on, of, d] = j < inner ? [j, inner, cr + 14] : [j - inner, Math.min(n, OWN_DOTS_MAX) - inner, cr + 28]
    const t = -Math.PI + 0.35 + ((on + 0.5) / of) * (Math.PI - 0.7)
    return { x: c.x + Math.cos(t) * d, y: c.y + Math.sin(t) * d, r: DOT_R, lines: [] }
  })
  return {
    height, centers,
    nodes: [
      ...names.map((l, i) => ({ x: left + boxes[i].x, y: top + boxes[i].y, r, lines: l })),
      ...dots(centers[0], ownA), ...dots(centers[1], ownB),
    ],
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
