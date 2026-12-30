/**
 * Families on the map (2026-12-30): tools that go together stand side by side with a short thin line
 * between them. Only by what npm says, never by what a name looks like. Two tools go together when
 *
 *  - one names the other in `dependencies` or `peerDependencies` of its latest version, or
 *  - both are packages of one npm scope (`@wagmi/*`).
 *
 * A tool that `HUB_FROM` or more of the drawn ones name (viem, react) is a base everything stands on:
 * it is in no family. The names come from the document the registry's facts already read
 * (lib/map-data.ts); a tool whose document was not read has no `needs`, so it is in no family by name.
 * It is only a place in the picture and a line: no count, tier, people or order reads it. Pure.
 */

import { scopeOf } from './map-first'
import type { MapTool } from './map-tools'

/** Named by this many of the drawn tools, a tool makes no family. */
export const HUB_FROM = 3

/** `members`: as they are placed, the one with the most lines first. `lines`: pairs of ids, each drawn once. */
export interface Family { members: string[]; lines: Array<[string, string]> }
type Related = Pick<MapTool, 'id' | 'address' | 'via' | 'needs'>

/** The npm pages a tool is known by: its own address, or the packages that belong to it. */
export const npmPagesOf = (t: Pick<MapTool, 'address' | 'via'>): string[] =>
  [t.address, ...(t.via ?? [])].map((a) => a.toLowerCase()).filter((a) => a.startsWith('npmjs.com/package/'))

/** Every pair that goes together, by its places in `tools`. A hub is in none. */
function pairsOf(tools: readonly Related[]): { named: Array<[number, number]>; scoped: Array<[number, number]> } {
  const pages = tools.map(npmPagesOf)
  const names = (i: number, j: number) => i !== j && !!tools[i].needs?.some((n) => pages[j].includes(n))
  const hub = tools.map((_, j) => tools.filter((_, i) => names(i, j)).length >= HUB_FROM)
  const scopes = pages.map((p) => p.map(scopeOf).filter((s): s is string => s !== null))
  const named: Array<[number, number]> = []
  const scoped: Array<[number, number]> = []
  for (let i = 0; i < tools.length; i++) for (let j = i + 1; j < tools.length; j++) {
    if (hub[i] || hub[j]) continue
    if (names(i, j) || names(j, i)) named.push([i, j])
    else if (scopes[i].some((s) => scopes[j].includes(s))) scoped.push([i, j])
  }
  return { named, scoped }
}

/** The families among the drawn tools, in the order their first member is drawn. */
export function familiesOf(tools: readonly Related[]): Family[] {
  const { named, scoped } = pairsOf(tools)
  const root = tools.map((_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  const lines: Array<[number, number]> = []
  // A scope of five is five in a row, not ten lines: a line only joins what is not joined yet.
  for (const [pairs, always] of [[named, true], [scoped, false]] as const) for (const [i, j] of pairs) {
    const [a, b] = [find(i), find(j)]
    if (a === b && !always) continue
    root[Math.max(a, b)] = Math.min(a, b)
    lines.push([i, j])
  }
  const touching = (i: number) => lines.filter(([a, b]) => a === i || b === i)
  const heads = [...new Set(lines.map(([i]) => find(i)))].sort((a, b) => a - b)
  return heads.map((head) => {
    const all = tools.map((_, i) => i).filter((i) => find(i) === head)
    // From the one with the most lines outwards: what a line joins is placed close together.
    const members = [all.reduce((best, i) => (touching(i).length > touching(best).length ? i : best))]
    for (let k = 0; k < members.length; k++) for (const [a, b] of touching(members[k])) {
      const next = a === members[k] ? b : a
      if (!members.includes(next)) members.push(next)
    }
    return { members: members.map((i) => tools[i].id), lines: lines.filter(([i]) => find(i) === head).map(([i, j]) => [tools[i].id, tools[j].id]) }
  })
}

/** What a drawn tool goes with, in the order they are drawn: the panel's "Goes with chart.js (npm)." */
export function goesWith<T extends Related>(tool: Pick<MapTool, 'id'>, drawn: readonly T[]): T[] {
  const { named, scoped } = pairsOf(drawn)
  const at = drawn.findIndex((t) => t.id === tool.id)
  const ends = new Set([...named, ...scoped].flatMap(([i, j]) => (i === at ? [j] : j === at ? [i] : [])))
  return drawn.filter((_, i) => ends.has(i))
}

/** The families as places in the picture's tools: what the layout is given (lib/map-layout.ts). */
export const familyPlaces = (data: { tools: ReadonlyArray<{ id: string }>; families?: readonly Family[] }): number[][] =>
  (data.families ?? []).map((f) => f.members.map((id) => data.tools.findIndex((t) => t.id === id)).filter((i) => i >= 0)).filter((f) => f.length > 1)
