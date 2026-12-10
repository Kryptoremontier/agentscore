/**
 * The read behind the two honest warnings (Etap 12, lib/honest-warnings.ts).
 *
 *  - The price history: ONE GraphQL request per item — its `is skilled in` × canonical-bucket
 *    triples, and for each side (the triple, its counter-triple) on curve 2 the highest share price
 *    the indexer recorded and the latest one (`share_price_changes`). Cached complete reads only.
 *  - The largest single share: the item's attestations, from the cache the card and the gate
 *    already use (`loadSubjectAttestations`), so it costs no request of its own when warm.
 *
 * Any failure → null: the caller shows no line. Never a zero, never the last answer.
 */

import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from './canonical-domains'
import { TRUST_CURVE_ID } from './curves'
import { gqlRequest, type GqlRequest } from './gql-pager'
import { completeReadCache, runWithReadLedger, currentFreshness, recordLiveRead } from './server-cache'
import { loadSubjectAttestations } from './api-data'
import { belowPeakWarnings, oneWalletWarnings, type HonestWarnings, type SidePriceHistory } from './honest-warnings'
import type { AttestedEntry } from './attestation-reader'

interface PriceAgg { aggregate: { max: { share_price: string | null } | null } | null }
interface PriceSide { peak: PriceAgg; last: Array<{ share_price: string }> }
interface PriceTripleRow {
  term_id: string
  counter_term_id: string | null
  object_id: string | null
  term: PriceSide | null
  counter_term: PriceSide | null
}

/** More triples than this for one item: not read (an item has one per trust context; there are 13). */
const PRICE_TRIPLES_MAX = 100

const SIDE_FIELDS = `
  peak: share_price_changes_aggregate(where: { curve_id: { _eq: $curve } }) { aggregate { max { share_price } } }
  last: share_price_changes(where: { curve_id: { _eq: $curve } }, order_by: [{ block_number: desc }, { log_index: desc }], limit: 1) { share_price }
`
export const PRICE_HISTORY_QUERY = `
  query StatementPriceHistory($subject: String!, $pred: String!, $buckets: [String!]!, $curve: numeric!, $limit: Int!) {
    triples(where: { subject_id: { _eq: $subject }, predicate_id: { _eq: $pred }, object_id: { _in: $buckets } }, order_by: { term_id: asc }, limit: $limit) {
      term_id
      counter_term_id
      object_id
      term { ${SIDE_FIELDS} }
      counter_term { ${SIDE_FIELDS} }
    }
  }
`

function priceOf(v: string | null | undefined): bigint | null {
  if (v === null || v === undefined || v === '') return null
  try { return BigInt(v) } catch { return null }
}

/** The indexer's rows as one history per side. Throws when a triple's side could not be read (the whole read is then unread). */
export function sideHistoriesOf(rows: readonly PriceTripleRow[]): SidePriceHistory[] {
  const label = new Map<string, string>(CANONICAL_DOMAINS_REGISTRY.map((d) => [d.termId.toLowerCase(), d.label]))
  const out: SidePriceHistory[] = []
  for (const t of rows) {
    const area = t.object_id ? label.get(t.object_id.toLowerCase()) : undefined
    if (!area) continue
    const sides: Array<['trust' | 'against', PriceSide | null]> = [['trust', t.term], ['against', t.counter_term_id ? t.counter_term : null]]
    for (const [side, s] of sides) {
      if (!s) continue
      if (!Array.isArray(s.last)) throw new Error(`price history ${t.term_id}/${side}: not read`)
      out.push({ area, side, peak: priceOf(s.peak?.aggregate?.max?.share_price), last: priceOf(s.last[0]?.share_price) })
    }
  }
  return out
}

/** One item's price history on curve 2. Throws on a failed read or one that reached our cap. */
export async function readPriceHistory(subjectId: string, request: GqlRequest = gqlRequest): Promise<SidePriceHistory[]> {
  const data = await request<{ triples: PriceTripleRow[] }>(PRICE_HISTORY_QUERY, {
    subject: subjectId,
    pred: IS_SKILLED_IN.termId,
    buckets: CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId),
    curve: TRUST_CURVE_ID.toString(),
    limit: PRICE_TRIPLES_MAX + 1,
  })
  if (!Array.isArray(data?.triples)) throw new Error('price history: no triples in the answer')
  if (data.triples.length > PRICE_TRIPLES_MAX) throw new Error('price history: more triples than read')
  return sideHistoriesOf(data.triples)
}

/** Seconds a price history is served from the cache: the card's own attestation read is 30 s; prices move as slowly. */
export const PRICE_HISTORY_TTL_SECONDS = 60

export const loadPriceHistory = completeReadCache(
  'statement-price-history',
  async (subjectId: string) => ({ value: await readPriceHistory(subjectId), complete: true }),
  { revalidate: PRICE_HISTORY_TTL_SECONDS, tags: (subjectId) => [`agent:${subjectId}`] },
)

export interface HonestWarningsDeps {
  prices?: (subjectId: string) => Promise<SidePriceHistory[]>
  attestations?: (subjectId: string) => Promise<AttestedEntry[]>
}

/**
 * Both warnings for one item (its atom's term id). null = either read failed: no line at all,
 * never half of them shown as if the other were "nothing to warn about".
 */
export async function getHonestWarnings(subjectId: string, deps: HonestWarningsDeps = {}): Promise<HonestWarnings | null> {
  const prices = deps.prices ?? loadPriceHistory
  const attestations = deps.attestations ?? loadSubjectAttestations
  try {
    return await runWithReadLedger(async () => {
      const [history, entries] = await Promise.all([prices(subjectId), attestations(subjectId)])
      return { warnings: [...belowPeakWarnings(history), ...oneWalletWarnings(entries)], readAt: currentFreshness().dataReadAt }
    })
  } catch (err) {
    console.warn('[honest-warnings] unread:', err instanceof Error ? err.message : err)
    recordLiveRead('honest-warnings', false)
    return null
  }
}
