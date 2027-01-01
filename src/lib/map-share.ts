/**
 * What two repos share (Etap 16, run 2). Pure and browser-safe: two lists of tools in, the ones both
 * run on and each side's own out. The comparison is made over everything that was read on each side,
 * never over what the picture has room for. Nobody is counted here.
 */

import type { MapAnswer } from './map-address'
import { OWN_DOTS_MAX, SHARED_DRAWN_MAX } from './map-layout'
import type { MapTool } from './map-tools'

export { OWN_DOTS_MAX, SHARED_DRAWN_MAX }

/** One side of a comparison: the thing itself and every tool read for it. */
export interface ShareSide { center: MapTool; tools: MapTool[] }

/**
 * Can this answer be one side? A repo or a package can: what it runs on is read. A repo with none
 * of the files is a side with no tools. Anything else (a server, a website, a person, a failed read)
 * is not, and the page says which.
 */
export function sideOf(answer: MapAnswer | { status: 'busy' } | null): ShareSide | null {
  if (!answer) return null
  if (answer.status === 'repo' || answer.status === 'package') return { center: answer.center, tools: answer.tools }
  if (answer.status === 'no-files') return { center: answer.center, tools: [] }
  return null
}

export interface Shared {
  /** Both run on these, in the first side's order. */
  shared: MapTool[]
  /** Only the first side's, and only the second's. */
  a: MapTool[]
  b: MapTool[]
}

const keysOf = (t: Pick<MapTool, 'id' | 'address'>) => [t.id.toLowerCase(), t.address.toLowerCase()]

/** One tool is one atom: two spellings of an address are the same tool here as everywhere. Neither side's own middle is a tool of the other's picture. */
export function sharedOf(a: ShareSide, b: ShareSide): Shared {
  const middles = new Set([...keysOf(a.center), ...keysOf(b.center)])
  const kept = (tools: readonly MapTool[]) => tools.filter((t) => !keysOf(t).some((k) => middles.has(k)))
  const [ta, tb] = [kept(a.tools), kept(b.tools)]
  const inB = new Set(tb.flatMap(keysOf))
  const inA = new Set(ta.flatMap(keysOf))
  return {
    shared: ta.filter((t) => keysOf(t).some((k) => inB.has(k))),
    a: ta.filter((t) => !keysOf(t).some((k) => inB.has(k))),
    b: tb.filter((t) => !keysOf(t).some((k) => inA.has(k))),
  }
}

/**
 * Which side names a version of a shared tool, and what it names: the first side's word goes first. The registries
 * were asked about the latest version, so the panel says who asks for another one (Etap 20 A).
 */
export function askedBy(tool: MapTool, a: ShareSide, b: ShareSide): { side: ShareSide; versions: Record<string, string> } | null {
  for (const side of [a, b]) {
    const versions = side.tools.find((t) => keysOf(t).some((k) => keysOf(tool).includes(k)))?.versions
    if (versions) return { side, versions }
  }
  return null
}

/** The same thing on both sides: there is nothing to compare. */
export const sameSide = (a: Pick<MapTool, 'id' | 'address'>, b: Pick<MapTool, 'id' | 'address'>): boolean => keysOf(a).some((k) => keysOf(b).includes(k))

/** What the picture shows of a comparison: at most 18 shared tools (fewer on a phone) and 12 dots a side. The lists have all. */
export function drawnShare(s: Shared, most: number = SHARED_DRAWN_MAX): Shared {
  return { shared: s.shared.slice(0, Math.min(most, SHARED_DRAWN_MAX)), a: s.a.slice(0, OWN_DOTS_MAX), b: s.b.slice(0, OWN_DOTS_MAX) }
}
