/**
 * The lines of "What we share" (Etap 16, run 2): one from each of the two things to every tool both run
 * on, and one to each of its own dots. Pure: the page's canvas and the link preview draw the same ones.
 *
 * A line must not run behind another tool: one that passes behind `react` makes it look lit and
 * connected (a real phone screenshot, 2026-12-29). So each curve is bent round every node that is not
 * one of its two ends, as little as it takes. Where no curve fits, the line is drawn fainter where it passes.
 */

import type { Center, Placed, Rect } from './map-layout'

export interface Round { x: number; y: number; r: number }
/** One curve from `from` to `to`: its control point stands `along` the way between them, `bend` of their distance to the side. */
export interface Curve { along: number; bend: number }
export interface ShareLine extends Curve {
  /** Which of the two things it comes from, and the node (its place in `nodes`) it goes to. */
  side: 'a' | 'b'
  node: number
  /** It keeps clear of every node but its two ends. */
  clear: boolean
}

/** A curve is looked at as this many straight pieces: on the longest line a piece is still nearly the curve itself. */
export const PIECES = 32
/** How far a line keeps from a node's edge: a lit node is drawn a little larger, and a node floats by a pixel or two. */
const ROOM = [6, 1] as const
const MAX_BEND = 1.1

export const controlOf = (from: Round, to: Round, c: Curve): { x: number; y: number } => ({
  x: from.x + (to.x - from.x) * c.along - (to.y - from.y) * c.bend,
  y: from.y + (to.y - from.y) * c.along + (to.x - from.x) * c.bend,
})
/** The curve as `PIECES` + 1 points. */
export function pointsOf(from: Round, to: Round, c: Curve): Array<{ x: number; y: number }> {
  const m = controlOf(from, to, c)
  return Array.from({ length: PIECES + 1 }, (_, i) => {
    const u = i / PIECES
    const v = 1 - u
    return { x: v * v * from.x + 2 * v * u * m.x + u * u * to.x, y: v * v * from.y + 2 * v * u * m.y + u * u * to.y }
  })
}
/** How far a point is from a straight piece. */
export function distanceTo(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  const u = long === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long))
  return Math.hypot(p.x - a.x - dx * u, p.y - a.y - dy * u)
}

/** Every curve that is tried, the straightest first. */
const TRIES: readonly Curve[] = [0.5, 0.35, 0.65, 0.2, 0.8]
  .flatMap((along) => Array.from({ length: Math.round((2 * MAX_BEND) / 0.04) + 1 }, (_, i) => ({ along, bend: -MAX_BEND + i * 0.04 })))
  .sort((a, b) => Math.abs(a.bend) + Math.abs(a.along - 0.5) * 0.6 - Math.abs(b.bend) - Math.abs(b.along - 0.5) * 0.6)

const XS = new Float64Array(PIECES + 1)
const YS = new Float64Array(PIECES + 1)

/** The curve from one to the other that keeps clear of `others`, of the names in `words` and inside the picture, bent by `most` at the most; `usual` when nothing stands in its way, or when nothing helps. */
export function curveRound(from: Round, to: Round, others: readonly Round[], width: number, height: number, usual: Curve, words: readonly Rect[] = [], most = MAX_BEND): Curve & { clear: boolean } {
  // Hundreds of curves can be tried while a finger waits: plain numbers, and the node that stood in the way last is looked at first.
  const near = [...others]
  const fits = (c: Curve, room: number): boolean => {
    const m = controlOf(from, to, c)
    for (let i = 0; i <= PIECES; i++) {
      const u = i / PIECES
      const v = 1 - u
      const x = (XS[i] = v * v * from.x + 2 * v * u * m.x + u * u * to.x)
      const y = (YS[i] = v * v * from.y + 2 * v * u * m.y + u * u * to.y)
      if (x < 2 || y < 2 || x > width - 2 || y > height - 2) return false
      for (const n of words) if (x > n.x0 - 1 && x < n.x1 + 1 && y > n.y0 - 1 && y < n.y1 + 1) return false
    }
    for (let k = 0; k < near.length; k++) {
      const o = near[k]
      const far = (o.r + room) ** 2
      for (let i = 0; i < PIECES; i++) {
        const [dx, dy, px, py] = [XS[i + 1] - XS[i], YS[i + 1] - YS[i], o.x - XS[i], o.y - YS[i]]
        const long = dx * dx + dy * dy
        const w = long === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / long))
        if ((px - dx * w) ** 2 + (py - dy * w) ** 2 >= far) continue
        near.splice(k, 1)
        near.unshift(o)
        return false
      }
    }
    return true
  }
  for (const room of ROOM) {
    if (fits(usual, room)) return { ...usual, clear: true }
    const found = TRIES.find((c) => Math.abs(c.bend) <= most && fits(c, room))
    if (found) return { ...found, clear: true }
  }
  return { ...usual, clear: false }
}

/** Which pieces of a curve pass behind a node that is not one of its ends: they are drawn fainter. */
export function passing(at: ReadonlyArray<{ x: number; y: number }>, others: readonly Round[]): boolean[] {
  return at.slice(1).map((b, i) => others.some((o) => distanceTo(o, at[i], b) < o.r + 4))
}

/** What a line must not run behind: every node and the two things in the middle, but its own two ends. */
export const othersOf = (line: Pick<ShareLine, 'side' | 'node'>, centers: readonly [Round, Round], nodes: readonly Round[]): Round[] =>
  [centers[line.side === 'a' ? 1 : 0], ...nodes.filter((_, i) => i !== line.node)]

/**
 * "Yours" (Etap 18): the lines from the middle to every tool round it, each bent round the other tools and
 * round every name but its own two ends'. Where its own name lies in the way, the line stops at its edge
 * (the scene rubs out what lies under a name).
 */
export function roundLines(center: Round, nodes: readonly Round[], words: readonly Rect[], width: number, height: number): ShareLine[] {
  return nodes.map((n, node): ShareLine => ({
    side: 'a', node,
    ...curveRound(center, n, nodes.filter((_, i) => i !== node), width, height, { along: 0.5, bend: 0.06 }, words.filter((_, i) => i !== node), 0.5),
  }))
}

/**
 * Does the straight short line between two of a family keep clear of every other tool and every name but its two
 * ends'? A big family has pairs that do not stand side by side: a line across the others would say more about them
 * than about its own two, so the page leaves it out (the panel still says "Goes with …").
 */
export function keepsClear(from: Round, to: Round, others: readonly Round[], words: readonly Rect[]): boolean {
  if (others.some((o) => distanceTo(o, from, to) < o.r + 1)) return false
  return Array.from({ length: PIECES + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / PIECES, y: from.y + ((to.y - from.y) * i) / PIECES }))
    .every((p) => words.every((n) => p.x < n.x0 || p.x > n.x1 || p.y < n.y0 || p.y > n.y1))
}

/** Every line of the picture. `only`: whose dot a node is; none = both run on it. */
export function shareLines(centers: readonly [Center | Round, Center | Round], nodes: ReadonlyArray<Placed | Round>, only: ReadonlyArray<'a' | 'b' | undefined>, width: number, height: number): ShareLine[] {
  return nodes.flatMap((n, node) => (['a', 'b'] as const).filter((side) => !only[node] || only[node] === side).map((side): ShareLine => {
    const from = centers[side === 'a' ? 0 : 1]
    const usual: Curve = { along: 0.5, bend: only[node] ? 0.08 : side === 'a' ? 0.1 : -0.1 }
    return { side, node, ...curveRound(from, n, othersOf({ side, node }, centers, nodes), width, height, usual) }
  }))
}
