/**
 * Vault history — every deposit and redemption on the given vaults (Etap 10a), for "since when
 * does this person trust" (lib/trust-age.ts). The indexer's `deposits` and `redemptions` tables,
 * paged to their aggregate counts (lib/gql-pager.ts); a read that stops short throws.
 *
 * Verified live 2026-12-06 (testnet 13579):
 *  - both tables cap a request at 250 rows;
 *  - `receiver_id` is the wallet whose shares change on both: a deposit through FeeProxy has
 *    sender = FeeProxy, receiver = the wallet; a redemption by an approved operator has
 *    sender = the operator, receiver = the account whose shares are burned;
 *  - replaying them gives the position row's shares on 93 of 93 recent curve-1 pairs and 78 of 80
 *    curve-2 pairs. The two that differ are position rows the indexer left with shares after a
 *    full redeem (the contract reads 0). The reader compares both and does not count a wallet whose
 *    two reads disagree.
 */
import { fetchAllRows, SERVER_ROW_CAP, type GqlRequest } from './gql-pager'
import { VAULT_ID_CHUNK } from './vault-positions'
import type { VaultEvent } from './trust-age'

interface HistoryRow {
  id: string
  term_id: string
  curve_id: string | number | null
  receiver_id: string | null
  shares: string | null
  created_at: string | null
  block_number: string | number | null
  log_index: string | number | null
}

/** Our ceiling on one table's read (reported, never silent). Live: 4 deposits, 1 redemption on our triples. */
export const VAULT_HISTORY_MAX = 50_000

const FIELDS = 'id term_id curve_id receiver_id shares created_at block_number log_index'

async function readTable(table: 'deposits' | 'redemptions', ids: string[], request?: GqlRequest): Promise<HistoryRow[]> {
  const op = table === 'deposits' ? 'VaultDeposits' : 'VaultRedemptions'
  const page = await fetchAllRows<HistoryRow>({
    query: `
      query ${op}($vaultIds: [String!]!, $limit: Int!, $offset: Int!) {
        ${table}(
          where: { term_id: { _in: $vaultIds } }
          order_by: [{ term_id: asc }, { id: asc }]
          limit: $limit
          offset: $offset
        ) { ${FIELDS} }
      }
    `,
    field: table,
    countQuery: `
      query ${op}Count($vaultIds: [String!]!) {
        ${table}_aggregate(where: { term_id: { _in: $vaultIds } }) { aggregate { count } }
      }
    `,
    countField: `${table}_aggregate`,
    variables: { vaultIds: ids },
    pageSize: SERVER_ROW_CAP[table],
    maxRows: VAULT_HISTORY_MAX,
    request,
  })
  if (page.truncated !== false) throw new Error(`vault ${table} not read to the end`)
  return page.rows
}

/** A history row as the replay reads it. THROWS on a row it cannot read: a start is never guessed. */
export function vaultEventOf(kind: VaultEvent['kind'], r: HistoryRow): VaultEvent | null {
  if (!r?.receiver_id) return null
  const at = r.created_at ? Date.parse(r.created_at) : NaN
  let shares: bigint, block: bigint
  try {
    shares = BigInt(r.shares ?? '')
    block = BigInt(r.block_number ?? '')
  } catch {
    throw new Error(`vault ${kind} ${r.id}: not read`)
  }
  const logIndex = Number(r.log_index)
  if (r.shares === null || r.shares === '' || r.block_number === null || r.block_number === '' || !Number.isFinite(at) || !Number.isFinite(logIndex) || r.curve_id === null || r.curve_id === undefined) {
    throw new Error(`vault ${kind} ${r.id}: not read`)
  }
  return { kind, termId: r.term_id, curveId: String(r.curve_id), wallet: r.receiver_id, shares, at, block, logIndex }
}

/**
 * Every deposit and redemption on the given vaults, on every curve. Throws on any failed page or
 * a read that can't reach the end.
 */
export async function fetchVaultHistory(vaultIds: readonly string[], options: { request?: GqlRequest } = {}): Promise<VaultEvent[]> {
  const ids = [...new Set(vaultIds.filter(Boolean))].sort()
  const events: VaultEvent[] = []
  for (let i = 0; i < ids.length; i += VAULT_ID_CHUNK) {
    const chunk = ids.slice(i, i + VAULT_ID_CHUNK)
    const [deposits, redemptions] = await Promise.all([
      readTable('deposits', chunk, options.request),
      readTable('redemptions', chunk, options.request),
    ])
    for (const r of deposits) { const e = vaultEventOf('deposit', r); if (e) events.push(e) }
    for (const r of redemptions) { const e = vaultEventOf('redemption', r); if (e) events.push(e) }
  }
  return events
}
