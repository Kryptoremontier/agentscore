/**
 * The map's reads (Etap 16), on the server. Nothing new is asked of the indexer: who spoke about a
 * tool is the list's own cached read (`loadItems`, lib/items-list.ts), which holds every tool atom
 * anybody has spoken about, so one answer covers every address on the map. What a tool says it does
 * is read per source and kept (lib/item-category-read.ts), as on the list.
 */

import { loadItems } from './agents-page-data'
import { statementSides } from './agent-profile'
import { itemSections, itemTilesOf, type ItemsRead } from './item-tiles'
import { itemOfAddress, parseItemAddress } from './item-address'
import { lookupItemForServer } from './item-data'
import { categoryOfAddress } from './item-category-read'
import { encodeCategory, type CategoryView } from './item-category'
import { kindOfItem } from './shown-kind'
import { seedOfAddress } from './seed-items'
import { inMapOrder, type MapTool } from './map-tools'
import type { NamedTool } from './map-read'

/** At most this many tools of one repo or one pasted text are looked at. */
export const MAP_TOOLS_MAX = 300
/** Categories asked for at once, and how long the map waits for all of them: a late one is `unread`, and kept for the next visitor. */
const CATEGORY_LANES = 12
const CATEGORY_WAIT_MS = 6_000

/**
 * What this process has just been told, so the home page's three maps (250 tools, worked out again
 * every few minutes) do not go to the shared cache for each. A category that was not read is not kept.
 */
const CATEGORY_KEPT_MS = 30 * 60_000
const CATEGORY_KEPT_MAX = 2_000
const known = new Map<string, { at: number; view: CategoryView }>()
const ask = async (address: string): Promise<CategoryView> => {
  const had = known.get(address)
  if (had && Date.now() - had.at < CATEGORY_KEPT_MS) return had.view
  const view = await categoryOfAddress(address)
  if (known.size >= CATEGORY_KEPT_MAX) known.clear()
  if (view.status !== 'unread') known.set(address, { at: Date.now(), view })
  return view
}

async function categories(addresses: readonly string[]): Promise<Map<string, CategoryView>> {
  const out = new Map<string, CategoryView>()
  const todo = [...addresses]
  const lane = async () => {
    for (let a = todo.shift(); a !== undefined; a = todo.shift()) out.set(a, await ask(a))
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([Promise.all(Array.from({ length: CATEGORY_LANES }, lane)), new Promise((r) => { timer = setTimeout(r, CATEGORY_WAIT_MS) })])
  clearTimeout(timer)
  todo.length = 0
  return out
}

/** The list's read, or null when it failed: every tool is then unread. */
const readItemsOrNull = () => loadItems().catch(() => null)

/**
 * An address a person pasted is never passed on to a registry (Etap 17): only an address on our own
 * list may be (lib/seed-items.ts: it is public already, and we wrote it there ourselves). Anything
 * else from a paste could be a private package's name, and asking npm, PyPI or GitHub about it would
 * tell them that name.
 */
export const mayAskRegistry = (address: string, pasted: boolean): boolean => !pasted || seedOfAddress(address) !== null

/**
 * The named tools with what is known about each, in the map's order. `pasted`: the addresses came
 * from a person's own text, so what each says it does is read only for the ones on our list; the
 * others are marked `asked: false` and keep no category at all.
 */
export async function mapToolsOf(named: readonly (NamedTool & { from?: string[] })[], now: number = Date.now(), pasted = false): Promise<MapTool[]> {
  const tools = named.slice(0, MAP_TOOLS_MAX)
  const [items, views] = await Promise.all([readItemsOrNull(), categories(tools.map((t) => t.address).filter((a) => mayAskRegistry(a, pasted)))])
  const all = tools.map((t) => (mayAskRegistry(t.address, pasted)
    ? toolOf(t.address, t.in, items, views.get(t.address) ?? { status: 'unread' }, now, t.from)
    : { ...toolOf(t.address, t.in, items, { status: 'none' }, now, t.from), asked: false as const }))
  // Two spellings of one repository are one tool once the list knows its atom.
  return inMapOrder(all.filter((t, i) => all.findIndex((x) => x.id === t.id) === i))
}

/** One address, with whoever spoke about it. */
export async function mapToolOf(address: string, now: number = Date.now()): Promise<MapTool> {
  const [items, view] = await Promise.all([readItemsOrNull(), categories([address])])
  return toolOf(address, null, items, view.get(address) ?? { status: 'unread' }, now)
}

function toolOf(address: string, namedIn: MapTool['in'], items: ItemsRead | null, view: CategoryView, now: number, from: string[] | null = null): MapTool {
  const item = itemOfAddress(address)
  // The list's own row when it has one, in any letter case: an atom that exists is never spelled again.
  const known = items?.items.find((i) => i.id === item.atomId) ?? items?.items.find((i) => i.address.toLowerCase() === address.toLowerCase())
  const seed = seedOfAddress(address)
  const id = known?.id ?? item.atomId
  const entries = items ? items.attestations[id] ?? items.attestations[id.toLowerCase()] ?? [] : null
  const tile = entries && known ? itemTilesOf({ items: [known], attestations: { [id]: entries } }, now)[0] : null
  return {
    id, address: known?.address ?? item.address, name: null, kind: kindOfItem({ kind: item.kind, group: seed?.group ?? null }), in: namedIn, from, listed: seed !== null,
    category: encodeCategory(view),
    people: items ? { for: tile?.people ?? 0, against: tile?.against ?? 0 } : null,
    sides: entries && entries.length > 0 ? statementSides(entries, now) : null,
  }
}

/** Which atom a statement about a tool goes on: the one that exists (in any letter case), or the one its address derives. */
export type ToolLookup =
  | { status: 'ready'; id: string; address: string }
  /** It came from a paste and is not on our list: nothing is asked of anyone until the person says so (Etap 17). */
  | { status: 'ask-first' }
  /** Its registry or GitHub says there is nothing there: no statement is ever made about a typo. */
  | { status: 'missing' }
  | { status: 'unread' }

/**
 * The lookup /check runs, for one tool on the map, before its dialog opens. `pasted`: the address came
 * from a person's text; unless it is on our list or the person has just asked for the lookup (`allowed`),
 * nothing is looked up: not the indexer, not a registry.
 */
export async function toolLookup(address: string, pasted = false, allowed = false): Promise<ToolLookup> {
  if (!allowed && !mayAskRegistry(address, pasted)) return { status: 'ask-first' }
  const answer = await lookupItemForServer(address).catch(() => null)
  if (answer?.status === 'atom' || answer?.status === 'no-atom') return { status: 'ready', id: answer.card.id, address: answer.card.item!.address }
  return { status: answer?.status === 'missing' ? 'missing' : 'unread' }
}

/** Every tool on the list, as the list shows them. null = the list couldn't be read. */
export async function wholeMap(now: number = Date.now()): Promise<MapTool[] | null> {
  const items = await readItemsOrNull()
  if (!items) return null
  const { spoken, quiet } = itemSections(itemTilesOf(items, now))
  const shown = [...spoken, ...quiet]
  const views = await categories(shown.map((t) => t.address))
  return shown.map((t) => toolOf(t.address, null, items, views.get(t.address) ?? { status: 'unread' }, now))
}

/** The addresses a browser sent (a pasted config, already reduced there): only ones the parser gives back unchanged. */
export function namedFromBrowser(raw: unknown): NamedTool[] | null {
  if (!Array.isArray(raw) || raw.length > MAP_TOOLS_MAX) return null
  const out: NamedTool[] = []
  for (const r of raw) {
    const t = r as { address?: unknown; in?: unknown } | null
    if (!t || typeof t.address !== 'string' || t.address.length > 300 || (t.in !== 'mcp' && t.in !== 'package' && t.in !== 'list')) return null
    const parsed = parseItemAddress(t.address)
    if (parsed.status !== 'item' || parsed.item.address !== t.address) return null
    out.push({ address: t.address, in: t.in })
  }
  return out
}
