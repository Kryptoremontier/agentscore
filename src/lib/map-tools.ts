/**
 * The tools on the map (Etap 16), as data: which are drawn, in what order, and which lines join them.
 * Pure and browser-safe. Nobody is counted here: the people on a tool are what the list's own read
 * says (lib/items-list.ts, lib/item-tiles.ts), passed through.
 */

import type { StatementSides } from './agent-profile'
import { decodeCategory, type CategoryId, type CategoryView, type CategoryWire } from './item-category'
import type { NamedIn } from './map-read'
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
}

/** The folders of a monorepo whose direct children are read too (lib/repo-read.ts). */
export const WORKSPACE_FOLDERS = ['apps', 'packages', 'services'] as const
/** Where some repos keep their packages instead (crewAI's `lib`, langgraph's `libs`): looked into only when the main folder names no tools. */
export const LIB_FOLDERS = ['lib', 'libs'] as const
const READ_FOLDERS = [...WORKSPACE_FOLDERS, ...LIB_FOLDERS] as const
/** How many of their direct children are looked into: each is asked for the files we read by name. */
export const FOLDERS_MAX = 40
export type WorkspaceFolder = (typeof READ_FOLDERS)[number]
/** The workspace folder a repo's file is in; null = the main folder (`.cursor/mcp.json` is the main folder's own). */
export const folderOf = (file: string): WorkspaceFolder | null => READ_FOLDERS.find((f) => file.startsWith(`${f}/`)) ?? null
/** Only the repo's apps, packages or services name it, not its main folder. */
const onlyInFolders = (t: Pick<MapTool, 'from'>): boolean => !!t.from?.length && t.from.every((f) => folderOf(f) !== null)

/**
 * The headline's two numbers: what the main folder names, and what only the workspace folders add.
 * `folders`: the ones that add. With nothing in the main folder everything counts, and `allInFolders` says so.
 */
export function countedOf(tools: readonly Pick<MapTool, 'from'>[]): { main: number; more: number; folders: WorkspaceFolder[]; allInFolders: boolean } {
  const added = tools.filter(onlyInFolders)
  const folders = READ_FOLDERS.filter((w) => added.some((t) => t.from!.some((f) => folderOf(f) === w)))
  const allInFolders = added.length > 0 && added.length === tools.length
  return { main: allInFolders ? tools.length : tools.length - added.length, more: allInFolders ? 0 : added.length, folders, allInFolders }
}

/** Tools drawn around a repo; the list under the picture has all of them. */
export const DRAWN_MAX = 16

export const isSpoken = (t: Pick<MapTool, 'people'>): boolean => !!t.people && t.people.for + t.people.against > 0

/**
 * The brief's order: what the repo's main folder names before what only its apps, packages or
 * services do (Etap 16, run 1b); inside each, MCP servers, then our list, then what declares a category itself, then the
 * rest; inside those, tools somebody spoke about come first, then the order they were read in.
 */
export function mapRank(t: Pick<MapTool, 'in' | 'listed' | 'category'>): 0 | 1 | 2 | 3 {
  if (t.in === 'mcp') return 0
  if (t.listed) return 1
  return decodeCategory(t.category).status === 'declared' ? 2 : 3
}

export function inMapOrder<T extends MapTool>(tools: readonly T[]): T[] {
  return tools.map((t, i) => ({ t, i, f: onlyInFolders(t) ? 1 : 0, r: mapRank(t), s: isSpoken(t) ? 0 : 1 })).sort((a, b) => a.f - b.f || a.r - b.r || a.s - b.s || a.i - b.i).map((x) => x.t)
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
