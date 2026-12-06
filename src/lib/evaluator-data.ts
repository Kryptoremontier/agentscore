/**
 * Evaluator Data — GraphQL fetching for staker position history.
 *
 * Fetches all agent positions for a wallet and maps them to StakerPosition
 * objects used by the evaluator score engine.
 *
 * Schema note: Hasura-style GraphQL at NEXT_PUBLIC_GRAPHQL_URL
 *   positions.term_id      = which vault (support = atom.term_id)
 *   positions.account_id   = staker wallet
 *   positions.shares       = bigint as decimal string
 *   atom.as_subject_triples[0].counter_term_id = oppose vault term_id
 *
 * For PoC we track SUPPORT positions only (staker backed an agent).
 * Oppose position tracking is a future enhancement.
 */

import { revalidateTag } from 'next/cache'
import { AGENT_WHERE_STR } from './gql-filters'
import { fetchAllRows, gqlRequest, SERVER_ROW_CAP } from './gql-pager'
import { completeReadCache, SERVER_CACHE_CEILING, SERVER_CACHE_TTL, SNAPSHOT_VERSION, type CompleteRead } from './server-cache'

import { calculateEvaluatorScore, type StakerPosition, type EvaluatorProfile } from './evaluator-score'
import { batchGetAttestationCounts, getAttestationConfig } from './attestation-gate'
import { fetchVaultPositions, sumSharesByVault } from './vault-positions'
import { hasMeasuredScore, stakeReadingOf } from './score-basis'

/** Oppose shares per counter-vault, from one paged read. null = the read failed. */
async function readOpposeSums(counterIds: readonly string[]): Promise<Map<string, bigint> | null> {
  if (counterIds.length === 0) return new Map()
  return fetchVaultPositions(counterIds).then(sumSharesByVault).catch(() => null)
}

/**
 * An agent's support ratio 0–100 (Math.round) for the evaluator track record, read through
 * the shared stakeReadingOf. null = no measurement: its oppose read failed (unknown, never
 * computed on 0 oppose — which would count every such pick as the agent being fully supported),
 * or the agent holds no stake at all — the same rule as `scoreBasis` (lib/score-basis.ts
 * hasMeasuredScore): the old `: 50` was a prior judged as if it were a verdict. A null pick is
 * left out of the track record (calculateEvaluatorScore).
 */
export function trustRatioOf(
  atom: { positions_aggregate?: { aggregate?: { sum?: { shares?: string | null } | null } | null } | null; as_subject_triples?: Array<{ counter_term_id: string | null }> | null },
  opposeSums: ReadonlyMap<string, bigint> | null,
): number | null {
  const ctid = atom.as_subject_triples?.[0]?.counter_term_id ?? null
  const reading = stakeReadingOf({
    positions_aggregate: atom.positions_aggregate as never,
    __opposeWei: !ctid ? undefined : opposeSums ? (opposeSums.get(ctid) ?? 0n) : null,
  })
  if (!hasMeasuredScore(reading)) return null
  const supportWei = reading.supportWei ?? 0n
  const totalWei = supportWei + (reading.opposeWei ?? 0n)
  return Math.round(Number(supportWei * 100n / totalWei))
}
import { fetchPositionPNL, computePositionPNL, readPositionValues, sumPositionPNL, type PositionPNL } from './pnl-engine'

const TRUST_PREDICATE_ID = '0xc5f40275b1a5faf84eea97536c8358352d144729ef3e0e6108d67616f96272ba'
const FEE_PROXY_LC = '0x2f76ef07df7b3904c1350e24ad192e507fd4ec41'

// The shared transport: throws on a non-2xx (a 429 used to parse as "no data" → an empty
// leaderboard, cached for 5 minutes), on GraphQL errors and on a body without data.
const gql = <T>(query: string, variables?: Record<string, unknown>) =>
  gqlRequest<T>(query, variables, { cache: 'no-store' })

function cleanName(label: string | null | undefined): string {
  if (!label || typeof label !== 'string') return 'Unnamed'
  try {
    const parsed = JSON.parse(label)
    if (typeof parsed === 'object' && parsed !== null && typeof parsed.name === 'string') {
      return parsed.name
    }
  } catch { /* not JSON */ }
  return label.replace(/^(INTU:|Agent:|Skill:)/i, '').trim()
}

/**
 * Fetch all agent positions for a wallet.
 *
 * Returns StakerPosition[] ready for calculateEvaluatorScore().
 *
 * Approach (2 queries):
 *  1. Fetch agent atoms where this wallet has support positions
 *  2. Batch-fetch oppose vault shares for trust ratio calculation
 */
export async function fetchStakerPositions(
  walletAddress: string,
): Promise<StakerPosition[]> {
  if (!walletAddress) return []

  try {
    const wallet = walletAddress.toLowerCase()

    // Query 1: Agent atoms where wallet has support positions
    type AtomRow = {
      term_id: string
      label: string
      creator: { id: string } | null
      positions_aggregate: { aggregate: { sum: { shares: string | null } | null } }
      as_subject_triples: Array<{ counter_term_id: string }>
    }

    const data = await gql<{ atoms: AtomRow[] }>(`
      query StakerSupportPositions {
        atoms(
          where: {
            _and: [
              ${AGENT_WHERE_STR}
              { vault: { positions: { account_id: { _ilike: "${wallet}" } shares: { _gt: "0" } } } }
            ]
          }
          limit: 100
        ) {
          term_id
          label
          creator { id }
          positions_aggregate {
            aggregate { sum { shares } }
          }
          as_subject_triples(
            where: { predicate_id: { _eq: "${TRUST_PREDICATE_ID}" } }
            limit: 1
          ) { counter_term_id }
        }
      }
    `)

    const atoms = data?.atoms || []
    if (atoms.length === 0) return []

    // Query 2: Batch-fetch oppose vault shares for trust ratio
    const counterTermIds = atoms
      .map(a => a.as_subject_triples?.[0]?.counter_term_id)
      .filter((id): id is string => !!id)

    // Paged (the old one-shot read stopped at 100 rows). null = the read failed: those agents'
    // trust is unknown (lib/score-basis.ts), never computed on 0 oppose.
    const opposeSums = await readOpposeSums(counterTermIds)

    // Fetch PNL for all agent term IDs in parallel with the above (graceful fallback)
    const termIds = atoms.map(a => a.term_id)
    const pnlMap = new Map<string, PositionPNL>()
    const [pnlSettled] = await Promise.allSettled([fetchPositionPNL(wallet, termIds)])
    if (pnlSettled.status === 'fulfilled') {
      for (const p of pnlSettled.value) pnlMap.set(p.termId, p)
    }

    // Map atoms to StakerPosition[]
    return atoms.map(atom => {
      const trustScore = trustRatioOf(atom, opposeSums)

      return {
        agentAtomId: atom.term_id,
        agentName: cleanName(atom.label || 'Unknown'),
        side: 'support' as const,
        currentTrustScore: trustScore,
        // FeeProxy is creator_id for all atoms — always false for real users
        isCreator: atom.creator?.id?.toLowerCase() === wallet &&
                   atom.creator?.id?.toLowerCase() !== FEE_PROXY_LC,
        pnl: pnlMap.get(atom.term_id),
      } satisfies StakerPosition
    })
  } catch (error) {
    console.warn('[fetchStakerPositions] Failed:', error)
    return []
  }
}

/**
 * Every AgentScore agent's term_id, paged past the endpoint's 250-row cap (`limit: 500` got at
 * most 250 back, silently). Was its own 900 s cache — which Next bypasses when called inside the
 * leaderboard's cached read, so it never saved a request there.
 */
async function fetchAgentTermIds(): Promise<string[]> {
  const page = await fetchAllRows<{ term_id: string }>({
    query: `query EvaluatorAgentIds($limit: Int!, $offset: Int!) {
      atoms(where: ${AGENT_WHERE_STR}, order_by: { term_id: asc }, limit: $limit, offset: $offset) { term_id }
    }`,
    field: 'atoms',
    countQuery: `query EvaluatorAgentIdsCount { atoms_aggregate(where: ${AGENT_WHERE_STR}) { aggregate { count } } }`,
    countField: 'atoms_aggregate',
    pageSize: SERVER_ROW_CAP.atoms,
    maxRows: 5_000,
    request: gql,
  })
  if (page.truncated !== false) throw new Error('agent term ids not read to the end')
  return page.rows.map(a => a.term_id)
}

/**
 * Fetch all evaluator profiles for the leaderboard.
 *
 * Strategy (2 queries):
 *  1. Fetch agent atom term_ids (cached 900s via fetchAgentTermIds)
 *  2. Fetch positions filtered by vault.term_id _in (1-level join, fast)
 *  3. Group by account_id, compute evaluator score for each
 *
 * Returns sorted by adjustedAccuracy desc, limited to top 50.
 */
async function readEvaluatorLeaderboard(): Promise<CompleteRead<EvaluatorProfile[]>> {
  type PosRow = {
    account_id: string
    shares: string
    term_id: string
    curve_id: string
    total_deposit_assets_after_total_fees: string
    total_redeem_assets_for_receiver: string
    vault: {
      term: {
        atom: {
          term_id: string
          label: string
          creator: { id: string } | null
          positions_aggregate: { aggregate: { sum: { shares: string | null } | null } }
          as_subject_triples: Array<{ counter_term_id: string }>
        } | null
      } | null
    } | null
  }

  // Step 1: every agent term_id (paged).
  const agentTermIds = await fetchAgentTermIds()
  if (agentTermIds.length === 0) return { value: [], complete: true }

  // Step 2: positions on those vaults (1-level join, no timeout), paged to the aggregate count —
  // `limit: 800` got at most 100 back from the endpoint, silently.
  const where = `{ shares: { _gt: "0" }, vault: { term_id: { _in: $ids } } }`
  const page = await fetchAllRows<PosRow>({
    query: `query EvaluatorPositions($ids: [String!]!, $limit: Int!, $offset: Int!) {
      positions(where: ${where}, order_by: { id: asc }, limit: $limit, offset: $offset) {
        account_id
        shares
        term_id
        curve_id
        total_deposit_assets_after_total_fees
        total_redeem_assets_for_receiver
        vault {
          term {
            atom {
              term_id
              label
              creator { id }
              positions_aggregate {
                aggregate { sum { shares } }
              }
              as_subject_triples(
                where: { predicate_id: { _eq: "${TRUST_PREDICATE_ID}" } }
                limit: 1
              ) { counter_term_id }
            }
          }
        }
      }
    }`,
    field: 'positions',
    countQuery: `query EvaluatorPositionsCount($ids: [String!]!) {
      positions_aggregate(where: ${where}) { aggregate { count } }
    }`,
    countField: 'positions_aggregate',
    variables: { ids: agentTermIds },
    pageSize: SERVER_ROW_CAP.positions,
    maxRows: 50_000,
    request: gql,
  })
  if (page.truncated !== false) throw new Error('evaluator positions not read to the end')
  const positions = page.rows

  // Collect all counter_term_ids to batch-fetch oppose shares
  const counterTermIdSet = new Set<string>()
  for (const p of positions) {
    const ctid = p.vault?.term?.atom?.as_subject_triples?.[0]?.counter_term_id
    if (ctid) counterTermIdSet.add(ctid)
  }

  // Oppose vault shares — paged; null = the read failed (trust unknown, never 0 oppose).
  const opposeSums = await readOpposeSums(Array.from(counterTermIdSet))

  // What the contract pays for every position now (previewRedeem on the position's own curve) —
  // never shares × a share price (lib/pnl-engine.ts). null = not read: that position has no PNL.
  const values = await readPositionValues(positions.map((p) => {
    let shares = 0n
    try { shares = BigInt(p.shares || '0') } catch { /* unreadable → no value */ }
    return { termId: p.term_id, curveId: p.curve_id, shares }
  }))

  // Group positions by account_id, build StakerPosition[] per account
  const accountPositions = new Map<string, StakerPosition[]>()
  // One wallet's rows on one agent, a row per curve: summed into one PNL once all are in.
  const pnlRows = new Map<StakerPosition, Array<PositionPNL | null>>()

  for (const [i, p] of positions.entries()) {
    const acct = p.account_id?.toLowerCase()
    if (!acct || acct === FEE_PROXY_LC) continue
    if (!p.shares || BigInt(p.shares || '0') <= 0n) continue

    const atom = p.vault?.term?.atom
    if (!atom) continue

    const trustScore = trustRatioOf(atom, opposeSums)

    const isCreator =
      !!atom.creator?.id &&
      atom.creator.id.toLowerCase() === acct &&
      atom.creator.id.toLowerCase() !== FEE_PROXY_LC

    // PNL from the indexer's cost basis and the contract's value for this row.
    const valueWei = values[i]
    const pnl = valueWei === null ? null : computePositionPNL({
      termId: atom.term_id,
      curveId: String(p.curve_id),
      sharesStr: p.shares,
      costBasisStr: p.total_deposit_assets_after_total_fees ?? '0',
      realizedValueStr: p.total_redeem_assets_for_receiver ?? '0',
      valueWei,
    })

    if (!accountPositions.has(acct)) accountPositions.set(acct, [])
    // One position per agent per account; a second curve's row adds to it.
    const existing = accountPositions.get(acct)!
    let stakerPos = existing.find(ep => ep.agentAtomId === atom.term_id)
    if (!stakerPos) {
      stakerPos = {
        agentAtomId: atom.term_id,
        agentName: cleanName(atom.label || 'Unknown'),
        side: 'support',
        currentTrustScore: trustScore,
        isCreator,
      }
      existing.push(stakerPos)
      pnlRows.set(stakerPos, [])
    }
    pnlRows.get(stakerPos)!.push(pnl)
  }
  for (const [stakerPos, rows] of pnlRows) {
    // One curve unread → the position's value is unknown as a whole: no PNL (the score falls back).
    if (rows.every((r) => r !== null)) stakerPos.pnl = sumPositionPNL(rows as PositionPNL[])
  }

  // Batch-fetch attestation counts for all evaluator wallets (the attestation gate)
  const allAddresses = Array.from(accountPositions.keys())
  const attestationMap = await batchGetAttestationCounts(allAddresses, getAttestationConfig())

  // Calculate evaluator score for each account
  const profiles: EvaluatorProfile[] = []
  for (const [address, stakerPositions] of accountPositions) {
    const attestation = attestationMap.get(address)
    const profile = calculateEvaluatorScore(address, stakerPositions, {
      // A count that couldn't be read is "not checked" (null), never 0 attestations.
      meetsAttestationThreshold: attestation && !attestation.incomplete ? attestation.meetsThreshold : undefined,
      attestationCount: attestation && !attestation.incomplete ? attestation.attestationCount : null,
    })
    if (profile.totalPositions > 0) {
      profiles.push(profile)
    }
  }

  // Sort by adjusted accuracy desc, then by totalPositions desc (tiebreak)
  const ranked = profiles
    .sort((a, b) =>
      b.adjustedAccuracy !== a.adjustedAccuracy
        ? b.adjustedAccuracy - a.adjustedAccuracy
        : b.totalPositions - a.totalPositions
    )
    .slice(0, EVALUATOR_LEADERBOARD_MAX)

  // Complete = every oppose sum and every attestation count was read. Otherwise the profiles
  // are still returned (unknown trust is left out of each track record) but never stored.
  const attestationsRead = [...attestationMap.values()].every(a => !a.incomplete)
  return { value: ranked, complete: opposeSums !== null && attestationsRead }
}

/** The leaderboard keeps the top evaluators by adjusted accuracy — below this, it holds every evaluator. */
export const EVALUATOR_LEADERBOARD_MAX = 50

/**
 * The evaluator leaderboard — shared server cache, SERVER_CACHE_TTL.evaluatorLeaderboard seconds,
 * complete reads only (lib/server-cache.ts). A failed read throws: it used to return `[]`, which
 * the old `unstable_cache` stored and served as "no evaluators" for five minutes.
 */
export const fetchEvaluatorLeaderboard = completeReadCache('evaluator-leaderboard', readEvaluatorLeaderboard, {
  revalidate: SERVER_CACHE_TTL.evaluatorLeaderboard,
  hardCeilingSeconds: SERVER_CACHE_CEILING.evaluatorLeaderboard,
  snapshot: SNAPSHOT_VERSION.evaluatorLeaderboard,
  tags: () => [],
})

export function revalidateEvaluatorLeaderboard() {
  revalidateTag('evaluator-leaderboard')
}
