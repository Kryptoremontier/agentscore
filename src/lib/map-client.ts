/**
 * The map's requests, from the browser (Etap 16). Everything /map asks for goes through here, so
 * what can leave the page is what these three functions take: a repo's `owner/name`, a list of
 * public addresses, or nothing. A pasted text is never one of their arguments.
 */

import { decodeFromCache } from './json-codec'
import type { RepoAnswer } from './repo-read'
import type { NamedTool } from './map-read'
import type { MapTool } from './map-tools'

/** What a repo's read says, without the bare names (they are in `tools`). */
export type RepoFound = Omit<Extract<RepoAnswer, { status: 'read' }>, 'tools'>

export type RepoMap =
  | { status: 'read'; found: RepoFound; center: MapTool; tools: MapTool[] }
  | { status: 'no-files'; repo: string; center: MapTool }
  | { status: 'missing' }
  /** `busy`: this visitor asked for too many in a minute. */
  | { status: 'unread'; busy: boolean }

type Answer = { success?: boolean; data?: unknown } | null

async function ask(url: string, init?: RequestInit): Promise<{ status: number; data: unknown }> {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => null) as Answer
  return { status: res.status, data: res.ok && body?.success ? decodeFromCache<unknown>(body.data) : null }
}

/** One public repo's map. An answer that does not come is `unread`, never an empty map. */
export async function fetchRepoMap(repo: string, signal?: AbortSignal): Promise<RepoMap> {
  try {
    const { status, data } = await ask(`/api/map/repo?repo=${encodeURIComponent(repo).replace('%2F', '/')}`, { signal })
    const d = data as { answer: RepoFound | { status: 'no-files'; repo: string } | { status: 'missing' }; center: MapTool; tools: MapTool[] } | null
    if (!d) return { status: 'unread', busy: status === 429 }
    if (d.answer.status === 'missing') return { status: 'missing' }
    if (d.answer.status === 'no-files') return { status: 'no-files', repo: d.answer.repo, center: d.center }
    return { status: 'read', found: d.answer, center: d.center, tools: d.tools }
  } catch {
    return { status: 'unread', busy: false }
  }
}

/** What is known about these addresses; null = it couldn't be read. Only the address and where it was named are sent. */
export async function fetchToolsMap(tools: readonly NamedTool[], signal?: AbortSignal): Promise<MapTool[] | null> {
  try {
    const { data } = await ask('/api/map/tools', {
      method: 'POST', signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: tools.map((t) => ({ address: t.address, in: t.in })) }),
    })
    return (data as { tools: MapTool[] } | null)?.tools ?? null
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
