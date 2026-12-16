/**
 * "First 100" (Etap 14h), the read: every deposit and redemption on the trust contexts' statements
 * (both sides: a counter-triple's term carries its triple), paged to the aggregate count. One read
 * answers for every wallet; it is cached as the other slow reads are. The rule is lib/first-100.ts.
 *
 * Nothing that counts imports this file (first-100-never-counts.test.ts). A failed read is null
 * here: no mark is drawn and the API's field is null, never "no mark".
 */

import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from './canonical-domains'
import { fetchAllRows, gqlRequest, SERVER_ROW_CAP, type GqlRequest } from './gql-pager'
import { completeReadCache, runWithReadLedger } from './server-cache'
import { firstHundredOf, type FirstHundred, type FirstHundredWire, type FirstRow } from './first-100'

/** The FeeProxy is the receiver of a creation row with no shares: never a person. */
const NOT_PEOPLE = new Set(['0x2f76ef07df7b3904c1350e24ad192e507fd4ec41'])

/** Our ceiling on one table's read (reported by a throw, never silent). */
export const FIRST_ROWS_MAX = 50_000

/** Seconds the rows are served from the cache: a mark changes at most once a week per wallet. */
export const FIRST_ROWS_TTL_SECONDS = 300

interface RawRow extends Omit<FirstRow, 'assets'> { assets_after_fees?: string | null; assets?: string | null }

async function readTable(table: 'deposits' | 'redemptions', request: GqlRequest): Promise<FirstRow[]> {
  const where = `{ term: { triple: { predicate_id: { _eq: $pred }, object_id: { _in: $contexts } } } }`
  const assets = table === 'deposits' ? 'assets_after_fees' : 'assets'
  const page = await fetchAllRows<RawRow>({
    query: `query First100_${table}($pred: String!, $contexts: [String!]!, $limit: Int!, $offset: Int!) {
      ${table}(where: ${where}, order_by: { id: asc }, limit: $limit, offset: $offset) { term_id receiver_id shares ${assets} created_at block_number log_index }
    }`,
    field: table,
    countQuery: `query First100_${table}_count($pred: String!, $contexts: [String!]!) { ${table}_aggregate(where: ${where}) { aggregate { count } } }`,
    countField: `${table}_aggregate`,
    variables: { pred: IS_SKILLED_IN.termId, contexts: CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId) },
    pageSize: SERVER_ROW_CAP[table],
    maxRows: FIRST_ROWS_MAX,
    request,
  })
  if (page.truncated !== false) throw new Error(`first-100 ${table} not read to the end`)
  return page.rows.map((r) => ({
    term_id: r.term_id, receiver_id: r.receiver_id, shares: r.shares, assets: (table === 'deposits' ? r.assets_after_fees : r.assets) ?? null,
    created_at: r.created_at, block_number: r.block_number, log_index: r.log_index,
  }))
}

export interface FirstRows { deposits: FirstRow[]; redemptions: FirstRow[] }

/** Every row the rule replays. Throws on a failed or cut-off read. */
export async function readFirstRows(request: GqlRequest = gqlRequest): Promise<FirstRows> {
  const [deposits, redemptions] = await Promise.all([readTable('deposits', request), readTable('redemptions', request)])
  return { deposits, redemptions }
}

export const loadFirstRows = completeReadCache(
  'first-100-rows',
  // readFirstRows throws on a failed or capped read: nothing incomplete reaches the cache.
  async () => ({ value: await readFirstRows(), complete: true }),
  { revalidate: FIRST_ROWS_TTL_SECONDS, tags: () => ['first-100'] },
)

/** The marks as of `now`; null = couldn't be read (never an empty list). Never throws. */
export async function getFirstHundred(now: number = Date.now(), load: () => Promise<FirstRows> = loadFirstRows): Promise<FirstHundred | null> {
  try {
    // Its own ledger: the mark's read never moves the data age of the answer it is added to, and a
    // failed one never makes that answer incomplete (the mark is no part of a decision).
    const rows = await runWithReadLedger(load)
    return firstHundredOf(rows.deposits, rows.redemptions, now, NOT_PEOPLE)
  } catch (err) {
    console.error('[first-100] read failed', err)
    return null
  }
}

export function firstHundredWire(first: FirstHundred, now: number = Date.now()): FirstHundredWire {
  return {
    holders: first.holders.map((h) => ({ wallet: h.wallet, number: h.number })),
    pending: first.pending.map((p) => ({ wallet: p.wallet, countsFrom: p.countsFrom })),
    readAt: new Date(now).toISOString(),
  }
}
