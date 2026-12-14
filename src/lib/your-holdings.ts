/**
 * Everything a wallet holds, in one place (Etap 14, `/profile`). Hard rule of the etap: nobody is
 * left with a locked deposit. Every position the wallet holds, on any vault and any curve, is put in
 * exactly one of three blocks, each row with a way to redeem it:
 *
 *   said     a statement `<agent or tool> — is skilled in — <trust context>`: Trust (the triple's
 *            vault) or Against (its counter-triple), with the "Your early Trust" amounts;
 *   backing  capital on an agent's or a tool's own vault: its atom, or the older trust triple
 *            `<agent> — is trustworthy — …` (for) and its counter-triple (against);
 *   archive  everything else: older skill, claim and IntuForge vaults, and positions elsewhere on
 *            Intuition that AgentScore did not make.
 *
 * Rows come from the indexer (which vaults, which curve, what was put in); what a row holds and
 * what it pays now come from the chain (`getShares`, then `previewRedeem` on those shares). Every
 * amount on the page is `previewRedeem`; a read that fails leaves that row with no number and its
 * Redeem off. A row the chain says is empty is dropped (the indexer can lag a redemption, and keeps
 * some curve-2 rows with shares after a full exit).
 *
 * Redeeming goes straight to MultiVault (`redeemFromVault`, no FeeProxy, no fee, no gas override).
 * Classification is pure and tested on the five position shapes of Etap 12e.
 */

import { getAddress, type PublicClient } from 'viem'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN, type CanonicalDomainDef } from './canonical-domains'
import { APP_CONFIG } from './app-config'
import { TRUST_PREDICATE_TERM_ID } from './gql-filters'
import { itemOfAtom } from './item-address'
import { SEED_BY_ATOM_ID } from './seed-items'
import { kindOfItem, type ShownKind } from './shown-kind'
import { agentNameFromLabel } from './agent-card'
import { fetchAllRows, gqlRequest, type GqlRequest } from './gql-pager'
import { getMultiVaultAddress, redeemFromVault, type WriteConfig } from './intuition'
import { positionStarts, positionKey, type VaultEvent } from './trust-age'
import { fetchVaultHistory } from './vault-history'

// ─── The indexer's rows ──────────────────────────────────────────────────────────────────────────

export interface AtomRef { term_id: string; label: string | null; type?: string | null; data?: string | null }
export interface TripleRef {
  term_id: string
  counter_term_id: string | null
  subject: AtomRef | null
  predicate: { term_id: string; label: string | null } | null
  object: { term_id: string; label: string | null } | null
}
export interface IndexedHolding {
  term_id: string
  curve_id: string | number
  shares: string
  total_deposit_assets_after_total_fees: string | null
  total_redeem_assets_for_receiver: string | null
  term?: { type?: string | null; atom?: AtomRef | null; triple?: TripleRef | null } | null
}

// ─── What the page draws ─────────────────────────────────────────────────────────────────────────

export type HoldingBlock = 'said' | 'backing' | 'archive'
export type ArchiveKind = 'skill' | 'claim' | 'forge' | 'other'
export type HoldingSide = 'for' | 'against'

export interface HoldingSubject {
  id: string
  /** The name on screen: an agent's name, a tool's address. */
  name: string
  kind: ShownKind
  /** Its card. */
  href: string
}

export interface Holding {
  block: HoldingBlock
  /** `${vault}:${curve}`, lowercase. */
  key: string
  /** The vault the shares are in. */
  vaultId: `0x${string}`
  curveId: bigint
  /** For (the atom or the triple) or against (the counter-triple). On a statement: Trust or Against. */
  side: HoldingSide
  /** The indexer's shares (what made it a live row); the chain's replace them before anything is shown. */
  indexedShares: bigint
  /** tTRUST put in minus taken out (wei, never below zero); null = the indexer's amounts were not read. */
  putInWei: bigint | null
  /** said and backing: the agent or tool it is about. */
  subject: HoldingSubject | null
  /** said: the trust context. */
  context: CanonicalDomainDef | null
  /** said: the statement (its triple), whichever side the shares are on. */
  tripleId: `0x${string}` | null
  /** archive: what kind of older vault, and its words. */
  archiveKind: ArchiveKind | null
  label: string
  /** archive: where it opens, when it has a page. */
  href: string | null
}

export interface ClassifiedHoldings { said: Holding[]; backing: Holding[]; archive: Holding[] }

const CONTEXT_BY_ID: ReadonlyMap<string, CanonicalDomainDef> = new Map(CANONICAL_DOMAINS_REGISTRY.map((d) => [d.termId.toLowerCase(), d]))
const CONTEXT_ORDER: ReadonlyMap<string, number> = new Map(CANONICAL_DOMAINS_REGISTRY.map((d, i) => [d.termId.toLowerCase(), i]))
const SKILLED_IN = IS_SKILLED_IN.termId.toLowerCase()
const TRUSTWORTHY = TRUST_PREDICATE_TERM_ID.toLowerCase()

const big = (v: string | number | bigint | null | undefined): bigint | null => {
  if (typeof v === 'bigint') return v
  if (v == null || v === '') return null
  try { return BigInt(v) } catch { return null }
}
const hex = (id: string): `0x${string}` => (id.startsWith('0x') ? id : `0x${id}`) as `0x${string}`
const lower = (s: string | null | undefined) => (s ?? '').toLowerCase()

/** What a row put in and has not taken out (wei, never below zero); null when either amount was not read. */
export function putInOf(row: Pick<IndexedHolding, 'total_deposit_assets_after_total_fees' | 'total_redeem_assets_for_receiver'>): bigint | null {
  const d = big(row.total_deposit_assets_after_total_fees)
  const r = big(row.total_redeem_assets_for_receiver)
  if (d === null || r === null) return null
  return d > r ? d - r : 0n
}

const startsWithPrefix = (label: string | null | undefined, prefix: string) => !!label && label.toLowerCase().startsWith(prefix.toLowerCase())
const isAgentLabel = (label: string | null | undefined) => startsWithPrefix(label, APP_CONFIG.AGENT_PREFIX) || /^Agent:/i.test(label ?? '')
const isSkillLabel = (label: string | null | undefined) => startsWithPrefix(label, APP_CONFIG.SKILL_PREFIX) || /^Skill:/i.test(label ?? '')

function forgeName(atom: AtomRef | null | undefined): string | null {
  for (const raw of [atom?.data, atom?.label]) {
    if (!raw || raw[0] !== '{') continue
    try {
      const j = JSON.parse(raw) as { type?: unknown; name?: unknown }
      if (j?.type === 'IntuitionProject') return typeof j.name === 'string' && j.name.trim() ? j.name.trim() : 'IntuForge project'
    } catch { /* not JSON */ }
  }
  return null
}

/**
 * The agent or tool an atom is, when it is one: a tool named by its address (ARP's recipe), a
 * registry agent (the `Agent:` label, or an atom somebody has stated "is skilled in" or "is
 * trustworthy" about: `agentSubjects`). null = not one of ours.
 */
export function subjectOf(atom: AtomRef | null | undefined, agentSubjects: ReadonlySet<string>): HoldingSubject | null {
  if (!atom?.term_id) return null
  const id = atom.term_id
  const href = `/check/${id}`
  const item = atom.type != null && atom.data != null ? itemOfAtom({ term_id: id, label: atom.label, type: atom.type ?? null, data: atom.data ?? null }) : null
  if (item) {
    const seed = SEED_BY_ATOM_ID.get(id.toLowerCase())
    return { id, name: item.address, kind: kindOfItem({ kind: item.kind, group: seed?.group ?? null }), href }
  }
  if (isAgentLabel(atom.label) || agentSubjects.has(lower(id))) {
    return { id, name: agentNameFromLabel(atom.label), kind: 'agent', href }
  }
  return null
}

function plainName(atom: AtomRef | { term_id: string; label: string | null } | null | undefined): string {
  if (!atom) return '—'
  const forge = forgeName(atom as AtomRef)
  if (forge) return forge
  const label = atom.label?.trim()
  if (!label || label === 'json object') return `${atom.term_id.slice(0, 10)}…`
  if (isAgentLabel(label)) return agentNameFromLabel(label)
  if (isSkillLabel(label)) return label.replace(/^Skill:(?:\w+:)?\s*/i, '').split(' - ')[0].trim() || label
  return label
}

/**
 * Put every live row in its block. Pure. A row with no shares (left after a full exit), an
 * unreadable vault or curve, or no term is not a holding. Within a block: statements by subject
 * then the registry's context order, Trust before Against; backing by name; the archive by kind
 * then name; then the curve.
 */
export function classifyHoldings(rows: readonly (IndexedHolding | null | undefined)[], agentSubjects: ReadonlySet<string> = new Set()): ClassifiedHoldings {
  const byKey = new Map<string, Holding>()
  for (const row of rows ?? []) {
    if (!row?.term_id) continue
    const shares = big(row.shares)
    const curveId = big(row.curve_id ?? 1)
    if (shares === null || curveId === null || shares <= 0n) continue
    const vault = row.term_id
    const key = `${lower(vault)}:${curveId}`
    const base = { key, vaultId: hex(vault), curveId, indexedShares: shares, putInWei: putInOf(row) }
    const prev = byKey.get(key)
    if (prev) { // one row per vault and curve; the indexer never sends two, but two add up
      byKey.set(key, { ...prev, indexedShares: prev.indexedShares + shares, putInWei: prev.putInWei === null || base.putInWei === null ? null : prev.putInWei + base.putInWei })
      continue
    }
    byKey.set(key, classifyOne(row, base, agentSubjects))
  }
  const all = [...byKey.values()]
  const by = (block: HoldingBlock) => all.filter((h) => h.block === block)
  const name = (h: Holding) => (h.subject?.name ?? h.label).toLowerCase()
  const said = by('said').sort((a, b) => name(a).localeCompare(name(b))
    || (CONTEXT_ORDER.get(lower(a.context?.termId)) ?? 0) - (CONTEXT_ORDER.get(lower(b.context?.termId)) ?? 0)
    || (a.side === b.side ? 0 : a.side === 'for' ? -1 : 1) || Number(a.curveId - b.curveId))
  const backing = by('backing').sort((a, b) => name(a).localeCompare(name(b)) || (a.side === b.side ? 0 : a.side === 'for' ? -1 : 1) || Number(a.curveId - b.curveId))
  const KIND_ORDER: Record<ArchiveKind, number> = { skill: 0, claim: 1, forge: 2, other: 3 }
  const archive = by('archive').sort((a, b) => KIND_ORDER[a.archiveKind ?? 'other'] - KIND_ORDER[b.archiveKind ?? 'other'] || name(a).localeCompare(name(b)) || Number(a.curveId - b.curveId))
  return { said, backing, archive }
}

type Base = Pick<Holding, 'key' | 'vaultId' | 'curveId' | 'indexedShares' | 'putInWei'>

function classifyOne(row: IndexedHolding, base: Base, agentSubjects: ReadonlySet<string>): Holding {
  const empty = { subject: null, context: null, tripleId: null, archiveKind: null, href: null } as const
  const atom = row.term?.atom ?? null
  const triple = row.term?.triple ?? null

  if (triple?.term_id) {
    const side: HoldingSide = lower(row.term_id) === lower(triple.counter_term_id) && lower(row.term_id) !== lower(triple.term_id) ? 'against' : 'for'
    const pred = lower(triple.predicate?.term_id)
    const subject = subjectOf(triple.subject, agentSubjects)
    const context = CONTEXT_BY_ID.get(lower(triple.object?.term_id)) ?? null
    const tripleId = hex(triple.term_id)
    if (pred === SKILLED_IN && context && subject) {
      return { ...base, ...empty, block: 'said', side, subject, context, tripleId, label: `${subject.name} · ${context.label}` }
    }
    if (pred === TRUSTWORTHY && subject) {
      return { ...base, ...empty, block: 'backing', side, subject, tripleId, label: subject.name }
    }
    const words = `${plainName(triple.subject)} ${triple.predicate?.label ?? '…'} ${plainName(triple.object as AtomRef)}`
    const forge = forgeName(triple.subject) !== null || /forge/i.test(triple.predicate?.label ?? '')
    if (forge) return { ...base, ...empty, block: 'archive', side, archiveKind: 'forge', tripleId, label: words, href: '/explore/intuforge' }
    const ours = subject !== null || isSkillLabel(triple.subject?.label) || isAgentLabel(triple.subject?.label)
    if (ours) return { ...base, ...empty, block: 'archive', side, archiveKind: 'claim', tripleId, label: words, href: '/claims' }
    return { ...base, ...empty, block: 'archive', side, archiveKind: 'other', tripleId, label: words }
  }

  if (atom?.term_id) {
    const subject = subjectOf(atom, agentSubjects)
    if (subject) return { ...base, ...empty, block: 'backing', side: 'for', subject, label: subject.name }
    if (isSkillLabel(atom.label)) {
      return { ...base, ...empty, block: 'archive', side: 'for', archiveKind: 'skill', label: plainName(atom), href: `/skills?open=${encodeURIComponent(atom.term_id)}` }
    }
    const forge = forgeName(atom)
    if (forge) return { ...base, ...empty, block: 'archive', side: 'for', archiveKind: 'forge', label: forge, href: `/explore/intuforge/${atom.term_id}` }
    return { ...base, ...empty, block: 'archive', side: 'for', archiveKind: 'other', label: plainName(atom) }
  }

  // A vault the indexer could not describe: still the wallet's, still redeemable.
  return { ...base, ...empty, block: 'archive', side: 'for', archiveKind: 'other', label: `${row.term_id.slice(0, 10)}…` }
}

// ─── Reads ───────────────────────────────────────────────────────────────────────────────────────

/** Our ceiling on one wallet's live rows (reported, never silent). The owner's test wallet: 289 (2026-12-14). */
export const HOLDINGS_MAX = 2_000

const ATOM_FIELDS = 'term_id label type data'
const HOLDINGS_QUERY = `
  query YourHoldings($wallet: String!, $limit: Int!, $offset: Int!) {
    positions(
      where: { account_id: { _eq: $wallet }, shares: { _gt: "0" } }
      order_by: { id: asc }
      limit: $limit
      offset: $offset
    ) {
      term_id
      curve_id
      shares
      total_deposit_assets_after_total_fees
      total_redeem_assets_for_receiver
      term {
        type
        atom { ${ATOM_FIELDS} }
        triple {
          term_id
          counter_term_id
          subject { ${ATOM_FIELDS} }
          predicate { term_id label }
          object { term_id label }
        }
      }
    }
  }
`
const HOLDINGS_COUNT = `
  query YourHoldingsCount($wallet: String!) {
    positions_aggregate(where: { account_id: { _eq: $wallet }, shares: { _gt: "0" } }) { aggregate { count } }
  }
`
const AGENT_SUBJECTS_QUERY = `
  query YourHoldingsAgents($ids: [String!]!, $preds: [String!]!) {
    triples(where: { subject_id: { _in: $ids }, predicate_id: { _in: $preds } }, limit: 250) { subject_id }
  }
`

export interface HoldingsIndex {
  holdings: ClassifiedHoldings
  /** true = the wallet has more live rows than we read (HOLDINGS_MAX): the page says so. */
  truncated: boolean
}

/** The wallet's live rows from the indexer, in their blocks. Throws on a failed read: `[]` is never "couldn't read". */
export async function readHoldingsIndex(wallet: string, request: GqlRequest = gqlRequest): Promise<HoldingsIndex> {
  const account = getAddress(wallet) // Hasura stores addresses checksummed
  const page = await fetchAllRows<IndexedHolding>({
    query: HOLDINGS_QUERY,
    field: 'positions',
    countQuery: HOLDINGS_COUNT,
    countField: 'positions_aggregate',
    variables: { wallet: account },
    pageSize: 100,
    maxRows: HOLDINGS_MAX,
    request,
  })
  // Which atoms are agents by what people said about them (not by a label): one level, never a deep join.
  const ids = new Set<string>()
  for (const r of page.rows) {
    if (r?.term?.atom?.term_id) ids.add(r.term.atom.term_id)
    if (r?.term?.triple?.subject?.term_id) ids.add(r.term.triple.subject.term_id)
  }
  const agentSubjects = new Set<string>()
  const list = [...ids]
  for (let at = 0; at < list.length; at += 200) {
    const { triples } = await request<{ triples: Array<{ subject_id: string }> }>(AGENT_SUBJECTS_QUERY, {
      ids: list.slice(at, at + 200),
      preds: [IS_SKILLED_IN.termId, TRUST_PREDICATE_TERM_ID],
    })
    for (const t of triples ?? []) if (t?.subject_id) agentSubjects.add(t.subject_id.toLowerCase())
  }
  return { holdings: classifyHoldings(page.rows, agentSubjects), truncated: page.truncated === true }
}

export interface HoldingAmounts {
  /** The chain's shares on this vault and curve; null = not read. */
  shares: bigint | null
  /** What the contract pays for all of them now (`previewRedeem`, after fees); null = not read. */
  valueWei: bigint | null
}

export interface AmountReadDeps {
  /** One answer per ref, in order; null = that read failed. Throws only when nothing could be asked. */
  getShares: (account: `0x${string}`, refs: ReadonlyArray<{ vaultId: `0x${string}`; curveId: bigint }>) => Promise<Array<bigint | null>>
  previewRedeem: (refs: ReadonlyArray<{ vaultId: `0x${string}`; curveId: bigint; shares: bigint }>) => Promise<Array<bigint | null>>
}

const CHUNK = 60

const SHARES_ABI = [{ type: 'function', name: 'getShares', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }, { name: 'termId', type: 'bytes32' }, { name: 'curveId', type: 'uint256' }], outputs: [{ name: '', type: 'uint256' }] }] as const
const PREVIEW_ABI = [{ type: 'function', name: 'previewRedeem', stateMutability: 'view', inputs: [{ name: 'termId', type: 'bytes32' }, { name: 'curveId', type: 'uint256' }, { name: 'shares', type: 'uint256' }], outputs: [{ name: 'assetsAfterFees', type: 'uint256' }, { name: 'sharesUsed', type: 'uint256' }] }] as const

/** The contract's reads, batched (multicall, failures per call). */
export function contractAmountDeps(publicClient: PublicClient): AmountReadDeps {
  const address = getMultiVaultAddress(publicClient.chain?.id)
  return {
    getShares: async (account, refs) => {
      const out: Array<bigint | null> = []
      for (let at = 0; at < refs.length; at += CHUNK) {
        const chunk = refs.slice(at, at + CHUNK)
        const res = await publicClient.multicall({
          allowFailure: true,
          contracts: chunk.map((r) => ({ address, abi: SHARES_ABI, functionName: 'getShares' as const, args: [account, r.vaultId, r.curveId] as const })),
        }).catch(() => chunk.map(() => ({ status: 'failure' as const })))
        for (const x of res) out.push(x.status === 'success' && typeof x.result === 'bigint' ? x.result : null)
      }
      return out
    },
    previewRedeem: async (refs) => {
      const out: Array<bigint | null> = []
      for (let at = 0; at < refs.length; at += CHUNK) {
        const chunk = refs.slice(at, at + CHUNK)
        const res = await publicClient.multicall({
          allowFailure: true,
          contracts: chunk.map((r) => ({ address, abi: PREVIEW_ABI, functionName: 'previewRedeem' as const, args: [r.vaultId, r.curveId, r.shares] as const })),
        }).catch(() => chunk.map(() => ({ status: 'failure' as const })))
        for (const x of res) {
          const v = x.status === 'success' ? (x.result as readonly [bigint, bigint] | undefined)?.[0] : undefined
          out.push(typeof v === 'bigint' ? v : null)
        }
      }
      return out
    },
  }
}

/**
 * What each holding holds and pays now, from the chain. A holding the chain says is empty is gone
 * from the answer (the indexer lagged); one whose shares were not read stays, with no number.
 */
export async function readHoldingAmounts(deps: AmountReadDeps, account: `0x${string}`, holdings: readonly Holding[]): Promise<Map<string, HoldingAmounts>> {
  const out = new Map<string, HoldingAmounts>()
  if (holdings.length === 0) return out
  const shares = await deps.getShares(account, holdings.map((h) => ({ vaultId: h.vaultId, curveId: h.curveId })))
  const held = holdings.map((h, i) => ({ h, shares: typeof shares[i] === 'bigint' ? shares[i] as bigint : null }))
  const toPreview = held.filter((x) => x.shares !== null && x.shares > 0n) as Array<{ h: Holding; shares: bigint }>
  const values = toPreview.length > 0 ? await deps.previewRedeem(toPreview.map((x) => ({ vaultId: x.h.vaultId, curveId: x.h.curveId, shares: x.shares }))) : []
  const valueOf = new Map(toPreview.map((x, i) => [x.h.key, typeof values[i] === 'bigint' ? values[i] as bigint : null]))
  for (const { h, shares: s } of held) {
    if (s === 0n) continue // the chain says nothing is left here
    out.set(h.key, { shares: s, valueWei: s === null ? null : valueOf.get(h.key) ?? null })
  }
  return out
}

/** The holdings the chain still has (drops the ones it says are empty). */
export function stillHeld(holdings: readonly Holding[], amounts: ReadonlyMap<string, HoldingAmounts>): Holding[] {
  return holdings.filter((h) => amounts.has(h.key))
}

/** Redeem is offered only with the shares and the preview read from the contract. */
export function canRedeemHolding(a: HoldingAmounts | undefined): boolean {
  return !!a && a.shares !== null && a.shares > 0n && a.valueWei !== null
}

/**
 * Since when the wallet has said each statement (epoch ms; lib/trust-age.ts: the first deposit after
 * the last full exit). Keyed by the vault. Throws on a failed read.
 */
export async function readStatementStarts(wallet: string, said: readonly Holding[], read: (ids: readonly string[]) => Promise<VaultEvent[]> = (ids) => fetchVaultHistory(ids)): Promise<Map<string, number | null>> {
  const vaults = [...new Set(said.map((h) => h.vaultId.toLowerCase()))]
  const out = new Map<string, number | null>()
  if (vaults.length === 0) return out
  const starts = positionStarts(await read(vaults))
  for (const v of vaults) out.set(v, starts.get(positionKey(v, wallet))?.since ?? null)
  return out
}

/** Redeem all of one holding, straight on MultiVault (no FeeProxy, no fee), to the signing wallet. */
export function redeemHolding(cfg: WriteConfig, vaultId: `0x${string}`, curveId: bigint, shares: bigint) {
  const account = cfg.walletClient.account?.address
  if (!account) throw new Error('No account address available')
  return redeemFromVault(cfg, vaultId, shares, account, curveId)
}
