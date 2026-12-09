/**
 * The headline: people per side, per context (Etap 12, thesis §6 P4 "One headline").
 *
 * Wherever AgentScore returns one number about an item, it is people: how many trust it, how many
 * are against it. Capital on an item's own vault is *backing*: kept in the API under its existing
 * field names (`trustScore`, `qualityScore`, `objectScore`, `agentScore`), with `score.kind:
 * "backing"`, never a headline, never the default ranking key, never an input to the tier or the gate.
 *
 * Nothing new is counted here: the numbers are the tier rule's own (`agentTierOf`, lib/agent-profile.ts)
 * — a person counts past the dust floor after 7 days, one wallet one side, on any curve.
 * Pure, no I/O.
 */

import type { AgentTier, AgentTierResult } from './agent-tier'

/** People on each side. */
export interface PeoplePerSide {
  /** "It worked for me": distinct people who trust it. */
  for: number
  /** "It didn't work for me": distinct people against it. */
  against: number
}

/** The two headline fields on every agent and item object (REST, MCP). null = the attestation read failed. */
export interface PeopleFields {
  /** People who count (past the dust floor, there for 7 days), per side. */
  people: PeoplePerSide | null
  /** People who are there and do not count yet (younger than 7 days), per side. */
  peoplePending: PeoplePerSide | null
}

/** The headline fields from the tier rule's own result; null tier (unread) → both null, never 0. */
export function peopleFieldsOf(tier: Pick<AgentTierResult, 'attesters' | 'against' | 'attestersPending' | 'againstPending'> | null): PeopleFields {
  if (!tier) return { people: null, peoplePending: null }
  return {
    people: { for: tier.attesters, against: tier.against },
    peoplePending: { for: tier.attestersPending, against: tier.againstPending },
  }
}

/**
 * The people order (plan §6): people for, most first; then people against, fewest first. Ties: the
 * people still waiting out their 7 days (for, most first; against, fewest first); then the caller's
 * own order (the sort is stable). An unread item (null) goes after every read one: unknown is
 * never ranked as "nobody". Money is never a key here.
 */
export function compareByPeople(a: PeopleFields, b: PeopleFields): number {
  if (!a.people || !b.people) return (a.people ? 0 : 1) - (b.people ? 0 : 1)
  return (b.people.for - a.people.for)
    || (a.people.against - b.people.against)
    || ((b.peoplePending?.for ?? 0) - (a.peoplePending?.for ?? 0))
    || ((a.peoplePending?.against ?? 0) - (b.peoplePending?.against ?? 0))
}

/** A copy of `rows` in the people order. */
export function sortByPeople<T extends PeopleFields>(rows: readonly T[]): T[] {
  return [...rows].sort(compareByPeople)
}

/** `/api/v1/stats` → `mostTrusted`: chosen by people. */
export interface MostTrusted {
  id: string
  name: string
  peopleFor: number
  peopleAgainst: number
  tier: AgentTier | null
}

/**
 * The first in the people order with at least one person who counts for it; null when nobody
 * counts for anything (nobody has spoken, or nobody who spoke counts yet). The same order as
 * `/api/v1/agents`, so it is that list's first entry whenever that entry has anybody for it.
 */
export function mostTrustedOf<T extends PeopleFields & { id: string; name: string; trustTier: AgentTier | null }>(rows: readonly T[]): MostTrusted | null {
  const top = sortByPeople(rows).find((r) => (r.people?.for ?? 0) > 0)
  if (!top || !top.people) return null
  return { id: top.id, name: top.name, peopleFor: top.people.for, peopleAgainst: top.people.against, tier: top.trustTier }
}

/** The one sentence (plan §6): /docs, llms.txt, SKILL.md, the README and CLAUDE.md carry it word for word (a test reads them). */
export const SCORE_IS_PEOPLE = 'The score is people: how many trust it, how many are against it, and for what.'
