/**
 * Server reads for "Check an agent" (Etap 7 Run B; the lookups are lib/check-agent.ts). Everything
 * comes from what the /agents page already reads through the shared complete-reads cache: its one
 * answer (getAgentsPageData — both corpora, attestations, each part's age) and, for an ERC-8004
 * id only, the cached cohort's identity links. A failed read is `unread`, never "not found".
 */

import { getAgentsPageData } from './agents-page-data'
import { agentsPageView, type AgentsPagePayload, type AgentsPageView } from './agents-page-types'
import { loadErc8004Cohort } from './api-data'
import { bestContextFor, checkCardOf, parseCheckQuery, resolveCheckQuery, type CheckCard, type CheckResolution } from './check-agent'
import type { TrustContext } from './trust-contexts'
import { ensNameOf, parseItemAddress } from './item-address'
import { itemCardById, lookupItemForServer, type ItemAnswer } from './item-data'

async function snapshot(): Promise<{ payload: AgentsPagePayload; view: AgentsPageView } | null> {
  const payload = await getAgentsPageData().catch(() => null)
  if (!payload) return null
  const view = agentsPageView(payload)
  return view.unreachable ? null : { payload, view }
}

type Snapshot = NonNullable<Awaited<ReturnType<typeof snapshot>>>

/** One resolver for /check, the badge and the trust gate: the snapshot, the ERC-8004 identity links when asked for, the lookup. */
async function resolve(raw: string | null | undefined, opts: { exactName?: boolean } = {}): Promise<{ resolution: CheckResolution; snap: Snapshot | null }> {
  const q = parseCheckQuery(raw)
  if (q.kind === 'empty') return { resolution: { status: 'empty' }, snap: null }
  const snap = await snapshot()
  if (!snap) return { resolution: { status: 'unread' }, snap: null }
  const identities = q.kind === 'erc8004'
    ? await loadErc8004Cohort().then((c) => c.agents.map((a) => ({ termId: a.termId, caipIdentity: a.caipIdentity })), () => null)
    : null
  return { resolution: resolveCheckQuery(q, snap.view, identities, opts), snap }
}

export interface CheckLookup {
  resolution: CheckResolution
  /** The card when the box names exactly one agent, or one item whose atom exists. */
  card: CheckCard | null
  /**
   * Etap 10b — the box held an address and no card at a permalink came of it: nobody has said
   * anything yet (no atom), the fixed host knows no such thing, or we can't use the address.
   * null = the box held no address, or the address has its card (`card`).
   */
  address: Exclude<ItemAnswer, { status: 'atom' }> | null
  /** Etap 16 — the box held an ENS name: a person, not a tool. Whose wallet it is: lib/person-by-name.ts. */
  person?: string
}

/** A host with nothing after it (`cursor.com`, `node.js`): it may be an agent's name. */
function bareHost(raw: string): boolean {
  const parsed = parseItemAddress(raw)
  return parsed.status === 'item' && !parsed.item.address.includes('/') && !parsed.item.address.includes('?')
}

/**
 * What the box resolves to. An address (Etap 10b) is an item: its atom id is derived from it and
 * read; a host alone is first looked for among agent names. Anything else is the agent lookup —
 * and an atom id that is no agent may still be a tool atom. `exactName` (the trust gate, Etap 13):
 * a name is matched whole, never by a part of it.
 */
export async function checkLookup(raw: string | null | undefined, opts: { exactName?: boolean } = {}): Promise<CheckLookup> {
  const text = (raw ?? '').trim()
  const person = ensNameOf(text)
  if (person) return { resolution: { status: 'not-found', query: { kind: 'name', name: person } }, card: null, address: null, person }
  const shape = parseItemAddress(text).status
  if (shape !== 'not-an-address') {
    if (bareHost(text)) {
      const byName = await resolve(text, opts)
      if (byName.resolution.status === 'found' || byName.resolution.status === 'choose') {
        const { resolution, snap } = byName
        return { resolution, card: snap && resolution.status === 'found' ? checkCardOf(resolution.id, snap.payload, snap.view) : null, address: null }
      }
    }
    const answer = await lookupItemForServer(text)
    if (answer?.status === 'atom') return { resolution: { status: 'found', id: answer.card.id }, card: answer.card, address: null }
    if (answer?.status === 'unread') return { resolution: { status: 'unread' }, card: null, address: null }
    if (answer) return { resolution: { status: 'not-found', query: { kind: 'name', name: text } }, card: null, address: answer }
  }
  const { resolution, snap } = await resolve(text, opts)
  if (snap && resolution.status === 'found') return { resolution, card: checkCardOf(resolution.id, snap.payload, snap.view), address: null }
  // An atom id the agent list does not hold (or could not be read): a tool atom is read on its own.
  const q = parseCheckQuery(text)
  if (q.kind === 'termId' && (resolution.status === 'not-found' || resolution.status === 'unread')) {
    const card = await itemCardById(q.termId)
    if (typeof card !== 'string') return { resolution: { status: 'found', id: card.id }, card, address: null }
    if (card === 'unread') return { resolution: { status: 'unread' }, card: null, address: null }
  }
  return { resolution, card: null, address: null }
}

/**
 * The trust gate's id (Etap 9): the same resolver, with names matched whole — an ERC-8004
 * `chain:id` or its CAIP form, the wallet that registered the agent, or an exact name. (A term id
 * never comes here: the gate reads it directly, as before.) A failed read is `unread`.
 */
export async function resolveGateId(raw: string): Promise<CheckResolution> {
  return (await resolve(raw, { exactName: true }).catch(() => ({ resolution: { status: 'unread' as const } }))).resolution
}

/** The card for one agent id; `unread` when the list couldn't be read, `not-found` when it holds no such agent. */
export async function checkCard(id: string): Promise<CheckCard | 'unread' | 'not-found'> {
  const { resolution, card } = await checkLookup(id)
  if (card) return card
  return resolution.status === 'unread' ? 'unread' : 'not-found'
}

/**
 * The trust context a builder's link starts with (Etap 9, check-agent.ts bestContextFor). An
 * ERC-8004 agent nobody trusts yet → its declared domains, from the cached cohort; that read
 * failing only means no suggestion (null — the person picks), never a guessed context.
 */
export async function builderContext(card: Pick<CheckCard, 'id' | 'origin' | 'attesters'>): Promise<TrustContext | null> {
  const fromPeople = bestContextFor(card.attesters, null)
  // An item declares nothing to us: with nobody yet, the person picks.
  if (fromPeople || card.origin !== 'erc8004') return fromPeople
  const declared = await loadErc8004Cohort().then((c) => c.agents.find((a) => a.termId === card.id)?.declaredDomains ?? null, () => null)
  return bestContextFor(null, declared)
}
