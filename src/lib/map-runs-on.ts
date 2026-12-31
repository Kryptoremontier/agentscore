/**
 * "Runs on 1 tool" on a card's row (2026-12-30): the number the thing's own map has in its heading, when it
 * can be known cheaply. A package: its registry's page, the read its map makes (kept 6 hours, `loadPackage`).
 * A repository: only the number its map left when it was last read (lib/map-svg-store.ts), while that is
 * fresh; a card never starts a read of a repository. Anything else, or a failed read: null, not known, and
 * the row keeps its name. Counts nothing about people.
 */

import { parseItemAddress } from './item-address'
import { MAP_TOOLS_MAX } from './map-data'
import { seedOfPackage } from './package-seeds'
import { loadPackage } from './repo-read'
import { lookPicture } from './map-svg-store'

export interface RunsOnDeps { load?: typeof loadPackage; look?: typeof lookPicture }

/** Never throws. */
export async function runsOnCount(address: string, { load = loadPackage, look = lookPicture }: RunsOnDeps = {}): Promise<number | null> {
  try {
    const parsed = parseItemAddress(address)
    const ref = parsed.status === 'item' ? parsed.item.existence : null
    if (parsed.status !== 'item' || !ref) return null
    if (ref.host === 'github') {
      if (parsed.item.kind !== 'github-repo') return null
      const kept = await look(`${ref.owner}/${ref.repo}`)
      // 0 there means the files that were read name none, which is not "runs on nothing".
      return kept.status === 'kept' && !kept.stale ? kept.kept.picture?.tools || null : null
    }
    const answer = await load(`${ref.host}:${ref.host === 'pypi' ? ref.name.toLowerCase() : ref.name}`)
    if (answer.status !== 'read') return null
    // The map's own middle is left out, and two spellings of one address are one tool there.
    const center = (seedOfPackage(ref.host, ref.name) ?? answer.address).toLowerCase()
    return Math.min(MAP_TOOLS_MAX, new Set(answer.tools.map((t) => t.address.toLowerCase()).filter((a) => a !== center)).size)
  } catch {
    return null
  }
}
