/**
 * Etap 13 — what agents report about a tool (ARP), read as ARP's own document says to read it
 * (github.com/intuition-box/ARP docs/34_ARP_AS_A_SIGNAL_GENERATOR.md §1 and §6, query 1).
 *
 * A line on chain, each triple the subject of the next:
 *   T1 = (agent, uses, subject)
 *   T2 = (T1, in context of, domain)            optional
 *   T3 = (T2 or T1, has outcome, worked | failed)
 *   T4 = (T3, because, reason)                  only after failed; a closed list of reasons
 *
 * The words are plain strings, so anybody's triple with the same word has the same predicate id.
 * A reader keys on the structure, never on a predicate alone (their §1): here an outcome counts
 * only when it hangs from a `uses` edge (directly, or through one `in context of`), and a reason
 * only when its subject is such an outcome and its word is on the closed list.
 *
 * What we count: `worked` / `failed` = the distinct agents (T1 subjects) with a line of that
 * outcome about this subject that at least one wallet still holds a position on. An agent can be
 * on both sides. Writing the same thing twice (with and without a domain) adds nothing.
 *
 * This is a machine signal with its own block. It never enters the people count, the tier or any
 * gate decision (lib/gate-any-id.ts adds it after the decision; lib/trust-gate.ts never sees it).
 * A failed or capped read is `null` — never 0.
 */

import { fetchAllRows, gqlRequest, SERVER_ROW_CAP, type GqlRequest } from './gql-pager'
import { completeReadCache, currentFreshness, recordLiveRead, runWithReadLedger } from './server-cache'

/** Term ids, as ARP's document lists them (§1 "The term ids, read from the chain", read 2026-12-09). */
export const ARP_TERMS = {
  /** A pinned Thing; the same id on testnet 13579 and mainnet 1155. */
  uses: '0x5c0bde1cc696456c0268248c4656acdf9621fdb39e605bc99b0a83dc8ff6e800',
  /** Plain strings: the id follows from the word's bytes. */
  hasOutcome: '0xa72b54260675ac655230b9d16f853f913ba98cc87a5fbc0934f8e9c978cff264',
  because: '0xe188e93174034a79b15bd58449d42ae9e7f43e2523fdca5061e9cafdbb51702c',
  worked: '0x64efdf97dae63d10ff6cf895060dad30e81e0b1c07bd499467201f718540a459',
  failed: '0x8be29a343e243d85e41bced19b5f6f3aa8510cf61c3d42a4d9120f0750b0c625',
} as const

/** `in context of` is another atom on each chain (their §1): it is read by its label, never by a copied id. */
export const ARP_IN_CONTEXT_OF = 'in context of'

/** ARP's closed list of reasons after `failed` (their §2). A word that is not on it is not a reason of theirs. */
export const ARP_REASONS = [
  'missing-key', 'missing-program', 'missing-file', 'not-the-right-tool', 'no-delivery', 'timed-out', 'proof-only', 'payment-refused',
] as const
export type ArpReason = (typeof ARP_REASONS)[number]

/** Where a person reads what ARP is (ARP's README names this address). */
export const ARP_URL = 'https://arp.intuition.box'

/** The block on an item's card and in a gate answer. */
export interface ArpUsage {
  source: 'arp'
  /** Distinct agents with a held `worked` line about this subject. */
  worked: number
  /** Distinct agents with a held `failed` line about this subject. */
  failed: number
  /** The reason most agents gave for `failed`; null = none given (or nothing failed). */
  topReason: ArpReason | null
  /** ISO-8601: when the lines were read from the indexer. */
  readAt: string
}

/** One outcome line, walked back to its `uses` edge. Plain data: it is cached. */
export interface ArpLine {
  outcomeId: string
  outcome: 'worked' | 'failed'
  /** T1's object: the atom the agent says it used. */
  subjectId: string
  /** T1's subject: the agent's atom. */
  agentId: string
  /** Wallets holding a position on the outcome triple (lowercase). None = nobody stands behind the line. */
  holders: string[]
  /** Reasons hung on this outcome, from the closed list. */
  reasons: ArpReason[]
}

interface TripleRef {
  term_id?: string | null
  predicate_id?: string | null
  subject_id?: string | null
  object_id?: string | null
  predicate?: { label?: string | null } | null
  subject_term?: { triple?: TripleRef | null } | null
}

export interface ArpOutcomeRow extends TripleRef {
  positions?: Array<{ account_id?: string | null }> | null
}

export interface ArpBecauseRow {
  subject_id?: string | null
  object?: { label?: string | null } | null
}

const lower = (s: string | null | undefined) => (s ?? '').toLowerCase()

/** The `uses` edge an outcome hangs from: its subject triple, or that triple's subject through one `in context of`. */
function usesEdgeOf(outcome: TripleRef): TripleRef | null {
  const above = outcome.subject_term?.triple ?? null
  if (!above) return null
  if (lower(above.predicate_id) === ARP_TERMS.uses) return above
  if ((above.predicate?.label ?? '') !== ARP_IN_CONTEXT_OF) return null
  const t1 = above.subject_term?.triple ?? null
  return t1 && lower(t1.predicate_id) === ARP_TERMS.uses ? t1 : null
}

/** Rows → lines. Anything that does not have the line's shape is left out; nothing is guessed. */
export function arpLinesOf(outcomes: readonly ArpOutcomeRow[], because: readonly ArpBecauseRow[]): ArpLine[] {
  const reasonsBy = new Map<string, Set<ArpReason>>()
  for (const b of because) {
    const word = b.object?.label ?? ''
    if (!(ARP_REASONS as readonly string[]).includes(word)) continue
    const id = lower(b.subject_id)
    if (!reasonsBy.has(id)) reasonsBy.set(id, new Set())
    reasonsBy.get(id)!.add(word as ArpReason)
  }
  const lines: ArpLine[] = []
  for (const row of outcomes) {
    if (lower(row.predicate_id) !== ARP_TERMS.hasOutcome) continue
    const object = lower(row.object_id)
    const outcome = object === ARP_TERMS.worked ? 'worked' : object === ARP_TERMS.failed ? 'failed' : null
    const t1 = usesEdgeOf(row)
    const outcomeId = lower(row.term_id)
    if (!outcome || !t1 || !outcomeId || !t1.object_id || !t1.subject_id) continue
    lines.push({
      outcomeId, outcome, subjectId: lower(t1.object_id), agentId: lower(t1.subject_id),
      holders: [...new Set((row.positions ?? []).map((p) => lower(p.account_id)).filter(Boolean))].sort(),
      reasons: outcome === 'failed' ? [...(reasonsBy.get(outcomeId) ?? [])].sort() : [],
    })
  }
  return lines
}

/** The block for one subject (its atom id, or several ids of the same thing). Pure. */
export function arpUsageOf(lines: readonly ArpLine[], subjectIds: string | readonly string[], readAt: string): ArpUsage {
  const ids = new Set((typeof subjectIds === 'string' ? [subjectIds] : subjectIds).map(lower))
  const worked = new Set<string>()
  const failed = new Set<string>()
  const reasonAgents = new Map<ArpReason, Set<string>>()
  for (const line of lines) {
    if (!ids.has(line.subjectId) || line.holders.length === 0) continue
    ;(line.outcome === 'worked' ? worked : failed).add(line.agentId)
    for (const r of line.reasons) {
      if (!reasonAgents.has(r)) reasonAgents.set(r, new Set())
      reasonAgents.get(r)!.add(line.agentId)
    }
  }
  // Most agents first; a tie goes to the word that sorts first, so the answer never flips between reads.
  const top = [...reasonAgents.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0]
  return { source: 'arp', worked: worked.size, failed: failed.size, topReason: top ? top[0] : null, readAt }
}

/** Our own ceiling on outcome lines read (17 on testnet, 2026-12-09). Reaching it fails the read: a capped count is not a count. */
export const ARP_LINES_MAX = 5000

const OUTCOMES_QUERY = `query ArpOutcomes($hasOutcome: String!, $limit: Int!, $offset: Int!) {
  triples(where: { predicate_id: { _eq: $hasOutcome } }, order_by: [{ created_at: asc }, { term_id: asc }], limit: $limit, offset: $offset) {
    term_id predicate_id object_id
    subject_term { triple {
      term_id predicate_id subject_id object_id predicate { label }
      subject_term { triple { term_id predicate_id subject_id object_id } }
    } }
    positions(where: { shares: { _gt: "0" } }) { account_id }
  }
}`
const OUTCOMES_COUNT = `query ArpOutcomesCount($hasOutcome: String!) {
  triples_aggregate(where: { predicate_id: { _eq: $hasOutcome } }) { aggregate { count } }
}`
const BECAUSE_QUERY = `query ArpBecause($because: String!, $outcomes: [String!]!, $limit: Int!, $offset: Int!) {
  triples(where: { predicate_id: { _eq: $because }, subject_id: { _in: $outcomes } }, order_by: { term_id: asc }, limit: $limit, offset: $offset) {
    subject_id object { label }
  }
}`
const BECAUSE_COUNT = `query ArpBecauseCount($because: String!, $outcomes: [String!]!) {
  triples_aggregate(where: { predicate_id: { _eq: $because }, subject_id: { _in: $outcomes } }) { aggregate { count } }
}`
/** Outcome ids per `because` request (an `_in` list). */
const BECAUSE_CHUNK = 100

/** Every outcome line on the chain, with its reasons. Throws on a failed or capped read. */
export async function readArpLines(request: GqlRequest = gqlRequest): Promise<ArpLine[]> {
  const outcomes = await fetchAllRows<ArpOutcomeRow>({
    query: OUTCOMES_QUERY, field: 'triples', countQuery: OUTCOMES_COUNT, countField: 'triples_aggregate',
    variables: { hasOutcome: ARP_TERMS.hasOutcome }, pageSize: SERVER_ROW_CAP.triples, maxRows: ARP_LINES_MAX, request,
  })
  if (outcomes.truncated !== false) throw new Error('ARP outcome lines: the read stopped before the end')
  const failedIds = outcomes.rows.filter((r) => lower(r.object_id) === ARP_TERMS.failed && r.term_id).map((r) => r.term_id as string)
  const because: ArpBecauseRow[] = []
  for (let i = 0; i < failedIds.length; i += BECAUSE_CHUNK) {
    const page = await fetchAllRows<ArpBecauseRow>({
      query: BECAUSE_QUERY, field: 'triples', countQuery: BECAUSE_COUNT, countField: 'triples_aggregate', variables: { because: ARP_TERMS.because, outcomes: failedIds.slice(i, i + BECAUSE_CHUNK) },
      pageSize: SERVER_ROW_CAP.triples, maxRows: ARP_LINES_MAX, request,
    })
    if (page.truncated !== false) throw new Error('ARP reasons: the read stopped before the end')
    because.push(...page.rows)
  }
  return arpLinesOf(outcomes.rows, because)
}

/**
 * Seconds the lines are served from the cache. One read answers for every item. Five minutes:
 * machine reports are a slow signal, the block prints its own `readAt`, and a shorter time would
 * spend the indexer's budget (75 requests a minute per IP) on a line that rarely changes.
 */
export const ARP_LINES_TTL_SECONDS = 300

export const loadArpLines = completeReadCache(
  'arp-lines',
  // readArpLines throws on a failed or capped read: nothing incomplete reaches the cache.
  async () => ({ value: await readArpLines(), complete: true }),
  { revalidate: ARP_LINES_TTL_SECONDS, tags: () => ['arp-lines'] },
)

/**
 * What agents report about one atom; null = the lines couldn't be read (never 0).
 *
 * The read runs in its own ledger, so its age is the block's own `readAt` and never the age of
 * the answer it is attached to. A failed read still marks that answer as one not to cache.
 */
export async function getArpUsage(subjectIds: string | readonly string[], load: () => Promise<ArpLine[]> = loadArpLines): Promise<ArpUsage | null> {
  try {
    return await runWithReadLedger(async () => {
      const lines = await load()
      return arpUsageOf(lines, subjectIds, currentFreshness().dataReadAt)
    })
  } catch (err) {
    console.warn('[arp-usage] unread:', err instanceof Error ? err.message : err)
    recordLiveRead('arp-usage', false)
    return null
  }
}

/** The block for an address with no atom: no line can point at an atom that does not exist. Known without a read. */
export function arpUsageWithoutAtom(now: number = Date.now()): ArpUsage {
  return { source: 'arp', worked: 0, failed: 0, topReason: null, readAt: new Date(now).toISOString() }
}
