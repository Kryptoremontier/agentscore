/**
 * The config check, from the browser (Etap 17, run B). The one request it makes: the addresses a
 * person left ticked, in the body of a POST, never in a URL. What of each is sent is `sentOf`
 * (lib/map-client.ts): its address, where it was named, and the package pages it was named by, all
 * three shown beside its tick. Nothing is stored here and nothing is logged.
 */

import type { ConfigRow } from './config-check'
import { decodeFromCache } from './json-codec'
import { sentOf } from './map-client'
import type { NamedTool } from './map-read'

export const CONFIG_CHECK_ROUTE = '/api/check/config'

/** What each ticked address's registry says, and who has spoken about it; null = the answer did not come. */
export async function fetchConfigRows(tools: readonly NamedTool[]): Promise<ConfigRow[] | null> {
  try {
    const res = await fetch(CONFIG_CHECK_ROUTE, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: tools.map(sentOf) }),
    })
    const body = await res.json().catch(() => null) as { success?: boolean; data?: unknown } | null
    if (!res.ok || !body?.success) return null
    return decodeFromCache<{ rows: ConfigRow[] }>(body.data)?.rows ?? null
  } catch {
    return null
  }
}
