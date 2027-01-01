/**
 * The tools on the map (Etap 16), as data: which are drawn, in what order, and which lines join them.
 * Pure and browser-safe. Nobody is counted here: the people on a tool are what the list's own read
 * says (lib/items-list.ts, lib/item-tiles.ts), passed through.
 */

import type { StatementSides } from './agent-profile'
import { decodeCategory, type CategoryId, type CategoryView, type CategoryWire } from './item-category'
import { FIRST_KINDS, firstOf, scopeOf } from './map-first'
import type { NamedIn } from './map-read'
import { seedOfAddress } from './seed-items'
import type { ShownKind } from './shown-kind'

/** One tool on the map. */
export interface MapTool {
  /** The atom id its address derives, or the existing atom's own when the list knows it. */
  id: string
  address: string
  /** An agent's own name, when it has no address (an agent on the list); null = its address names it. */
  name: string | null
  kind: ShownKind
  /** Where the repo or the pasted text names it; null = it is here because it is on the list. */
  in: NamedIn | null
  /** The repo's files that name it, main folder first; null = it was not read in a repo. */
  from: string[] | null
  /** On our list (lib/seed-items.ts). */
  listed: boolean
  category: CategoryWire
  /** Everyone with a live statement, either side, as the list counts them. null = the read failed: unread, never nobody. */
  people: { for: number; against: number } | null
  /** Who said what, for the panel's People block. null = nobody, or not read (`people` says which). */
  sides: StatementSides | null
  /**
   * false = it came from a pasted text and is not on our list, so no registry was asked what it is
   * (Etap 17): its category is not "none", it was never looked for. Absent on every other tool.
   */
  asked?: false
  /**
   * What its registry warns about (Etap 17, run B; lib/registry-facts.ts), worst first. Absent = no
   * warning was read: never "no warning", and never read by a count or by the people's order.
   */
  warnings?: string[]
  /**
   * The package pages it was named by, when a package belongs to this listed tool (lib/map-read.ts
   * `via`): a registry is asked about each of them, and the panel says which one a warning is about.
   */
  via?: string[]
  /** The version the thing in the middle names, by package page (lib/map-read.ts `versions`): said beside what was checked, which is the latest. */
  versions?: Record<string, string>
  /**
   * The npm pages of other tools on this map that its latest version names as a dependency, from the
   * document its facts were read from (lib/map-families.ts): where it stands in the picture, nothing
   * else. Absent = it names none, or its document was not read.
   */
  needs?: string[]
}

/** The folders of a monorepo whose direct children are read too (lib/repo-read.ts), beside the ones the repo itself declares (Etap 17, lib/map-workspaces.ts). */
export const WORKSPACE_FOLDERS = ['apps', 'packages', 'services'] as const
/** Where some repos keep their packages instead (crewAI's `lib`, langgraph's `libs`): looked into only when the main folder names no tools. */
export const LIB_FOLDERS = ['lib', 'libs'] as const
const READ_FOLDERS: readonly string[] = [...WORKSPACE_FOLDERS, ...LIB_FOLDERS]
/** How many of their direct children are looked into: each is asked for the files we read by name. */
export const FOLDERS_MAX = 40
/** A folder of the repo's main folder: `apps`, or whichever the repo declares its packages in (`src`). */
export type WorkspaceFolder = string
/** The main folder's own files: the ones in it, and the two editors' configs that are kept in a folder of their own. */
const IN_MAIN = /^(?:[^/]+|\.cursor\/mcp\.json|\.vscode\/mcp\.json)$/
/** The folder of the main folder a repo's file is under; null = the main folder (`.cursor/mcp.json` is the main folder's own). */
export const folderOf = (file: string): WorkspaceFolder | null => (IN_MAIN.test(file) ? null : file.split('/')[0])
/** Only the repo's packages name it, not its main folder. */
export const onlyInFolders = (t: Pick<MapTool, 'from'>): boolean => !!t.from?.length && t.from.every((f) => folderOf(f) !== null)

/**
 * The headline's two numbers: what the main folder names, and what only the packages in its folders add.
 * `folders`: the ones that add, the usual ones first. With nothing in the main folder everything counts, and `allInFolders` says so.
 */
export function countedOf(tools: readonly Pick<MapTool, 'from'>[]): { main: number; more: number; folders: WorkspaceFolder[]; allInFolders: boolean } {
  const added = tools.filter(onlyInFolders)
  const named = [...new Set(added.flatMap((t) => t.from!.map(folderOf).filter((f): f is string => f !== null)))]
  const folders = [...READ_FOLDERS.filter((w) => named.includes(w)), ...named.filter((f) => !READ_FOLDERS.includes(f)).sort()]
  const allInFolders = added.length > 0 && added.length === tools.length
  return { main: allInFolders ? tools.length : tools.length - added.length, more: allInFolders ? 0 : added.length, folders, allInFolders }
}

/** Tools drawn around a repo; the list under the picture has all of them. */
export const DRAWN_MAX = 16

export const isSpoken = (t: Pick<MapTool, 'people'>): boolean => !!t.people && t.people.for + t.people.against > 0
/** Its registry warns about it (Etap 17, run B): it has the amber mark and a place in the picture. */
export const isWarned = (t: Pick<MapTool, 'warnings'>): boolean => !!t.warnings && t.warnings.length > 0

/** What stood first before run 1d, and still does inside "the rest": our list, then what declares a category itself, then the others. */
function mapRank(t: Pick<MapTool, 'in' | 'listed' | 'category'>): 0 | 1 | 2 | 3 {
  if (t.in === 'mcp') return 0
  if (t.listed) return 1
  return decodeCategory(t.category).status === 'declared' ? 2 : 3
}

/** [which part of the order it stands in, where in that part]: spoken about, what a registry warns about, then the kinds of map-first.ts, then the rest. */
function placeOf(t: MapTool, warnedFirst = true): [part: number, at: number] {
  const line = firstOf(t.address)
  // A config's MCP server and one on our list say what they are without a line of the table.
  const kind = t.in === 'mcp' || seedOfAddress(t.address)?.group === 'mcp' ? 'mcp' : line?.kind ?? null
  if (isSpoken(t)) return [0, mapRank(t)]
  if (warnedFirst && isWarned(t)) return [1, mapRank(t)]
  if (kind === null) return [2 + FIRST_KINDS.length, mapRank(t)]
  return [2 + FIRST_KINDS.indexOf(kind), t.in === 'mcp' ? -2 : line ? line.line : -1]
}

/**
 * The order (Etap 16, run 1d): what people spoke about, what a registry warns about (Etap 17, run B), model and agent SDKs, MCP, browser tools
 * (lib/map-first.ts), then the rest: our list, what declares a category, the others. Inside each part
 * what the main folder names goes before what only its apps, packages or services do, and equals keep
 * the order they were read in. Only an order: the counts never read it.
 */
export function inMapOrder<T extends MapTool>(tools: readonly T[], warnedFirst = true): T[] {
  return tools.map((t, i) => ({ t, i, f: onlyInFolders(t) ? 1 : 0, p: placeOf(t, warnedFirst) })).sort((a, b) => a.p[0] - b.p[0] || a.f - b.f || a.p[1] - b.p[1] || a.i - b.i).map((x) => x.t)
}

/**
 * The ones in the picture, from tools already in order. Packages of one npm scope
 * (`@modelcontextprotocol/*`) take one place, the first one's; the list under the picture has them
 * all. A tool somebody spoke about always has its own, and so does one its registry warns about.
 */
export function drawnOf<T extends Pick<MapTool, 'address' | 'people' | 'warnings'>>(ordered: readonly T[], max: number = DRAWN_MAX): T[] {
  const taken = new Set<string>()
  const out: T[] = []
  for (const t of ordered) {
    if (out.length === max) break
    const scope = scopeOf(t.address)
    if (scope && taken.has(scope) && !isSpoken(t) && !isWarned(t)) continue
    if (scope) taken.add(scope)
    out.push(t)
  }
  return out
}

/**
 * What a phone's picture has room for (Etap 18): fewer names, each at a size that can be read, so that the
 * picture and its question stand on the first screen. No number and no list reads it.
 */
export const DRAWN_NARROW = 9
export const SHARED_NARROW = 9

/** The ones in the picture, with the tool a link names always among them: it takes the last place. */
export function drawnWith<T extends Pick<MapTool, 'address' | 'people' | 'warnings'>>(ordered: readonly T[], max: number, wanted: string | null): T[] {
  const out = drawnOf(ordered, max)
  const named = wanted ? ordered.find((t) => t.address.toLowerCase() === wanted) : undefined
  return !named || out.includes(named) ? out : [...out.slice(0, max - 1), named]
}

/** Nobody has said if it works. A tool whose people could not be read is not this: it is not known. */
export const isDark = (t: Pick<MapTool, 'people'>): boolean => t.people !== null && !isSpoken(t)

/**
 * The tool the map puts forward until somebody taps one: it has the ring, the question under the
 * picture names it and the panel opens on it. Dark and drawn, and a base library only when there is nothing else (the order
 * of map-first.ts; a registry's warning puts nothing forward here). In "What we share", what both run
 * on goes before a side's own (`first`). null = every drawn tool is lit, or its people were not read.
 */
export function askedAbout(drawn: readonly MapTool[], first: readonly MapTool[] = drawn): MapTool | null {
  return inMapOrder(first.filter(isDark), false)[0] ?? inMapOrder(drawn.filter(isDark), false)[0] ?? null
}

/** A line between two tools: the ids, and how many people said both worked. */
export interface SharedLine { a: string; b: string; people: number }

/**
 * A line means one thing: the same person said both worked. A person here is a wallet with live
 * Trust on both, in any trust contexts; Against joins nothing.
 */
export function sharedLines(tools: readonly Pick<MapTool, 'id' | 'sides'>[]): SharedLine[] {
  const by = tools.map((t) => ({ id: t.id, wallets: new Set((t.sides?.trust ?? []).flatMap((c) => c.people.map((p) => p.wallet.toLowerCase()))) })).filter((t) => t.wallets.size > 0)
  const lines: SharedLine[] = []
  for (let i = 0; i < by.length; i++) for (let j = i + 1; j < by.length; j++) {
    let people = 0
    for (const w of by[i].wallets) if (by[j].wallets.has(w)) people++
    if (people > 0) lines.push({ a: by[i].id, b: by[j].id, people })
  }
  return lines
}

/** The group a tool stands in: its category, or that it declares none, or that we could not read it. */
export type MapGroupId = CategoryId | 'none' | 'unread'
export const groupOf = (view: CategoryView): MapGroupId => (view.status === 'declared' ? view.category : view.status)

/** What a node is called: an agent's name, or its address in short. */
export const nameOf = (t: Pick<MapTool, 'name' | 'address'>): string => t.name ?? shortName(t.address)

/** The short name under a node: the repository, the package or the host, without where it lives. The full address is always beside it. */
export function shortName(address: string): string {
  const [host, ...path] = address.split('?')[0].split('/')
  if (host === 'github.com') return new URLSearchParams(address.split('?')[1] ?? '').get('skill') ?? path[1] ?? address
  if (host === 'npmjs.com') return path.slice(1).join('/') || address
  if (host === 'pypi.org') return path[1] ?? address
  if (host === 'hub.docker.com') return path[path.length - 1] ?? address
  return address
}

/** Can what it runs on be read? A repository, or a package in a registry. */
export const runsOnReadable = (address: string): boolean => /^(?:github\.com\/[^?]+$|npmjs\.com\/package\/|pypi\.org\/project\/)/.test(address)

/** The home page's three maps, and examples /map knows by name. */
export const HOME_MAPS = [
  { name: 'OpenClaw', address: 'github.com/openclaw/openclaw' },
  { name: 'Claude Code Action', address: 'github.com/anthropics/claude-code-action' },
  { name: 'Hermes Agent', address: 'github.com/NousResearch/hermes-agent' },
] as const
