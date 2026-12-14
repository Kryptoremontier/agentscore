/**
 * A person's public record (Etap 14, `/profile/[address]`): what this wallet has said about agents
 * and tools, and when. Every statement it made (`<agent or tool> — is skilled in — <one of the
 * eight contexts>`), on which side, since when, and "redeemed on" for one it took back.
 *
 * It is a record, not a rank (thesis P6): no amount, no gain (P7: a gain is shown only to its
 * owner, on /profile), no score, no place among other people. Read from the indexer's deposits and
 * redemptions whose receiver is the wallet (the same rows "since when" replays, lib/trust-age.ts),
 * on every curve together. A failed read throws: an empty record is never "couldn't read".
 */

import { getAddress } from 'viem'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN, type CanonicalDomainDef } from './canonical-domains'
import { fetchAllRows, gqlRequest, SERVER_ROW_CAP, type GqlRequest } from './gql-pager'
import { subjectOf, type AtomRef, type HoldingSubject } from './your-holdings'
import { countsAt, countsFromOf } from './trust-age'

export interface RecordRow {
  id: string
  term_id: string
  curve_id: string | number | null
  shares: string | null
  created_at: string | null
  block_number: string | number | null
  log_index: string | number | null
  term?: {
    triple?: {
      term_id: string
      counter_term_id: string | null
      subject: AtomRef | null
      object: { term_id: string; label: string | null } | null
    } | null
  } | null
}

export type RecordSide = 'trust' | 'against'

export interface RecordEntry {
  /** `${vault}:${since}`: one entry per stretch of time the wallet held this side. */
  key: string
  subject: HoldingSubject
  context: CanonicalDomainDef
  side: RecordSide
  /** The statement (its triple). */
  tripleId: string
  /** The first deposit of this stretch (epoch ms); null = the rows do not add up (no date shown). */
  since: number | null
  /** The redemption that took everything out (epoch ms); null = still held. */
  redeemedAt: number | null
  /** Still held and past its 7 days (the tier's age rule); false while pending or once redeemed. */
  counts: boolean
  /** Still held, not past its 7 days: when it starts to count. */
  countsFrom: number | null
}

const CONTEXT_BY_ID: ReadonlyMap<string, CanonicalDomainDef> = new Map(CANONICAL_DOMAINS_REGISTRY.map((d) => [d.termId.toLowerCase(), d]))
const lower = (s: string | null | undefined) => (s ?? '').toLowerCase()

interface Moved { kind: 'deposit' | 'redemption'; row: RecordRow; shares: bigint; at: number; block: bigint; logIndex: number }

function movedOf(kind: Moved['kind'], row: RecordRow): Moved | null {
  try {
    const shares = BigInt(row.shares ?? '')
    const block = BigInt(row.block_number ?? '')
    const at = row.created_at ? Date.parse(row.created_at) : NaN
    const logIndex = Number(row.log_index)
    if (!Number.isFinite(at) || !Number.isFinite(logIndex)) return null
    return { kind, row, shares, at, block, logIndex }
  } catch {
    return null
  }
}

/**
 * The record, from the wallet's deposits and redemptions on statements. Pure. Per vault (one side of
 * one statement), every curve together: a stretch starts with a deposit while nothing was held and
 * ends with the redemption that leaves nothing. A row it cannot read makes that vault's dates
 * unknown, never guessed. Newest first (by the day a stretch started): an order of one person's
 * own statements in time, not of people.
 */
export function recordOf(deposits: readonly RecordRow[], redemptions: readonly RecordRow[], now: number): RecordEntry[] {
  const byVault = new Map<string, { moved: Moved[]; broken: boolean; row: RecordRow }>()
  const add = (kind: Moved['kind'], r: RecordRow) => {
    if (!r?.term_id || !r.term?.triple) return
    const k = lower(r.term_id)
    const slot = byVault.get(k) ?? { moved: [], broken: false, row: r }
    const m = movedOf(kind, r)
    if (m) slot.moved.push(m)
    else slot.broken = true
    byVault.set(k, slot)
  }
  for (const r of deposits ?? []) add('deposit', r)
  for (const r of redemptions ?? []) add('redemption', r)

  const out: RecordEntry[] = []
  for (const [vault, slot] of byVault) {
    const t = slot.row.term!.triple!
    const context = CONTEXT_BY_ID.get(lower(t.object?.term_id))
    // Anything somebody said "is skilled in" about is an agent when it is not a tool named by its address.
    const subject = subjectOf(t.subject, new Set([lower(t.subject?.term_id)]))
    if (!context || !subject) continue
    const side: RecordSide = vault === lower(t.counter_term_id) && vault !== lower(t.term_id) ? 'against' : 'trust'
    const base = { subject, context, side, tripleId: t.term_id }
    const list = slot.moved.filter((m) => m.shares > 0n).sort((a, b) => (a.block === b.block ? a.logIndex - b.logIndex : a.block < b.block ? -1 : 1))
    let held = 0n
    let start: number | null = null
    let broken = slot.broken
    const stretches: Array<{ since: number; redeemedAt: number | null }> = []
    for (const m of list) {
      if (m.kind === 'deposit') {
        if (held === 0n) start = m.at
        held += m.shares
      } else {
        if (m.shares > held) broken = true
        held -= m.shares
        if (held <= 0n && start !== null) { stretches.push({ since: start, redeemedAt: m.at }); start = null; held = 0n }
      }
    }
    if (broken) {
      // The rows do not add up: the statement is on the record, its dates are not.
      out.push({ ...base, key: `${vault}:unknown`, since: null, redeemedAt: null, counts: false, countsFrom: null })
      continue
    }
    if (held > 0n && start !== null) stretches.push({ since: start, redeemedAt: null })
    for (const s of stretches) {
      const live = s.redeemedAt === null
      const counts = live && countsAt(s.since, now)
      out.push({ ...base, key: `${vault}:${s.since}`, since: s.since, redeemedAt: s.redeemedAt, counts, countsFrom: live && !counts ? countsFromOf(s.since) : null })
    }
  }
  return out.sort((a, b) => (b.since ?? -1) - (a.since ?? -1) || a.subject.name.localeCompare(b.subject.name) || a.context.label.localeCompare(b.context.label))
}

/** Our ceiling on one table's read for one wallet (reported by a throw, never silent). */
export const RECORD_MAX = 5_000

const FIELDS = `id term_id curve_id shares created_at block_number log_index
  term { triple { term_id counter_term_id subject { term_id label type data } object { term_id label } } }`

async function readTable(table: 'deposits' | 'redemptions', wallet: string, request: GqlRequest): Promise<RecordRow[]> {
  const where = `{ receiver_id: { _eq: $wallet }, term: { triple: { predicate_id: { _eq: $pred } } } }`
  const page = await fetchAllRows<RecordRow>({
    query: `query Record_${table}($wallet: String!, $pred: String!, $limit: Int!, $offset: Int!) {
      ${table}(where: ${where}, order_by: { id: asc }, limit: $limit, offset: $offset) { ${FIELDS} }
    }`,
    field: table,
    countQuery: `query Record_${table}_count($wallet: String!, $pred: String!) { ${table}_aggregate(where: ${where}) { aggregate { count } } }`,
    countField: `${table}_aggregate`,
    variables: { wallet, pred: IS_SKILLED_IN.termId },
    pageSize: SERVER_ROW_CAP[table],
    maxRows: RECORD_MAX,
    request,
  })
  if (page.truncated !== false) throw new Error(`record ${table} not read to the end`)
  return page.rows
}

/** The wallet's record. Throws on a failed read. */
export async function readPublicRecord(wallet: string, now: number = Date.now(), request: GqlRequest = gqlRequest): Promise<RecordEntry[]> {
  const account = getAddress(wallet) // Hasura stores addresses checksummed
  const [deposits, redemptions] = await Promise.all([readTable('deposits', account, request), readTable('redemptions', account, request)])
  return recordOf(deposits, redemptions, now)
}
