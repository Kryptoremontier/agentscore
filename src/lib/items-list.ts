/**
 * The items the list shows (Etap 10b): the seed list (lib/seed-items.ts) and every tool atom
 * somebody has already trusted by its address, with who trusts each — read with the attestation
 * reader every agent uses (lib/attestation-reader.ts), so an item is counted by the same rule.
 *
 * Three reads, each to its end or the whole read fails (a partial answer is never stored):
 *  1. the subjects of `is skilled in` → trust-context triples that are tool atoms (the recipe's
 *     shape, lib/item-address.ts itemOfAtom): the tools people have spoken about, seeded or not;
 *  2. which seeds have their atom already (ARP made 26 of the 45; nothing here creates one);
 *  3. the attestations on all of them.
 *
 * What the page and /stats make of the answer is pure and browser-safe: lib/item-tiles.ts.
 */

import { gqlRequest, fetchAllRows, SERVER_ROW_CAP, type GqlRequest } from './gql-pager'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from './canonical-domains'
import { fetchAttestationsForSubjects, type AttestedEntry } from './attestation-reader'
import { itemOfAtom, type ItemAtomRow } from './item-address'
import { SEED_ENTRIES, SEED_BY_ATOM_ID } from './seed-items'
import type { ItemsRead, ListedItem } from './item-tiles'

/** Our ceiling for the tool atoms people have spoken about; reaching it fails the read, never hides rows. */
const SPOKEN_TRIPLES_MAX = 5_000

const serverRequest: GqlRequest = (query, variables) => gqlRequest(query, variables, { cache: 'no-store' })

/** The tool atoms that are the subject of at least one trust triple. Throws when not read to the end. */
async function readSpokenToolAtoms(request: GqlRequest): Promise<ItemAtomRow[]> {
  const where = '{ predicate_id: { _eq: $pred }, object_id: { _in: $buckets }, subject: { type: { _eq: "Thing" } } }'
  const page = await fetchAllRows<{ subject: ItemAtomRow | null }>({
    query: `
      query ItemTrustTriples($pred: String!, $buckets: [String!]!, $limit: Int!, $offset: Int!) {
        triples(where: ${where}, order_by: { term_id: asc }, limit: $limit, offset: $offset) {
          subject { term_id label type data created_at }
        }
      }
    `,
    field: 'triples',
    countQuery: `
      query ItemTrustTripleCount($pred: String!, $buckets: [String!]!) {
        triples_aggregate(where: ${where}) { aggregate { count } }
      }
    `,
    countField: 'triples_aggregate',
    variables: { pred: IS_SKILLED_IN.termId, buckets: CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId) },
    pageSize: SERVER_ROW_CAP.triples,
    maxRows: SPOKEN_TRIPLES_MAX,
    request,
  })
  if (page.truncated !== false) throw new Error('item trust triples not read to the end')
  const seen = new Map<string, ItemAtomRow>()
  for (const t of page.rows) if (t.subject?.term_id) seen.set(t.subject.term_id.toLowerCase(), t.subject)
  return [...seen.values()]
}

/** The seeds whose atom exists (their derived ids, lowercased). Throws when the read fails. */
export async function readSeedAtomIds(request: GqlRequest = serverRequest): Promise<Set<string>> {
  const ids = SEED_ENTRIES.map((s) => s.item.atomId)
  const data = await request<{ atoms: Array<{ term_id: string }> }>(
    `query SeedItemAtoms($ids: [String!]!) { atoms(where: { term_id: { _in: $ids } }, limit: ${SERVER_ROW_CAP.atoms}) { term_id } }`,
    { ids },
  )
  return new Set((data.atoms ?? []).map((a) => a.term_id.toLowerCase()))
}

export interface ItemsReadDeps {
  request?: GqlRequest
  attestations?: typeof fetchAttestationsForSubjects
}

/** The whole read. Throws on any failed or cut-off part. */
export async function readItems(deps: ItemsReadDeps = {}): Promise<ItemsRead> {
  const request = deps.request ?? serverRequest
  const [spoken, seedAtoms] = await Promise.all([readSpokenToolAtoms(request), readSeedAtomIds(request)])
  const items: ListedItem[] = SEED_ENTRIES.map((s) => ({
    id: s.item.atomId, address: s.address, kind: s.item.kind, group: s.group, atom: seedAtoms.has(s.item.atomId.toLowerCase()),
  }))
  for (const row of spoken) {
    const item = itemOfAtom(row)
    // Not a tool atom (an agent's atom, a free label): the agents' own reads list it.
    if (!item || SEED_BY_ATOM_ID.has(item.atomId.toLowerCase())) continue
    items.push({ id: item.atomId, address: item.address, kind: item.kind, group: null, atom: true })
  }
  const bySubject = await (deps.attestations ?? fetchAttestationsForSubjects)(items.map((i) => i.id))
  const attestations: Record<string, AttestedEntry[]> = {}
  for (const [id, entries] of bySubject) if (entries.length > 0) attestations[id] = entries
  return { items, attestations }
}
