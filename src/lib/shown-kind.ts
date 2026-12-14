/**
 * Agent, tool or skill: what the screen calls a thing (Etap 14). "Item" stays an internal word.
 *
 * The kind comes from the existing detection (Etap 10b): a registry agent is an agent; an address
 * on our seed list takes its group's kind (coding agents are agents, the skills group is skills);
 * an address ARP's skill form names (`github.com/<owner>/<repo>?skill=<name>`) is a skill. An address
 * whose kind cannot be told is a tool. Pure.
 */

import type { ItemKind } from './item-address'
import type { SeedGroup } from './seed-items'

export type ShownKind = 'agent' | 'tool' | 'skill'

export const SHOWN_KINDS: readonly ShownKind[] = ['agent', 'tool', 'skill']

/** The kind of a thing named by its address. */
export function kindOfItem(item: { kind: ItemKind; group?: SeedGroup | null }): ShownKind {
  if (item.group === 'coding-agents') return 'agent'
  if (item.group === 'skills' || item.kind === 'github-skill') return 'skill'
  return 'tool'
}

/** The list's kind filter, from `?kind=`: agent, tool or skill; anything else is all. */
export type KindFilter = ShownKind | 'all'

export function parseKindFilter(raw: string | null | undefined): KindFilter {
  const v = (raw ?? '').trim().toLowerCase()
  if (v === 'agent' || v === 'agents') return 'agent'
  if (v === 'tool' || v === 'tools') return 'tool'
  if (v === 'skill' || v === 'skills') return 'skill'
  return 'all'
}

export const KIND_FILTERS: readonly KindFilter[] = ['all', 'agent', 'tool', 'skill']

/** The tiles a kind filter keeps (all keeps every tile). */
export function tilesOfKind<T extends { kind: ItemKind; group?: SeedGroup | null }>(tiles: readonly T[], filter: KindFilter): T[] {
  return filter === 'all' ? [...tiles] : tiles.filter((t) => kindOfItem(t) === filter)
}

/** Registry agents (the AgentScore and ERC-8004 rows) are agents: shown under All and Agents only. */
export const registryRowsShown = (filter: KindFilter) => filter === 'all' || filter === 'agent'

/** The URL for a kind filter, from the current query: `kind` set, or removed at All; `open` dropped. */
export function kindFilterSearch(current: string, filter: KindFilter): string {
  const params = new URLSearchParams(current)
  params.delete('open')
  if (filter === 'all') params.delete('kind')
  else params.set('kind', filter)
  const out = params.toString()
  return out ? `?${out}` : ''
}
