/**
 * The config check's read, on the server (Etap 17, run B). For the addresses a person left ticked:
 * who has spoken about each (the map's own read: the list's cached answer, nothing new asked of the
 * indexer) and what its registry says (lib/registry-facts-read.ts, the whole read: the registry's
 * document, its release dates, OSV for its latest version, and the repository it names).
 *
 * Nothing of a request is logged, and the addresses are in the body, never in a URL.
 */

import { mapToolsOf } from './map-data'
import type { NamedTool } from './map-read'
import { factsOfAddress, warmFacts } from './registry-facts-read'
import { unreadFacts } from './registry-facts'
import type { ConfigRow } from './config-check'

/** How many addresses' registries are read at once. */
const AT_ONCE = 6

export async function configRowsOf(named: readonly NamedTool[], now: number = Date.now()): Promise<ConfigRow[]> {
  // What each row asks a registry about: the package pages a tool was named by, else the tool's own address.
  const pages = named.flatMap((t) => (t.via?.length ? t.via : [t.address]))
  // The registries' documents and one request to OSV for all of them, while the list is read.
  const [tools] = await Promise.all([mapToolsOf(named, now, false), warmFacts(pages).catch(() => {})])
  const asks = tools.flatMap((tool) => (tool.via?.length ? tool.via : [tool.address]).map((asked) => ({ tool, asked })))
  const rows: ConfigRow[] = new Array(asks.length)
  let next = 0
  const lane = async () => {
    for (let i = next++; i < asks.length; i = next++) {
      const { tool, asked } = asks[i]
      // An agent of our registry has no registry address of its own: nothing to ask.
      const read = await factsOfAddress(tool.name === null ? asked : null, true, {}, now).catch(() => null)
      rows[i] = read ? { asked, tool, facts: read.facts, warnings: read.warnings } : { asked, tool, facts: unreadFacts('npm'), warnings: [] }
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, asks.length) }, lane))
  return rows
}
