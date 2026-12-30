/**
 * The way through the map (2026-12-30): a tool opened from inside a map, and the way back. Pure and
 * browser-safe.
 *
 * The link has addresses only: `?q=<the open one>&from=<up to four before it>` (lib/map-links.ts). What a
 * link cannot say is noted on the browser's own history entry: which view it was, where the way began when
 * that was no single address (two sides, a list, the whole map, a pasted text), and how many entries of this
 * page lie before it, so that a step back is the browser's own Back. Of a pasted text the entry says only
 * that there was one: its tools stay in the page's memory.
 */

import { FROM_MAX, MAP_HREF, mapHref, mapShareHref } from './map-links'
import { listHref } from './map-list'
import { shortName } from './map-tools'
import { MAP_OPEN, MAP_YOUR_AGENT, mapListTitle, mapOpenPair } from './people-copy'

/** Where a way began, when it was not one address. */
export type Root = { kind: 'share'; a: string; b: string } | { kind: 'list'; addresses: string[] } | { kind: 'whole'; q: string | null } | { kind: 'pasted' }
export type WayView = 'yours' | 'share' | 'whole'
/** One history entry's note. `depth`: how many steps of this way lie right behind it in the browser's history. */
export interface Way { view: WayView | null; pasted: boolean; root: Root | null; depth: number }

export const NO_NOTE: Way = { view: null, pasted: false, root: null, depth: 0 }
/** The middle of a pasted text's map: it has no address and no atom. */
export const PASTED_ID = 'pasted'

const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 2048
function rootOf(v: unknown): Root | null {
  const r = v as Partial<Record<'kind' | 'a' | 'b' | 'q', unknown>> & { addresses?: unknown } | null
  if (!r || typeof r !== 'object') return null
  if (r.kind === 'share' && text(r.a) && text(r.b)) return { kind: 'share', a: r.a, b: r.b }
  if (r.kind === 'list' && Array.isArray(r.addresses) && r.addresses.length > 0 && r.addresses.every(text)) return { kind: 'list', addresses: r.addresses }
  if (r.kind === 'whole') return { kind: 'whole', q: text(r.q) ? r.q : null }
  return r.kind === 'pasted' ? { kind: 'pasted' } : null
}

/** What an entry of the browser's history says; an entry without a note, or with a broken one, says nothing. */
export function historyOf(state: unknown = typeof window === 'undefined' ? null : window.history.state): Way {
  const way = (state as { mapWay?: Partial<Way> } | null)?.mapWay
  if (!way || typeof way !== 'object') return NO_NOTE
  return {
    view: way.view === 'yours' || way.view === 'share' || way.view === 'whole' ? way.view : null,
    pasted: way.pasted === true, root: rootOf(way.root),
    depth: Number.isInteger(way.depth) && way.depth! > 0 ? way.depth! : 0,
  }
}
/** The note as an entry holds it. */
export const noteOf = (way: Way): { mapWay: Way } => ({ mapWay: way })

/** The way's beginning in words, for its button. */
export function rootWords(root: Root): string {
  if (root.kind === 'share') return mapOpenPair(shortName(root.a), shortName(root.b))
  if (root.kind === 'list') return mapListTitle(root.addresses.length)
  return root.kind === 'whole' ? MAP_OPEN.whole : MAP_YOUR_AGENT
}
export const hrefOfRoot = (root: Root): string => (root.kind === 'share' ? mapShareHref(root.a, root.b) : root.kind === 'list' ? listHref(root.addresses) : root.kind === 'whole' && root.q ? mapHref(root.q) : MAP_HREF)

/**
 * One tool opened: the way before it and its entry's note. `now`: the open address the tool is opened from,
 * null when that is no single address and `root` says what it is. Past `FROM_MAX` the oldest are let go,
 * the beginning first.
 */
export function wayTo(now: string | null, from: readonly string[], root: Root | null, depth: number): { from: string[]; way: Way } {
  const all = now ? [...from, now] : []
  const kept = all.slice(-FROM_MAX)
  const fits = all.length + (root ? 1 : 0) <= FROM_MAX
  return { from: kept, way: { view: 'yours', pasted: false, root: fits ? root : null, depth: depth + 1 } }
}
