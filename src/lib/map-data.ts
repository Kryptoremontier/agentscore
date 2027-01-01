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
import { drawnOf, inMapOrder, shortName, type MapTool } from './map-tools'
import { npmPagesOf } from './map-families'
import { VIA_MAX, type NamedTool } from './map-read'
import { factsOfAddress, warmFacts } from './registry-facts-read'
import { PASTED_ASKS_REGISTRIES } from './paste-rule'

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

/**
 * What each address's registry warns about (Etap 17, run B), worst first, for the mark on the map. The
 * quick read: the registry document the category was just read from (no second request), GitHub's
 * "archived" for a repository, and OSV asked once for all of them together. Not the release dates and
 * not whether a repository is confirmed: the panel and the gate read those for one tool. An address
 * that is not here has no warning that was read; it is never called clean.
 *
 * The same npm document names the packages the latest version needs (`needs`): which of these tools go
 * together (lib/map-families.ts). Nothing is asked for it; a document that was not read names nothing.
 */
const WARNINGS_WAIT_MS = 4_000
type Asked = Pick<NamedTool, 'address' | 'via'>
interface Said { warnings: string[]; needs: string[] }
async function saidOf(tools: readonly Asked[], now: number): Promise<Map<string, Said>> {
  const out = new Map<string, Said>()
  const pages = new Set(tools.flatMap(npmPagesOf))
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    // Every registry document first, then every advisory question in one moment: OSV gets one request for all of them.
    warmFacts(tools.flatMap((t) => [t.address, ...(t.via ?? [])])).catch(() => {}).then(() => Promise.all(tools.map(async (t) => {
      // A package that belongs to a listed tool: its own registry page is asked, and its warning names it.
      const read = await Promise.all([t.address, ...(t.via ?? [])].map((page, i) => factsOfAddress(page, false, {}, now).then((f): Said => {
        const doc = f.parts?.doc
        return {
          warnings: f.warnings.map((w) => (i === 0 ? w.text : `${shortName(page)}: ${w.text}`)),
          // `?? []`: a document kept by the build before this one has no list.
          needs: doc?.source === 'npm' && doc.found ? (doc.needs ?? []).map((name) => `npmjs.com/package/${name}`) : [],
        }
      }).catch((): Said => ({ warnings: [], needs: [] }))))
      const own = npmPagesOf(t)
      const needs = [...new Set(read.flatMap((r) => r.needs))].filter((n) => pages.has(n) && !own.includes(n))
      const warnings = read.flatMap((r) => r.warnings)
      if (warnings.length > 0 || needs.length > 0) out.set(t.address, { warnings, needs })
    }))),
    new Promise((r) => { timer = setTimeout(r, WARNINGS_WAIT_MS) }),
  ])
  clearTimeout(timer)
  return new Map(out)
}

/** The list's read, or null when it failed: every tool is then unread. */
const readItemsOrNull = () => loadItems().catch(() => null)

/**
 * May a registry be asked about this address? One that was typed or read in a public repo: yes. One
 * from a person's own pasted text, which they left ticked: yes since run B (lib/paste-rule.ts), because
 * the box says so beside the ticks; an address on our own list always. With the rule switched back
 * (`asks` false) a pasted address that is not on our list is passed on to nobody: it could be a
 * private package's name, and asking npm, PyPI or GitHub about it would tell them that name.
 */
export const mayAskRegistry = (address: string, pasted: boolean, asks: boolean = PASTED_ASKS_REGISTRIES): boolean => !pasted || asks || seedOfAddress(address) !== null

/**
 * The named tools with what is known about each, in the map's order. `pasted`: the addresses came
 * from a person's own text, so what each says it does is read only for the ones on our list; the
 * others are marked `asked: false` and keep no category at all. `asGiven`: in the order they were
 * given (a list is its maker's order, never ours).
 */
export async function mapToolsOf(named: readonly (NamedTool & { from?: string[] })[], now: number = Date.now(), pasted = false, asGiven = false): Promise<MapTool[]> {
  const tools = named.slice(0, MAP_TOOLS_MAX)
  const askable = tools.filter((t) => mayAskRegistry(t.address, pasted))
  const [items, views] = await Promise.all([readItemsOrNull(), categories(askable.map((t) => t.address))])
  // After the categories: the registry documents are then kept, so this asks only OSV (and a package page named in `via`).
  const said = await saidOf(askable, now)
  const all = tools.map((t) => (mayAskRegistry(t.address, pasted)
    ? withSaid(toolOf(t.address, t.in, items, views.get(t.address) ?? { status: 'unread' }, now, t.from), said.get(t.address), t)
    : { ...toolOf(t.address, t.in, items, { status: 'none' }, now, t.from), asked: false as const }))
  // Two spellings of one repository are one tool once the list knows its atom.
  const once = all.filter((t, i) => all.findIndex((x) => x.id === t.id) === i)
  return asGiven ? once : inMapOrder(once)
}

/**
 * The same tools for a page that shows only the ones it draws (the home page, 2026-12-30): people and
 * the count are over all of them, and a registry is asked only about the drawn ones. Which are drawn
 * is worked out before anything is asked, from what needs no registry: who spoke, the kinds of
 * map-first.ts, our list, and the order they were read in. What a registry then says can only move a
 * drawn one forward, so the picture draws the ones that were asked about. The others stand as `unread`.
 */
export async function drawnToolsOf(named: readonly (NamedTool & { from?: string[] })[], now: number = Date.now()): Promise<MapTool[]> {
  const items = await readItemsOrNull()
  const all = named.slice(0, MAP_TOOLS_MAX).map((t) => ({ t, tool: toolOf(t.address, t.in, items, { status: 'unread' }, now, t.from) }))
  const once = all.filter(({ tool }, i) => all.findIndex((x) => x.tool.id === tool.id) === i)
  const drawn = new Set(drawnOf(inMapOrder(once.map((x) => x.tool))).map((t) => t.id))
  const asked = once.filter((x) => drawn.has(x.tool.id)).map((x) => x.t)
  const views = await categories(asked.map((t) => t.address))
  const said = await saidOf(asked, now)
  return inMapOrder(once.map(({ t, tool }) => (drawn.has(tool.id) ? withSaid({ ...tool, category: encodeCategory(views.get(t.address) ?? { status: 'unread' }) }, said.get(t.address), t) : tool)))
}

const withSaid = (tool: MapTool, said: Said | undefined, named?: Pick<NamedTool, 'via' | 'versions'>): MapTool => ({
  ...tool, ...(said?.warnings.length ? { warnings: said.warnings } : {}), ...(named?.via?.length ? { via: named.via } : {}), ...(said?.needs.length ? { needs: said.needs } : {}),
  ...(named?.versions && Object.keys(named.versions).length ? { versions: named.versions } : {}),
})

/** One address, with whoever spoke about it. */
export async function mapToolOf(address: string, now: number = Date.now()): Promise<MapTool> {
  const [items, view] = await Promise.all([readItemsOrNull(), categories([address])])
  return withSaid(toolOf(address, null, items, view.get(address) ?? { status: 'unread' }, now), (await saidOf([{ address }], now)).get(address))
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
  const said = await saidOf(shown.map((t) => ({ address: t.address })), now)
  return shown.map((t) => withSaid(toolOf(t.address, null, items, views.get(t.address) ?? { status: 'unread' }, now), said.get(t.address)))
}

/** The addresses a browser sent (a pasted config, already reduced there): only ones the parser gives back unchanged. */
export function namedFromBrowser(raw: unknown): NamedTool[] | null {
  if (!Array.isArray(raw) || raw.length > MAP_TOOLS_MAX) return null
  const out: NamedTool[] = []
  for (const r of raw) {
    const t = r as { address?: unknown; in?: unknown; via?: unknown } | null
    if (!t || typeof t.address !== 'string' || t.address.length > 300 || (t.in !== 'mcp' && t.in !== 'package' && t.in !== 'list')) return null
    const parsed = parseItemAddress(t.address)
    if (parsed.status !== 'item' || parsed.item.address !== t.address) return null
    // The package pages it was named by: only a registry page exactly as the parser writes it.
    if (t.via !== undefined && (!Array.isArray(t.via) || t.via.length > VIA_MAX)) return null
    const via: string[] = []
    for (const page of (t.via as unknown[] | undefined) ?? []) {
      if (typeof page !== 'string' || page.length > 300) return null
      const p = parseItemAddress(page)
      if (p.status !== 'item' || p.item.address !== page || (p.item.kind !== 'npm' && p.item.kind !== 'pypi')) return null
      via.push(page)
    }
    out.push({ address: t.address, in: t.in, ...(via.length ? { via } : {}) })
  }
  return out
}
