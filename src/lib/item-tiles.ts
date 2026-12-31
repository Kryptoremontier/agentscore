/**
 * The list's items as the page and /stats use them (Etap 10b): the answer of lib/items-list.ts and
 * what is made of it — one tile per item, the two item groups of the list, the counts.
 * Browser-safe: no I/O. People are counted by the rule every agent uses (lib/agent-profile.ts
 * summarizeAttesters, lib/agent-tier.ts calculateAgentTier): people, never money.
 */

import { withPeopleFor, type AttestedEntry } from './attestation-reader'
import type { ItemKind } from './item-address'
import type { SeedGroup } from './seed-items'
import { summarizeAttesters, summarizeAgainst } from './agent-profile'
import { calculateAgentTier, type AgentTier } from './agent-tier'
import { statementTimes } from './statement-times'

/** One item as the list knows it. */
export interface ListedItem {
  /** The atom id derived from the address, whether or not the atom exists yet. */
  id: string
  /** `host/path`, the atom's own spelling when it has one. */
  address: string
  kind: ItemKind
  /** Its group on our seed list; null = not seeded (somebody trusted it by its address). */
  group: SeedGroup | null
  /** The atom exists. false = the first person who trusts it creates it. */
  atom: boolean
}

export interface ItemsRead {
  /** The seeds in the list's order, then the unseeded tool atoms people have spoken about. */
  items: ListedItem[]
  /** Atom id → attestation entries, only for the items that have any (the read covers every item). */
  attestations: Record<string, AttestedEntry[]>
}


/** One item with the people who trust it, as a list tile shows it. */
export interface ItemTile extends ListedItem {
  /** Everyone with live shares on one of its trust triples (the display count). */
  people: number
  /** Who counts: past the dust floor, there for 7 days (lib/agent-tier.ts). */
  counted: number
  /** Past the dust floor, younger than 7 days. */
  pending: number
  /** The trust contexts people named, in read order. */
  contexts: string[]
  /** The tier, by the rule every agent has (lib/agent-tier.ts): the people who count, nothing else. */
  tier: AgentTier
  /** Etap 11 — everyone with live shares against it (the display count of the other side). */
  against: number
  /** Etap 11 — of them, who counts, and who is past the dust floor and younger than 7 days. */
  againstCounted: number
  againstPending: number
  /** Etap 11 — Disputed by the tier rule (then `tier` is `unverified`). */
  disputed: boolean
  /** The wallet of the one person who has said anything about it, when that is one person and they are for it; null otherwise. */
  onlyPerson: string | null
  /** Etap 14c — the first and the newest statement still standing (either side), epoch ms; null = none. */
  firstSaidAt: number | null
  lastSaidAt: number | null
}

export function itemTilesOf(read: ItemsRead, now: number = Date.now()): ItemTile[] {
  return read.items.map((item) => {
    const entries = read.attestations[item.id] ?? read.attestations[item.id.toLowerCase()] ?? []
    const summary = summarizeAttesters(entries, now)
    const against = summarizeAgainst(entries, now)
    const tier = calculateAgentTier(summary, against)
    const times = statementTimes(entries)
    return {
      ...item, people: summary.length, counted: tier.attesters, pending: tier.attestersPending, contexts: withPeopleFor(entries).map((e) => e.domain.label), tier: tier.tier,
      against: against.length, againstCounted: tier.against, againstPending: tier.againstPending, disputed: tier.disputed,
      onlyPerson: summary.length === 1 && against.length === 0 && entries.every((e) => (e.bothSides?.length ?? 0) === 0) ? summary[0].wallet : null,
      firstSaidAt: times.first, lastSaidAt: times.last,
    }
  })
}

/**
 * The list's two item groups: the ones somebody has spoken about (most people first, then the
 * list's order), and the seeds nobody has spoken about yet, in the list's order. An unseeded item
 * with nobody left (everyone redeemed) is in neither: it stays reachable by its address.
 */
export function itemSections(tiles: readonly ItemTile[]): { spoken: ItemTile[]; quiet: ItemTile[] } {
  // Etap 11: somebody on either side has spoken. An item with people only against is never "nobody has spoken".
  const said = (t: ItemTile) => t.people > 0 || (t.against ?? 0) > 0
  const spoken = tiles.filter(said)
  const order = new Map(tiles.map((t, i) => [t.id, i]))
  spoken.sort((a, b) => b.people - a.people || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  return { spoken, quiet: tiles.filter((t) => !said(t) && t.group !== null) }
}

/**
 * The item tiles the list shows under its filters. Items have no origin tab and no backing level,
 * so either filter set to anything but "all" leaves agents only; a search narrows them by address.
 * `tiles` null = the items couldn't be read: nothing is shown, and nothing is called empty.
 */
export function listItemSections(
  tiles: readonly ItemTile[] | null | undefined,
  filters: { origin: string; quality: string; search: string },
): { spoken: ItemTile[]; quiet: ItemTile[] } {
  if (!tiles || filters.origin !== 'all' || filters.quality !== 'all') return { spoken: [], quiet: [] }
  const q = filters.search.trim().toLowerCase()
  return itemSections(q ? tiles.filter((t) => t.address.toLowerCase().includes(q)) : tiles)
}

/** /stats: the items we list besides the agents, and how many of them have a person who counts or will. */
export function itemCountsOf(tiles: readonly ItemTile[]): { items: number; itemsWithPeople: number; itemsEstablished: number; itemsVerified: number; itemsDisputed: number } {
  return {
    items: tiles.length,
    itemsWithPeople: tiles.filter((t) => t.counted + t.pending > 0).length,
    itemsEstablished: tiles.filter((t) => t.tier === 'trusted').length,
    itemsVerified: tiles.filter((t) => t.tier === 'verified').length,
    itemsDisputed: tiles.filter((t) => t.disputed).length,
  }
}
