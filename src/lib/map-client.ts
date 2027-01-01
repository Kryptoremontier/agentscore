/**
 * The map's requests, from the browser (Etap 16). Everything /map asks for goes through here, so
 * what can leave the page is what these functions take: the address a person typed, a tool's
 * public address, a list of them, or nothing. A pasted text is never one of their arguments, and of
 * the addresses found in one only those the person left ticked are (Etap 17, components/map/MapPaste.tsx).
 */

import type { ShareWay } from './map-post'
import { decodeFromCache } from './json-codec'
import type { MapAnswer } from './map-address'
import type { NamedTool } from './map-read'
import type { MapTool } from './map-tools'
import type { ToolLookup } from './map-data'

export type AddressMap = MapAnswer | { status: 'busy' }

type Answer = { success?: boolean; data?: unknown } | null

async function ask(url: string, init?: RequestInit): Promise<{ status: number; data: unknown }> {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => null) as Answer
  return { status: res.status, data: res.ok && body?.success ? decodeFromCache<unknown>(body.data) : null }
}

/** What one address runs on. An answer that does not come is `unread`, never an empty map. */
export async function fetchAddressMap(q: string, signal?: AbortSignal): Promise<AddressMap> {
  try {
    const { status, data } = await ask(`/api/map/address?q=${encodeURIComponent(q)}`, { signal })
    if (status === 429) return { status: 'busy' }
    return (data as MapAnswer | null) ?? { status: 'unread', host: null }
  } catch {
    return { status: 'unread', host: null }
  }
}

/**
 * The atom a statement about this tool goes on, looked up before the dialog opens. The address is in
 * the body, never in a URL. `pasted`: it came from the person's own text; `allowed`: they pressed
 * "Look it up" for this one address.
 */
export async function fetchTool(address: string, from: { pasted: boolean; allowed: boolean } = { pasted: false, allowed: false }, signal?: AbortSignal): Promise<ToolLookup> {
  try {
    const { data } = await ask('/api/map/tool', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, ...from }) })
    return (data as ToolLookup | null) ?? { status: 'unread' }
  } catch {
    return { status: 'unread' }
  }
}

/** What of a named tool is sent: its address, where it was named, and the package pages it was named by. All three are shown beside its tick. */
export const sentOf = (t: NamedTool) => ({ address: t.address, in: t.in, ...(t.via?.length ? { via: t.via } : {}) })

/**
 * The versions a person's own text names, put back beside the answer in the browser (Etap 20 A): they are in no
 * request. A tool that the answer spells in another letter case is the same tool.
 */
export function withVersions<T extends { address: string; via?: string[] }>(tools: readonly T[], named: readonly NamedTool[]): T[] {
  const by = new Map(named.flatMap((t) => Object.entries(t.versions ?? {}).map(([page, v]) => [page.toLowerCase(), v] as const)))
  return tools.map((t) => {
    const pages = t.via?.length ? t.via : [t.address]
    const mine = pages.flatMap((p) => { const v = by.get(p.toLowerCase()); return v ? [[p, v] as const] : [] })
    return mine.length ? { ...t, versions: Object.fromEntries(mine) } : t
  })
}

/** What is known about these addresses; null = it couldn't be read. Only the address and where it was named are sent. */
export async function fetchToolsMap(tools: readonly NamedTool[], signal?: AbortSignal): Promise<MapTool[] | null> {
  try {
    const { data } = await ask('/api/map/tools', {
      method: 'POST', signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: tools.map(sentOf) }),
    })
    const got = (data as { tools: MapTool[] } | null)?.tools
    return got ? withVersions(got, tools) : null
  } catch {
    return null
  }
}

/** Every tool on the list; null = it couldn't be read. */
export async function fetchWholeMap(signal?: AbortSignal): Promise<MapTool[] | null> {
  try {
    const { data } = await ask('/api/map/whole', { signal })
    return (data as { tools: MapTool[] } | null)?.tools ?? null
  } catch {
    return null
  }
}

/** The tools of a list link, in its order; null = it couldn't be read. `again`: read again after a statement (not counted as a list opened). */
export async function fetchListMap(addresses: readonly string[], again = false, signal?: AbortSignal): Promise<MapTool[] | null> {
  try {
    const { data } = await ask('/api/map/list', {
      method: 'POST', signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ addresses, ...(again ? { again: true } : {}) }),
    })
    return (data as { tools: MapTool[] } | null)?.tools ?? null
  } catch {
    return null
  }
}

/** A person chose a side for a tool on a map (`list`: on a list's), or pressed one of the two buttons under the picture: counted as a number, and nothing about it is sent. */
export function tellFromMap(from: 'map' | 'list' | 'button'): void {
  void fetch('/api/map/said', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from }), keepalive: true }).catch(() => {})
}

/** A map was shared this way (lib/map-post.ts `SHARE_WAYS`): counted as a number, and nothing about the map is sent. */
export function tellShared(way: ShareWay): void {
  void fetch('/api/map/said', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: `share-${way}` }), keepalive: true }).catch(() => {})
}
