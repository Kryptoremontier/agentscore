/**
 * The North Star, readable (Etap 9, docs/STRATEGY_REVIEW_2026-11.md §10): the number of agents
 * that pass the default gate — Established or above — is `agentsEstablished + agentsVerified` in
 * `GET /api/v1/stats` and MCP `platform_stats`.
 *
 * Nothing new is computed: the tier is `agentTierOf(entries)` (both sides, lib/agent-profile.ts) over the
 * attestations the /agents list already reads for both corpora (lib/agents-page-data.ts, the
 * shared complete-reads cache) — the same reader and the same rule as every card. Only listed
 * agents count: trusting an atom that is not a listed agent moves nothing here.
 *
 * Etap 10b adds `items` and `itemsWithPeople`: the size of the list (the listed agents, the seed
 * list, the tool atoms people trust by address) and how much of it has a person who counts or will.
 * The two tier fields keep their meaning: listed agents only. A tool joins them when the gate
 * takes an address (Etap 13).
 *
 * Every part has its own status. A part that couldn't be read is null with `parts.<part>:
 * 'failed'` — never 0 (REPO_MAP §7 rule 5). A list that stopped at a cap is not a count either.
 */

import { getPlatformStats, type StatsPartStatus } from './api-data'
import { getAgentsPageData, loadItems } from './agents-page-data'
import { agentsPageView, type AgentsPagePayload } from './agents-page-types'
import { agentTierOf, summarizeAgainst } from './agent-profile'
import type { AgentTierResult } from './agent-tier'
import type { AttestedEntry } from './attestation-reader'
import { itemCountsOf, itemTilesOf, type ItemsRead } from './item-tiles'
import { fetchTrustEvents7d } from './trust-events'
import { readGateCalls7d } from './gate-calls'
import { recordLiveRead, unknownOnFailure } from './server-cache'

/**
 * /stats never waited on the ERC-8004 cohort before this etap, and must not start to: with no
 * cached list the tier counts wait this long at most, then answer unread (null, `parts.tiers:
 * 'failed'`, no-store) while the read goes on and fills the cache for the next call.
 */
export const TIERS_READ_CAP_MS = 6_000

function within<T>(read: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([
    read,
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms) }),
  ]).finally(() => { if (timer) clearTimeout(timer) })
}

export interface TierCounts {
  /** Exactly Established (`trusted`). */
  established: number
  verified: number
}

/** Every listed agent's attestation entries, by id; null when a read they need failed or stopped at a cap. */
function listedAgentEntries(payload: AgentsPagePayload | null): Map<string, readonly AttestedEntry[]> | null {
  if (!payload) return null
  const view = agentsPageView(payload)
  if (view.agentScore.status !== 'ok' || view.cohort.status !== 'ok') return null
  if (view.agentScore.truncated !== false || view.cohort.truncated !== false) return null
  // Both attestation reads, not just one of them: an unread half is unknown, not "nobody".
  if (payload.agentScore.status !== 'ok' || !payload.agentScore.value.attestations) return null
  if (payload.cohortAttestations.status !== 'ok' || !view.attestations) return null
  const ids = new Set([...view.agentScore.rows.map((r) => r.term_id), ...view.cohort.agents.map((c) => c.termId)])
  const out = new Map<string, readonly AttestedEntry[]>()
  for (const id of ids) out.set(id, view.attestations.get(id) ?? [])
  return out
}

/** Every listed agent's tier result, by id; null when a read it needs failed or stopped at a cap. */
function listedAgentTiers(payload: AgentsPagePayload | null): Map<string, AgentTierResult> | null {
  const entries = listedAgentEntries(payload)
  if (!entries) return null
  const out = new Map<string, AgentTierResult>()
  for (const [id, list] of entries) out.set(id, agentTierOf([...list]))
  return out
}

/** Listed agents per tier; null when a read the count needs failed or stopped at a cap. */
export function tierCountsOf(payload: AgentsPagePayload | null): TierCounts | null {
  const tiers = listedAgentTiers(payload)
  if (!tiers) return null
  const counts: TierCounts = { established: 0, verified: 0 }
  for (const { tier } of tiers.values()) {
    if (tier === 'trusted') counts.established++
    else if (tier === 'verified') counts.verified++
  }
  return counts
}

export interface ItemCounts {
  /** Everything the list holds: the listed agents, the seed list, the tool atoms people trust. */
  items: number
  /** How many of them have at least one person who counts, or will once their position is 7 days old. */
  itemsWithPeople: number
  /** Etap 13 — how many of them are exactly Established (`trusted`): agents and tools, one rule. */
  itemsEstablished: number
  /** How many of them are Verified. What passes the default gate = itemsEstablished + itemsVerified. */
  itemsVerified: number
  /** Etap 11 — how many of them are Disputed by the tier rule (never Established or Verified). */
  itemsDisputed: number
  /**
   * Etap 11 — distinct people with a live position against anything on the list: everyone live, as
   * `attesters` counts the other side, whether or not they count yet. One person against three items is one.
   */
  peopleAgainst: number
}

/**
 * Etap 10b — the list's size and how much of it people have spoken about. An agent and a tool are
 * counted by one rule (calculateAgentTier of summarizeAttesters): a person past the dust floor,
 * counted or still waiting out the 7 days. An atom that is both an agent and a tool is one item.
 * null when the agents' reads or the items' read failed: half a list is not a count.
 */
export function itemCountsWithAgents(payload: AgentsPagePayload | null, items: ItemsRead | null, now: number = Date.now()): ItemCounts | null {
  const agentEntries = listedAgentEntries(payload)
  if (!agentEntries || !items) return null
  const agents = new Map<string, AgentTierResult>()
  for (const [id, list] of agentEntries) agents.set(id, agentTierOf([...list], now))
  const tools = itemTilesOf(items, now).filter((t) => !agents.has(t.id))
  const ofTools = itemCountsOf(tools)
  const ofAgents = [...agents.values()]
  // People, not positions: a wallet against two items, or against an atom that is an agent and a tool, is one.
  const against = new Set<string>()
  const read = (entries: readonly AttestedEntry[]) => {
    for (const person of summarizeAgainst(entries, now)) against.add(person.wallet.toLowerCase())
  }
  for (const list of agentEntries.values()) read(list)
  for (const tool of tools) read(items.attestations[tool.id] ?? items.attestations[tool.id.toLowerCase()] ?? [])
  return {
    items: agents.size + ofTools.items,
    itemsWithPeople: ofAgents.filter((t) => t.attesters + t.attestersPending > 0).length + ofTools.itemsWithPeople,
    itemsEstablished: ofAgents.filter((t) => t.tier === 'trusted').length + ofTools.itemsEstablished,
    itemsVerified: ofAgents.filter((t) => t.tier === 'verified').length + ofTools.itemsVerified,
    itemsDisputed: ofAgents.filter((t) => t.disputed).length + ofTools.itemsDisputed,
    peopleAgainst: against.size,
  }
}

export type GateCallsPartStatus = StatsPartStatus | 'unavailable'

/** /api/v1/stats and MCP platform_stats: the platform stats as before, plus the North Star fields. */
export async function getStatsWithNorthStar() {
  const [stats, page, items, trustEvents7d, gateCalls] = await Promise.all([
    getPlatformStats(),
    within(getAgentsPageData().catch(() => null), TIERS_READ_CAP_MS), // each of its parts settles (and records itself) on its own
    // The list's items (Etap 10b), under the same cap: unread → the two counts are null, never 0.
    within(unknownOnFailure('items', loadItems()), TIERS_READ_CAP_MS),
    unknownOnFailure('trust-events-7d', fetchTrustEvents7d()),
    readGateCalls7d(),
  ])
  const tiers = tierCountsOf(page)
  if (!page) recordLiveRead('agent-tiers', false) // not read in time: the answer is incomplete, never cached
  const itemCounts = itemCountsWithAgents(page, items)
  if (!itemCounts) recordLiveRead('item-counts', false) // unread, or not in time: never cached as an answer
  const status = (read: boolean): StatsPartStatus => (read ? 'ok' : 'failed')
  // Etap 12: `mostTrusted` goes after everything that was there (additions keep the old key order).
  const { mostTrusted, ...platform } = stats
  return {
    ...platform,
    /** Agents whose tier is Established (`trusted`) — the tier rule's own answer; null = unread. */
    agentsEstablished: tiers ? tiers.established : null,
    /** Agents whose tier is Verified. North Star = agentsEstablished + agentsVerified. */
    agentsVerified: tiers ? tiers.verified : null,
    /** Times someone began to trust an agent for a trust context in the last 7 days (live positions only). */
    trustEvents7d,
    /** Outside calls to the trust gate (REST + MCP) over the last 7 UTC days; null = not counted or unread. */
    gateCalls7d: gateCalls.status === 'ok' ? gateCalls.value : null,
    /**
     * Etap 10b — everything the list holds: the listed agents, the seed list (lib/seed-items.ts)
     * and the tool atoms people trust by their address. null = unread.
     */
    items: itemCounts ? itemCounts.items : null,
    /** Of those, the ones with at least one person who counts or will after 7 days. null = unread. */
    itemsWithPeople: itemCounts ? itemCounts.itemsWithPeople : null,
    /**
     * Etap 13 — of `items` (agents and tools alike, one tier rule), how many are exactly
     * Established (`trusted`) and how many Verified: what the default gate lets through, now that
     * it takes an address. The tools alone = these minus `agentsEstablished` / `agentsVerified`,
     * which still count listed agents only. null = unread.
     */
    itemsEstablished: itemCounts ? itemCounts.itemsEstablished : null,
    itemsVerified: itemCounts ? itemCounts.itemsVerified : null,
    /**
     * Etap 11 — of `items`, how many are Disputed by the tier rule (at least 2 people against who
     * count, at least 0.05 tTRUST behind them, at least one in three of everyone who counts). A
     * Disputed item is in neither `itemsEstablished` nor `itemsVerified`. null = unread.
     */
    itemsDisputed: itemCounts ? itemCounts.itemsDisputed : null,
    /**
     * Distinct people with a live position against anything in `items` ("it didn't work for me"),
     * everyone live, counted or not. People, never an amount. null = unread.
     */
    peopleAgainst: itemCounts ? itemCounts.peopleAgainst : null,
    parts: {
      ...platform.parts,
      tiers: status(tiers !== null),
      trustEvents: status(trustEvents7d !== null),
      gateCalls: (gateCalls.status === 'ok' ? 'ok' : gateCalls.status) as GateCallsPartStatus,
      items: status(itemCounts !== null),
    },
    /**
     * Etap 12 (thesis §6 P4) — `{ id, name, peopleFor, peopleAgainst, tier }`: the listed agent the
     * most people who count trust, then the fewest against (the `/api/v1/agents` order). null =
     * nobody counts for any agent yet, or unread. Replaces `topAgent` (backing, deprecated) on every screen.
     */
    mostTrusted,
  }
}
