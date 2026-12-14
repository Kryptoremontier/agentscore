/**
 * The search (⌘K), Etap 12h: what it lists, from the /agents list's own answer (`agentsPageView` over
 * `GET /api/v1/agents/page`). The same rows as the list, so the same hidden rule: the junk filter and the fold
 * (lib/agent-junk-filter.ts, already applied to the corpus), the ERC-8004 cohort and the items (seed list and
 * the tool atoms people trust). Browser-safe: no I/O.
 *
 *  - An empty query lists "People have spoken": every agent and item with at least one person, counted or
 *    pending, on either side, in the people order (`compareByPeople`). Fewer than 3: "Tools people use" from
 *    the seed list follows. No backing anywhere.
 *  - A typed query matches a name or an address, people first.
 *  - "by" is the registrant: the wallet whose position on the agent's own vault was opened with the atom
 *    (FeeProxy creates the atom and deposits for the registrant in one transaction; CLAUDE.md, GraphQL quirks).
 *    Never `creator_id`, which is the FeeProxy for every atom we write. Not readable → no "by" at all.
 *
 * The skill and claim rows of a typed query (read in the browser) go through `visibleSkills` / `visibleClaims`:
 * the skill junk filter and the fold, and no claim about a hidden atom.
 */

import type { AgentsPageView } from './agents-page-types'
import type { AttestedEntry } from './attestation-reader'
import { summarizeAttesters, summarizeAgainst, bothSidesOf } from './agent-profile'
import { calculateAgentTier } from './agent-tier'
import { compareByPeople, peopleFieldsOf, type PeopleFields } from './people-headline'
import { agentNameFromLabel } from './agent-card'
import { classifyAgentJunk } from './agent-junk-filter'
import { classifyJunk } from './skill-junk-filter'
import { foldDuplicateAtoms } from './atom-fold'
import type { SearchPeople } from './search-people'
import { FEE_PROXY_ADDRESS } from './intuition'

/** The FeeProxy, `creator_id` of every atom written through it. */
export const FEE_PROXY_LC = FEE_PROXY_ADDRESS.toLowerCase()

/** Rows in a section; the seed tools added under a short "People have spoken". */
export const SEARCH_ROWS_MAX = 8
/** Fewer people-spoken rows than this, and "Tools people use" follows them. */
export const SEARCH_SPOKEN_MIN = 3

export interface SearchRegistrant {
  wallet: string
  label: string | null
}

export interface SearchEntry {
  id: string
  kind: 'agent' | 'tool'
  name: string
  /** A tool's address (`host/path`); null for an agent. */
  address: string | null
  /** Where the row opens. */
  href: string
  /** The People block's display counts; null = who has spoken was not read (no line is drawn). */
  people: SearchPeople | null
  /** The people order's keys (who counts, who is pending), from the tier rule. */
  rank: PeopleFields
  /** At least one person, counted or pending, on either side. */
  spoken: boolean
  /** A tool on our seed list. */
  seed: boolean
  /** Who registered it; null = not known (no "by" is drawn). */
  registrant: SearchRegistrant | null
}

interface PositionLike {
  term_id?: string | null
  account_id?: string | null
  created_at?: string | null
  account?: { label: string | null } | null
}

/**
 * The registrant of an atom: the position on its own vault opened in the atom's own transaction (the same
 * `created_at`), as the Agent Card's owner rule reads it (components/agents/agent-owner.ts). Never the
 * FeeProxy. Positions not read, the atom's time unknown, or no such position: null.
 */
export function registrantOf(
  atomId: string,
  atomCreatedAt: string | null | undefined,
  positions: readonly PositionLike[] | null | undefined,
): SearchRegistrant | null {
  const born = atomCreatedAt ? Date.parse(atomCreatedAt) : NaN
  if (!Number.isFinite(born) || !positions) return null
  const id = atomId.toLowerCase()
  const hit = positions.find((p) =>
    p.term_id?.toLowerCase() === id
    && !!p.account_id && p.account_id.toLowerCase() !== FEE_PROXY_LC
    && !!p.created_at && Date.parse(p.created_at) === born)
  return hit?.account_id ? { wallet: hit.account_id, label: hit.account?.label ?? null } : null
}

function peopleOf(entries: readonly AttestedEntry[] | undefined, now: number): Pick<SearchEntry, 'people' | 'rank' | 'spoken'> {
  if (!entries) return { people: null, rank: { people: null, peoplePending: null }, spoken: false }
  const forSide = summarizeAttesters(entries, now)
  const against = summarizeAgainst(entries, now)
  const tier = calculateAgentTier(forSide, against)
  return {
    people: { for: forSide.length, against: against.length, bothSides: bothSidesOf(entries).length },
    rank: peopleFieldsOf(tier),
    spoken: tier.attesters + tier.attestersPending + tier.against + tier.againstPending > 0,
  }
}

/** Every row the /agents list shows, as the search lists it: agents, then the registry's, then the items. */
export function searchEntriesOf(view: AgentsPageView, now: number = Date.now()): SearchEntry[] {
  const out: SearchEntry[] = []
  const att = view.attestations
  const seen = new Set<string>()
  const push = (e: SearchEntry) => { if (!seen.has(e.id.toLowerCase())) { seen.add(e.id.toLowerCase()); out.push(e) } }
  if (view.agentScore.status === 'ok') {
    for (const r of view.agentScore.rows) {
      push({
        id: r.term_id, kind: 'agent', name: agentNameFromLabel(r.label), address: null, href: `/agents?open=${r.term_id}`,
        ...peopleOf(att ? att.get(r.term_id) : undefined, now), seed: false,
        registrant: registrantOf(r.term_id, r.created_at, r.__vaultPositions ?? null),
      })
    }
  }
  if (view.cohort.status === 'ok') {
    for (const c of view.cohort.agents) {
      // An ERC-8004 agent is registered on its own chain: the list holds no registrant for it.
      push({
        id: c.termId, kind: 'agent', name: agentNameFromLabel(c.label), address: null, href: `/agents?open=${c.termId}`,
        ...peopleOf(att ? att.get(c.termId) : undefined, now), seed: false, registrant: null,
      })
    }
  }
  for (const t of view.items ?? []) {
    push({
      id: t.id, kind: 'tool', name: t.address, address: t.address, href: `/check?q=${t.address}`,
      people: { for: t.people, against: t.against ?? 0, bothSides: 0 },
      rank: { people: { for: t.counted, against: t.againstCounted ?? 0 }, peoplePending: { for: t.pending, against: t.againstPending ?? 0 } },
      spoken: t.counted + t.pending + (t.againstCounted ?? 0) + (t.againstPending ?? 0) > 0,
      seed: t.group !== null, registrant: null,
    })
  }
  return out
}

export interface SearchSections {
  /** "People have spoken": at least one person, in the people order. */
  spoken: SearchEntry[]
  /** "Tools people use": seed tools nobody has spoken about, under a short first section. */
  tools: SearchEntry[]
  /** A typed query: the other matches (nobody has spoken), after the spoken ones. */
  others: SearchEntry[]
}

const byPeople = (a: SearchEntry, b: SearchEntry) => compareByPeople(a.rank, b.rank)

/** The empty query's list, or a typed query's matches. */
export function searchSections(entries: readonly SearchEntry[], query: string): SearchSections {
  const q = query.trim().toLowerCase()
  if (!q) {
    const spoken = entries.filter((e) => e.spoken).sort(byPeople).slice(0, SEARCH_ROWS_MAX)
    const tools = spoken.length < SEARCH_SPOKEN_MIN
      ? entries.filter((e) => e.kind === 'tool' && e.seed && !e.spoken).slice(0, SEARCH_ROWS_MAX - spoken.length)
      : []
    return { spoken, tools, others: [] }
  }
  const hits = entries.filter((e) => e.name.toLowerCase().includes(q) || (e.address ?? '').toLowerCase().includes(q))
  const spoken = hits.filter((e) => e.spoken).sort(byPeople).slice(0, SEARCH_ROWS_MAX)
  return { spoken, tools: [], others: hits.filter((e) => !e.spoken).slice(0, SEARCH_ROWS_MAX - spoken.length) }
}

/** A skill atom the list would hide: the skill junk filter (handles, predicate labels, vanity), a fixture id. */
function hiddenAtom(a: { term_id: string; label: string }): boolean {
  const label = a.label ?? ''
  const fixture = [label, agentNameFromLabel(label)].some((l) => {
    const reason = classifyAgentJunk({ termId: a.term_id, label: l })
    return reason === 'blocklisted_id' || reason === 'test_fixture'
  })
  const bare = label.replace(/^(Skill|Agent):\s*/i, '').replace(/^INTU:\s*/i, '').split(' - ')[0].trim()
  return fixture || classifyJunk(bare) !== null
}

/** Skill rows: no junk, and one row per duplicate label (the fold keeps its representative). */
export function visibleSkills<S extends { term_id: string; label: string }>(skills: readonly S[]): S[] {
  const kept = skills.filter((s) => !hiddenAtom(s))
  const reps = new Set([...foldDuplicateAtoms(kept.map((s) => ({ id: s.term_id, label: s.label }))).representatives.values()].map((r) => r.id))
  return kept.filter((s) => reps.has(s.term_id))
}

/** Claim rows: none whose subject or object is an atom the list hides. */
export function visibleClaims<C extends { subject: { term_id: string; label: string }; object: { term_id: string; label: string } }>(
  claims: readonly C[],
): C[] {
  return claims.filter((c) => !hiddenAtom(c.subject) && !hiddenAtom(c.object))
}
