/**
 * "What we share": no line runs behind a tool it does not go to (a real phone screenshot, 2026-12-29:
 * the gold line from @0xintuition/protocol to agentscore passed behind react, which looked lit).
 */
import { describe, expect, it } from 'vitest'
import { OWN_DOTS_MAX, SHARED_DRAWN_MAX, placeShare, roughMeasure } from '../map-layout'
import { PIECES, curveRound, distanceTo, othersOf, passing, pointsOf, shareLines } from '../map-lines'

/** github.com/omni6nt/viewpoint and github.com/Kryptoremontier/agentscore, as the page read them on 2026-12-29. */
const SHARED = ['@0xintuition/protocol', 'framer-motion', 'viem', 'react', 'react-dom']
const OWN = [3, 18] as const
/** The picture's own widths on a 390 px phone and beside the panel at 1200 px, and the two whole. */
const WIDTHS = [358, 390, 832, 1200]

function linesOf(shared: readonly string[], ownA: number, ownB: number, w: number) {
  const p = placeShare('viewpoint', 'agentscore', shared, ownA, ownB, w, roughMeasure)
  const [a, b] = [Math.min(ownA, OWN_DOTS_MAX), Math.min(ownB, OWN_DOTS_MAX)]
  const only = [...shared.slice(0, SHARED_DRAWN_MAX).map(() => undefined), ...Array(a).fill('a'), ...Array(b).fill('b')] as Array<'a' | 'b' | undefined>
  return { p, only, lines: shareLines(p.centers, p.nodes, only, w, p.height) }
}
/** How much nearer than its radius a line comes to the nearest node that is not one of its ends (negative = it runs behind it). */
function nearest({ p, lines }: ReturnType<typeof linesOf>, l: (typeof lines)[number]): number {
  const at = pointsOf(p.centers[l.side === 'a' ? 0 : 1], p.nodes[l.node], l)
  return Math.min(...othersOf(l, p.centers, p.nodes).map((o) => Math.min(...at.slice(1).map((q, i) => distanceTo(o, at[i], q))) - o.r))
}

describe('a line does not run behind another tool', () => {
  it('viewpoint and agentscore: no line comes closer to a third node than its radius', () => {
    for (const w of WIDTHS) {
      const all = linesOf(SHARED, ...OWN, w)
      expect(all.lines).toHaveLength(2 * SHARED.length + 3 + OWN_DOTS_MAX)
      for (const l of all.lines) expect(nearest(all, l), `${w} px: ${l.side} to ${l.node}`).toBeGreaterThanOrEqual(0)
      expect(all.lines.every((l) => l.clear)).toBe(true)
    }
  })
  it('the usual curves did run behind one: the picture this is about', () => {
    const all = linesOf(SHARED, ...OWN, 358)
    const before = all.lines.map((l) => ({ ...l, along: 0.5, bend: all.only[l.node] ? 0.08 : l.side === 'a' ? 0.1 : -0.1 }))
    expect(before.some((l) => nearest(all, l) < 0)).toBe(true)
  })
  it('any two repos: a line that says it is clear is, and it stays in the picture', () => {
    const names = Array.from({ length: SHARED_DRAWN_MAX }, (_, i) => ['viem', 'react-dom', '@tanstack/react-query', 'next', 'class-variance-authority'][i % 5])
    const unclear: string[] = []
    let total = 0
    for (const w of [328, ...WIDTHS]) for (const n of [1, 2, 3, 5, 6, 9, 13, 18]) for (const [a, b] of [[0, 0], [3, 12], [7, 9]] as const) {
      const all = linesOf(names.slice(0, n), a, b, w)
      for (const l of all.lines) {
        total++
        const at = pointsOf(all.p.centers[l.side === 'a' ? 0 : 1], all.p.nodes[l.node], l)
        if (l.clear) {
          expect(nearest(all, l), `${w} px, ${n} shared, ${a}/${b}`).toBeGreaterThanOrEqual(0)
          for (const q of at) expect(q.x >= 0 && q.y >= 0 && q.x <= w && q.y <= all.p.height).toBe(true)
        } else unclear.push(`${w}/${n}/${a}-${b}:${l.side}${l.node}`)
      }
    }
    expect(unclear, `of ${total}`).toEqual([])
  }, 30_000)
  it('when nothing fits, the usual curve, and which of its pieces pass behind the other', () => {
    const [from, to, wall] = [{ x: 100, y: 20, r: 10 }, { x: 100, y: 380, r: 10 }, { x: 100, y: 200, r: 99 }]
    const usual = { along: 0.5, bend: 0.1 }
    const c = curveRound(from, to, [wall], 200, 400, usual)
    expect(c).toEqual({ ...usual, clear: false })
    const faint = passing(pointsOf(from, to, c), [wall])
    expect(faint).toHaveLength(PIECES)
    expect([faint[0], faint[PIECES / 2], faint[PIECES - 1]]).toEqual([false, true, false])
  })
})
