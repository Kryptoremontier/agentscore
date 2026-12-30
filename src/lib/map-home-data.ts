/**
 * What the home page's map reads (Etap 16, run 1d), on the server: the three examples through the very
 * function /map answers with (`mapAnswerOf`), so the numbers cannot differ. It runs when the page is
 * regenerated, never for a visitor: GitHub is asked at most once per repo per kept reading (6 h), and a
 * registry only about the tools that are drawn (`drawnOnly`).
 */

import { mapAnswerOf } from './map-address'
import { HOME_MAPS, homeMapsOf, type HomeMap } from './map-home'
import { readWithFreshness, runWithReadLedger } from './server-cache'

/** One example's reading holds the page no longer than this; it is then said to be unread. */
export const HOME_MAP_TIMEOUT_MS = 20_000

export async function readHomeMaps(read: typeof mapAnswerOf = mapAnswerOf, timeoutMs: number = HOME_MAP_TIMEOUT_MS): Promise<HomeMap[]> {
  return homeMapsOf(await Promise.all(HOME_MAPS.map(async ({ address }) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const { value, freshness } = await Promise.race([
        runWithReadLedger(() => readWithFreshness(() => read(address, true))),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs} ms`)), timeoutMs) }),
      ])
      if (value.status !== 'repo') console.warn(`[home-map] ${address}: ${value.status}`)
      return { answer: value, readAt: freshness.dataReadAt }
    } catch (err) {
      console.warn(`[home-map] ${address} unread:`, err instanceof Error ? err.message : err)
      return { answer: null, readAt: null }
    } finally {
      clearTimeout(timer)
    }
  })))
}
