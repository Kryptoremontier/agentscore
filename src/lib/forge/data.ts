/**
 * IntuForge data layer.
 *
 * - serializeForgeProject: JSON label for on-chain atom (shared client+server)
 * - fetchForgeProjectsFromChain: query Hasura for real projects (server-side)
 * - fetchForgeProjectById: single project by term_id (server-side)
 *
 * Follows the same patterns as api-data.ts (Hasura dialect).
 * Does NOT modify AgentScore scoring or transform functions.
 */

import { APP_CONFIG } from '@/lib/app-config'
import { calculateForgeTrustScore, buildSparkline } from '@/lib/forge/scoring'
import { calculateForgeCompleteness } from '@/lib/forge/completeness'
import { ForgeCategory, ProjectStage, FORGE_CATEGORY_LABELS } from '@/lib/forge/types'
import type { ForgeProject, ForgeProjectRegistrationInput } from '@/lib/forge/types'
import { filterForgeProjects } from '@/lib/agent-junk-filter'
import { fetchVaultPositions, sumSharesByVault } from '@/lib/vault-positions'
import { gqlRequest } from '@/lib/gql-pager'
import { stakeReadingOf } from '@/lib/score-basis'
import { registrantOf } from '@/lib/search-list'
import { FEE_PROXY_ADDRESS } from '@/lib/intuition'

const GRAPHQL_URL = APP_CONFIG.GRAPHQL_URL

// "related to" predicate term_id on testnet — used to link name atom → metadata atom.
// Matches RELATED_TO_TERM_ID in intuition.ts.
const RELATED_TO_PREDICATE_ID = '0xb76e0b67f4a7477cbdada8179bcdb8444f27684a4cdaf95e34a3109af305d157'

// ─── Serialization ─────────────────────────────────────────────────────────────

/**
 * Serialize ForgeProject registration input to a JSON atom label.
 * Same format used by the API POST /api/v1/forge/projects route.
 * Callable client-side.
 */
export function serializeForgeProject(input: ForgeProjectRegistrationInput): string {
  return JSON.stringify({
    type:        'IntuitionProject',
    name:        input.name,
    tagline:     input.tagline,
    description: input.description,
    category:    input.category,
    stage:       input.stage,
    links: {
      website: input.website  || undefined,
      github:  input.github   || undefined,
      twitter: input.twitter  || undefined,
      discord: input.discord  || undefined,
      demo:    input.demo     || undefined,
    },
    team: {
      size:        input.teamSize,
      isAnonymous: input.isAnonymous,
    },
    tech: {
      isOpenSource: input.isOpenSource,
      license:      input.license,
      stack:        input.techStack,
    },
    integrations: {
      usesFeeProxy: input.usesFeeProxy,
      hasMCPServer: input.hasMCPServer,
      hasAPI:       input.hasAPI,
    },
  })
}

// ─── Parsing ────────────────────────────────────────────────────────────────────

function safeCategory(raw: unknown): ForgeCategory {
  return Object.values(ForgeCategory).includes(raw as ForgeCategory)
    ? (raw as ForgeCategory)
    : ForgeCategory.OTHER
}

function safeStage(raw: unknown): ProjectStage {
  return Object.values(ProjectStage).includes(raw as ProjectStage)
    ? (raw as ProjectStage)
    : ProjectStage.IDEA
}

function parseForgeAtomLabel(label: string): Partial<ForgeProjectRegistrationInput> | null {
  try {
    const parsed = JSON.parse(label)
    if (parsed.type !== 'IntuitionProject') return null
    return {
      name:        parsed.name        || '',
      tagline:     parsed.tagline     || '',
      description: parsed.description || '',
      category:    safeCategory(parsed.category),
      stage:       safeStage(parsed.stage),
      website:     parsed.links?.website,
      github:      parsed.links?.github,
      twitter:     parsed.links?.twitter,
      discord:     parsed.links?.discord,
      demo:        parsed.links?.demo,
      teamSize:    parsed.team?.size,
      isAnonymous: !!parsed.team?.isAnonymous,
      isOpenSource:!!parsed.tech?.isOpenSource,
      license:     parsed.tech?.license,
      techStack:   Array.isArray(parsed.tech?.stack) ? parsed.tech.stack : [],
      usesFeeProxy:!!parsed.integrations?.usesFeeProxy,
      hasMCPServer:!!parsed.integrations?.hasMCPServer,
      hasAPI:      !!parsed.integrations?.hasAPI,
    }
  } catch {
    // Plain-text label (new format): just the project name, no metadata
    const name = label.trim()
    return name ? { name } : null
  }
}

// ─── GraphQL ────────────────────────────────────────────────────────────────────

interface RawForgeAtom {
  term_id: string
  data: string
  created_at: string
  creator: { id: string } | null
  positions_aggregate: {
    aggregate: { count: number; sum: { shares: string | null } | null } | null
  } | null
  // [x][is][Intuition Project] triple — used for counter_term_id (staking vault)
  type_triple: Array<{
    term_id: string
    counter_term_id: string
  }>
  // [x][related to][metadata atom] triple — two-atom arch: metadata atom holds JSON
  // Empty for old single-atom projects (backward compat: fall back to atom.data)
  metadata_triple: Array<{
    object: { term_id: string; data: string }
  }>
}

/**
 * The atoms reads (the project list, one project): throw on a failed read (lib/gql-pager.ts
 * transport) — a failure is not "no projects" / "not indexed yet" (REPO_MAP §7 rule 5). The lenient
 * `gql` below returned null, which the list rendered as "No projects listed yet" and the project
 * page as "syncing with indexer".
 */
function gqlStrict<T>(query: string): Promise<T> {
  return gqlRequest<T>(query, undefined, { cache: 'no-store' })
}

async function gql<T>(query: string): Promise<T | null> {
  if (!GRAPHQL_URL) return null
  try {
    const res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      cache: 'no-store',
    })
    const data = await res.json()
    if (data.errors) {
      console.error('[forge/data] GraphQL errors:', JSON.stringify(data.errors))
    }
    if (!res.ok || !data.data) return null
    return (data.data as T) ?? null
  } catch (err) {
    console.error('[forge/data] GraphQL fetch error:', err)
    return null
  }
}

// ─── Fix 1: Batch-fetch oppose vault shares ──────────────────────────────────

/**
 * Total shares in oppose vaults for a list of counter_term_ids — one paged read
 * (lib/vault-positions.ts; the old one-shot read stopped at 100 rows). null = the read
 * FAILED: those projects' oppose is unknown, and so is every score computed from it.
 * It used to come back as an empty map, i.e. 0 oppose for every project.
 */
async function batchFetchForgeOpposeShares(
  counterTermIds: string[],
): Promise<Map<string, bigint> | null> {
  if (!counterTermIds.length) return new Map()
  return fetchVaultPositions(counterTermIds).then(sumSharesByVault).catch(() => null)
}

/** A project's oppose shares from that read: 0n with no counter-vault, null when the read failed. */
export function forgeOpposeWei(ctid: string | null | undefined, sums: ReadonlyMap<string, bigint> | null): bigint | null {
  if (!ctid) return 0n
  return sums ? (sums.get(ctid) ?? 0n) : null
}

// ─── Fix 2: Individual positions for detail view ─────────────────────────────

interface ForgePositionRow {
  address: string
  sharesWei: string
  /** When the position was opened; null = not read. */
  createdAt?: string | null
}

/**
 * Fetch individual staker positions for a project (support + oppose vaults).
 * Used only in fetchForgeProjectById — too heavy for the list view.
 */
async function fetchForgeProjectPositions(
  atomId: string,
  counterTermId: string | null,
): Promise<{ support: ForgePositionRow[]; oppose: ForgePositionRow[] }> {
  const buildQuery = (termId: string) => `
    {
      positions(
        where: {
          term_id: { _eq: "${termId}" }
          shares: { _gt: "0" }
        }
        limit: 50
        order_by: { shares: desc }
      ) {
        account { id }
        shares
        created_at
      }
    }
  `

  const toRows = (data: { positions: Array<{ account: { id: string }; shares: string; created_at?: string }> } | null): ForgePositionRow[] =>
    (data?.positions ?? [])
      .map(p => ({ address: p.account?.id ?? '', sharesWei: p.shares, createdAt: p.created_at ?? null }))
      .filter(p => p.address.length > 0)

  const [supportData, opposeData] = await Promise.all([
    gql<{ positions: Array<{ account: { id: string }; shares: string }> }>(buildQuery(atomId)),
    counterTermId
      ? gql<{ positions: Array<{ account: { id: string }; shares: string }> }>(buildQuery(counterTermId))
      : Promise.resolve(null),
  ])

  return {
    support: toRows(supportData),
    oppose:  toRows(opposeData),
  }
}

// ─── Mapping ─────────────────────────────────────────────────────────────────

function atomToForgeProject(
  atom: RawForgeAtom,
  /** null = the oppose read failed: the scores are unknown (null), never computed on 0 oppose. */
  opposeWei: bigint | null = 0n,
  positions?: { support: ForgePositionRow[]; oppose: ForgePositionRow[] },
): ForgeProject | null {
  // Two-atom arch: prefer JSON from [related to] metadata atom; fall back to atom.data
  // for old single-atom projects where atom.data IS the full JSON.
  const metaSource = atom.metadata_triple?.[0]?.object?.data ?? atom.data
  const meta = parseForgeAtomLabel(metaSource)
  if (!meta?.name) return null

  // The shared reading (lib/score-basis.ts stakeReadingOf): support from the aggregate,
  // oppose null when its read failed.
  const reading = stakeReadingOf({ positions_aggregate: atom.positions_aggregate as never, __opposeWei: opposeWei })
  const supportWei = reading.supportWei ?? 0n
  const uniqueStakers = atom.positions_aggregate?.aggregate?.count || 0

  // Fix 4: neutral price defaults for testnet (no historical price data)
  const currentPrice = 1
  const peakPrice    = 1

  // Fix 10: stableDays — how long supportRatio has been > 50%
  const knownOppose = reading.opposeWei ?? 0n // only used when reading.opposeWei != null
  const totalWei    = supportWei + knownOppose
  const supportRatio = totalWei > 0n ? Number(supportWei * 100n / totalWei) : 50
  const daysActive  = Math.max(0, Math.floor((Date.now() - new Date(atom.created_at).getTime()) / 86_400_000))
  const stableDays  = supportRatio > 50 ? daysActive : 0

  const completenessInput: ForgeProjectRegistrationInput = {
    name:         meta.name        ?? '',
    tagline:      meta.tagline     ?? '',
    description:  meta.description ?? '',
    category:     safeCategory(meta.category),
    stage:        safeStage(meta.stage),
    website:      meta.website,
    github:       meta.github,
    twitter:      meta.twitter,
    discord:      meta.discord,
    demo:         meta.demo,
    teamSize:     meta.teamSize,
    isAnonymous:  meta.isAnonymous  ?? false,
    isOpenSource: meta.isOpenSource ?? false,
    license:      meta.license,
    techStack:    meta.techStack    ?? [],
    usesFeeProxy: meta.usesFeeProxy ?? false,
    hasMCPServer: meta.hasMCPServer ?? false,
    hasAPI:       meta.hasAPI       ?? false,
  }

  const completeness = calculateForgeCompleteness(completenessInput).percentage

  // Fix 2: map positions to scoring format
  const supportPositions = (positions?.support ?? []).map(p => ({
    account_id: p.address,
    shares: (() => { try { return BigInt(p.sharesWei) } catch { return 0n } })(),
  }))
  const opposePositions = (positions?.oppose ?? []).map(p => ({
    account_id: p.address,
    shares: (() => { try { return BigInt(p.sharesWei) } catch { return 0n } })(),
  }))

  const scoring = reading.opposeWei === null ? null : calculateForgeTrustScore({
    supportStakeWei:  supportWei,
    opposeStakeWei:   reading.opposeWei,  // Fix 1: real oppose
    uniqueStakers,
    currentPrice,
    peakPrice,
    stableDays,
    supportPositions,             // Fix 2: real positions → real diversity weight
    opposePositions,
  })

  const counterTermId = atom.type_triple?.[0]?.counter_term_id ?? null

  return {
    id:                atom.term_id,
    atomId:            atom.term_id,
    registeredAt:      atom.created_at,
    // Etap 12h: the registrant, never the FeeProxy (creator_id of every atom written through it). A direct
    // write names its own creator; through the FeeProxy it is the position opened with the atom. Unknown: null.
    registrantAddress: atom.creator?.id && atom.creator.id.toLowerCase() !== FEE_PROXY_ADDRESS.toLowerCase()
      ? atom.creator.id
      : registrantOf(atom.term_id, atom.created_at, (positions?.support ?? []).map((p) => ({ term_id: atom.term_id, account_id: p.address, created_at: p.createdAt })))?.wallet ?? null,
    name:              completenessInput.name,
    tagline:           completenessInput.tagline,
    description:       completenessInput.description,
    category:          completenessInput.category,
    stage:             completenessInput.stage,
    website:           completenessInput.website,
    github:            completenessInput.github,
    twitter:           completenessInput.twitter,
    discord:           completenessInput.discord,
    demo:              completenessInput.demo,
    teamSize:          completenessInput.teamSize,
    isAnonymous:       completenessInput.isAnonymous,
    isOpenSource:      completenessInput.isOpenSource,
    license:           completenessInput.license,
    techStack:         completenessInput.techStack ?? [],
    usesFeeProxy:      completenessInput.usesFeeProxy,
    hasMCPServer:      completenessInput.hasMCPServer,
    hasAPI:            completenessInput.hasAPI,
    completeness,
    // null when the oppose read failed — unknown, never a score computed on 0 oppose.
    trustScore:        scoring?.trustScore ?? null,
    compositeScore:    scoring?.compositeScore ?? null,
    finalScore:        scoring?.finalScore ?? null,
    stakerCount:       uniqueStakers,
    totalStaked:       Number(supportWei) / 1e18,
    opposeStaked:      reading.opposeWei === null ? null : Number(reading.opposeWei) / 1e18,  // Fix 1
    evaluatorCount:    0,
    momentum:          scoring?.momentum ?? 'stable',
    sparklineData:     scoring ? buildSparkline([scoring.finalScore]) : [],
    daysActive,
    supportPositions:  positions?.support,
    opposePositions:   positions?.oppose,
    intuitionAtoms:    [],
    counterTermId,
  }
}

// Category label → FORGE_CATEGORY_LABELS lookup (used by categorylabel filtering)
export function getCategoryLabel(category: ForgeCategory): string {
  return FORGE_CATEGORY_LABELS[category]
}

// ─── Public API ─────────────────────────────────────────────────────────────────

const FORGE_ATOM_QUERY_FIELDS = `
  term_id
  data
  created_at
  creator { id }
  positions_aggregate { aggregate { count sum { shares } } }
  type_triple: as_subject_triples(
    where: {
      predicate: { label: { _eq: "is" } }
      object: { label: { _eq: "Intuition Project" } }
    }
    limit: 1
  ) {
    term_id
    counter_term_id
  }
  metadata_triple: as_subject_triples(
    where: {
      predicate: { term_id: { _eq: "${RELATED_TO_PREDICATE_ID}" } }
    }
    limit: 1
  ) {
    object { term_id data }
  }
`

/**
 * Fetch all IntuForge projects registered on-chain (unfiltered — includes
 * duplicate re-registrations of the same project). Internal: use
 * fetchForgeProjectsFromChain (deduped) or fetchForgeProjectsWithJunkInfo
 * (deduped + the folded duplicates, for audit/UI count surfaces).
 */
async function fetchAllForgeProjects(limit: number): Promise<ForgeProject[]> {
  const data = await gqlStrict<{ atoms: RawForgeAtom[] }>(`
    {
      atoms(
        where: {
          as_subject_triples: {
            predicate: { label: { _eq: "is" } }
            object: { label: { _eq: "Intuition Project" } }
          }
        }
        order_by: { created_at: desc }
        limit: ${limit}
      ) {
        ${FORGE_ATOM_QUERY_FIELDS}
      }
    }
  `)

  if (!data?.atoms?.length) return []

  // Fix 1: batch-fetch oppose vault shares for all projects in one query
  const counterTermIds = data.atoms
    .map(a => a.type_triple?.[0]?.counter_term_id)
    .filter((id): id is string => !!id)
  const opposeMap = await batchFetchForgeOpposeShares(counterTermIds)

  const projects: ForgeProject[] = []
  for (const atom of data.atoms) {
    const opposeWei = forgeOpposeWei(atom.type_triple?.[0]?.counter_term_id, opposeMap)
    const p = atomToForgeProject(atom, opposeWei)
    if (p) projects.push(p)
  }
  return projects
}

function toForgeCandidates(projects: readonly ForgeProject[]) {
  return projects.map(p => ({
    termId: p.id,
    label: p.name,
    stakerCount: p.stakerCount,
    totalStake: p.totalStaked,
    createdAt: p.registeredAt,
    original: p,
  }))
}

/**
 * Fetch all IntuForge projects registered on-chain, deduped: repeated
 * re-registrations of the same project (e.g. "Agent Score" x6) are folded
 * to one representative — see agent-junk-filter.ts. Throws when the read fails (never an
 * empty list for a failure).
 */
export async function fetchForgeProjectsFromChain(limit = 100): Promise<ForgeProject[]> {
  const all = await fetchAllForgeProjects(limit)
  return filterForgeProjects(toForgeCandidates(all)).kept
}

/** Same as fetchForgeProjectsFromChain, plus the folded duplicates (for `?includeJunk` / UI counts). */
export async function fetchForgeProjectsWithJunkInfo(limit = 100): Promise<{ kept: ForgeProject[]; junk: ForgeProject[]; junkFiltered: number }> {
  const all = await fetchAllForgeProjects(limit)
  const { kept, junk } = filterForgeProjects(toForgeCandidates(all))
  return { kept, junk: junk.map(j => j.item), junkFiltered: junk.length }
}

/**
 * Fetch a single IntuForge project by its atom term_id.
 * Includes individual positions for staker list + diversity weight.
 * Returns null if not found or not a forge project atom; throws when the read fails.
 */
export async function fetchForgeProjectById(id: string): Promise<ForgeProject | null> {
  if (!id || !id.startsWith('0x')) return null

  const data = await gqlStrict<{ atoms: RawForgeAtom[] }>(`
    {
      atoms(
        where: { term_id: { _eq: "${id}" } }
        limit: 1
      ) {
        ${FORGE_ATOM_QUERY_FIELDS}
      }
    }
  `)

  const atom = data?.atoms?.[0]
  if (!atom) return null

  const ctid = atom.type_triple?.[0]?.counter_term_id ?? null

  // Fix 1 + Fix 2: fetch oppose shares and individual positions in parallel
  const [opposeMap, positions] = await Promise.all([
    batchFetchForgeOpposeShares(ctid ? [ctid] : []),
    fetchForgeProjectPositions(id, ctid),
  ])

  return atomToForgeProject(atom, forgeOpposeWei(ctid, opposeMap), positions)
}
