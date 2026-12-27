/**
 * Server reads for an item named by its address (Etap 10b): a tool or agent a person actually uses.
 *
 * The atom id is derived from the address (lib/item-address.ts, ARP's recipe); this module reads
 * whether that atom exists and who trusts it, with the attestation reader every agent uses. One
 * tool = one atom: before anything new is derived, an existing atom of the same address in another
 * letter case is looked for and used (plan §5.3) — an atom that exists is never re-spelled.
 *
 * Nothing here fetches an address a person typed. Whether the thing exists is asked of GitHub, npm
 * or PyPI only (lib/item-existence.ts). A failed read is `unread`, never "nobody".
 */

import { gqlRequest } from './gql-pager'
import { loadSubjectAttestations } from './api-data'
import { readWithFreshness, recordLiveRead } from './server-cache'
import { itemCardOf, type CheckCard } from './check-agent'
import {
  ilikeExact, itemOfAddress, itemOfAtom, parseItemAddress,
  type ItemAddress, type ItemAtomRow, type ItemExistenceRef, type ItemKind, type ItemUnusableReason,
} from './item-address'
import { checkItemExists, type ItemExistence } from './item-existence'
import { SEED_BY_LOWER } from './seed-items'

/** What the box's address came to. */
export type ItemAnswer =
  /** The atom exists: the card, at /check/<atomId>. */
  | { status: 'atom'; card: CheckCard }
  /** No atom yet, and nothing says the address is wrong. `checked`: a fixed host confirmed it exists; false = a kind we never fetch. */
  | { status: 'no-atom'; card: CheckCard; checked: boolean }
  /** The fixed host says there is nothing at this address: a typo never becomes an atom. */
  | { status: 'missing'; address: string; kind: ItemKind; host: ItemExistenceRef['host'] }
  /** The fixed host did not answer: we can't say, and nothing is created on a guess. */
  | { status: 'unchecked'; address: string; kind: ItemKind; host: ItemExistenceRef['host'] }
  | { status: 'unusable'; input: string; reason: ItemUnusableReason }
  /** Our own read of the atom failed. */
  | { status: 'unread' }

const ATOM_COLUMNS = 'term_id label type data created_at'

/**
 * The tool atoms of one address, in any letter case: the atom of exactly this spelling first, then
 * the oldest. Only atoms with the recipe's shape (itemOfAtom). Throws when the read fails.
 */
export async function readItemAtoms(item: Pick<ItemAddress, 'address' | 'atomId'>): Promise<ItemAddress[]> {
  const data = await gqlRequest<{ atoms: ItemAtomRow[] }>(
    `query ItemAtoms($id: String!, $label: String!) {
      atoms(where: { _or: [{ term_id: { _eq: $id } }, { type: { _eq: "Thing" }, label: { _ilike: $label } }] }, order_by: { created_at: asc }, limit: 25) { ${ATOM_COLUMNS} }
    }`,
    { id: item.atomId, label: ilikeExact(item.address) },
  )
  const items = (data.atoms ?? []).map(itemOfAtom).filter((i): i is ItemAddress => i !== null)
  return [...items.filter((i) => i.atomId === item.atomId), ...items.filter((i) => i.atomId !== item.atomId)]
}

/** The tool atom with this id; null = no such atom, or an atom that is not a tool atom. Throws when the read fails. */
export async function readItemAtomById(id: string): Promise<ItemAddress | null> {
  const data = await gqlRequest<{ atoms: ItemAtomRow[] }>(
    `query ItemAtomById($id: String!) { atoms(where: { term_id: { _eq: $id } }, limit: 1) { ${ATOM_COLUMNS} } }`,
    { id },
  )
  const row = data.atoms?.[0]
  return row ? itemOfAtom(row) : null
}

/** The card of an atom that exists: who trusts it, read as for any agent (the per-subject cached read). */
async function cardOfAtom(item: ItemAddress): Promise<CheckCard> {
  const { value: entries, freshness } = await readWithFreshness(async () => {
    recordLiveRead('item-atom', true)
    // Who trusts it couldn't be read → the card says so (no claim), never "nobody".
    return loadSubjectAttestations(item.atomId).catch(() => null)
  })
  return itemCardOf(item, entries, true, freshness)
}

/** The card of an address nobody has said anything about: no atom, so nobody — read just now. */
function cardWithoutAtom(item: ItemAddress): CheckCard {
  return itemCardOf(item, [], false, { dataAgeSeconds: 0, dataReadAt: new Date().toISOString() })
}

/** The item with the host's own spelling of its address (GitHub's letter case; a skill keeps its `?skill=`). */
function respelled(item: ItemAddress, canonical: string): ItemAddress {
  const skill = item.kind === 'github-skill' ? new URL(item.url).search : ''
  return itemOfAddress(`${canonical}${skill}`)
}

export interface ItemLookupDeps {
  readAtoms?: typeof readItemAtoms
  exists?: (ref: ItemExistenceRef) => Promise<ItemExistence>
  card?: typeof cardOfAtom
  /** Addresses we list ourselves (lib/seed-items.ts), lowercased → the listed spelling: known to exist, never asked again. */
  known?: ReadonlyMap<string, string>
}

/**
 * An address → its answer. Order: the atom (any letter case) → our own list → the fixed host.
 * A renamed or differently-cased repository is looked up again under GitHub's spelling, once.
 */
export async function lookupItem(raw: string, deps: ItemLookupDeps = {}): Promise<ItemAnswer | null> {
  const parsed = parseItemAddress(raw)
  // An ENS name is a person (lib/person-by-name.ts), never an item.
  if (parsed.status === 'not-an-address' || parsed.status === 'person') return null
  if (parsed.status === 'unusable') return { status: 'unusable', input: parsed.input, reason: parsed.reason }
  const readAtoms = deps.readAtoms ?? readItemAtoms
  const exists = deps.exists ?? checkItemExists
  const card = deps.card ?? cardOfAtom

  let item = parsed.item
  for (let pass = 0; pass < 2; pass++) {
    let atoms: ItemAddress[]
    try {
      atoms = await readAtoms(item)
    } catch {
      return { status: 'unread' }
    }
    if (atoms.length > 0) return { status: 'atom', card: await card(atoms[0]) }

    const listed = deps.known?.get(item.address.toLowerCase())
    if (listed) return { status: 'no-atom', card: cardWithoutAtom(listed === item.address ? item : itemOfAddress(listed)), checked: true }
    if (!item.existence) return { status: 'no-atom', card: cardWithoutAtom(item), checked: false }

    const answer = await exists(item.existence)
    if (answer.status !== 'exists') return { status: answer.status, address: item.address, kind: item.kind, host: item.existence.host }
    const canonical = answer.canonical ? respelled(item, answer.canonical) : item
    if (canonical.atomId === item.atomId) return { status: 'no-atom', card: cardWithoutAtom(item), checked: true }
    // Another letter case was already covered by the read above; another name (a renamed repository) was not.
    if (canonical.address.toLowerCase() === item.address.toLowerCase() || pass === 1) return { status: 'no-atom', card: cardWithoutAtom(canonical), checked: true }
    item = canonical
  }
  return { status: 'unread' }
}

/** The lookup every server surface runs (the /check page, the pin route): the same order, the same answers. */
export function lookupItemForServer(raw: string): Promise<ItemAnswer | null> {
  // An address on our own list is known to exist: its host is not asked, and it keeps the list's spelling.
  return lookupItem(raw, { known: SEED_BY_LOWER })
}

/** The card for an atom id that is a tool atom; `not-found` when it is not one. */
export async function itemCardById(id: string): Promise<CheckCard | 'unread' | 'not-found'> {
  let item: ItemAddress | null
  try {
    item = await readItemAtomById(id.toLowerCase())
  } catch {
    return 'unread'
  }
  return item ? cardOfAtom(item) : 'not-found'
}
