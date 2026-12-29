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
import { factsOfAddress } from './registry-facts-read'
import { unreadFacts } from './registry-facts'
import type { ConfigRow } from './config-check'

/** How many addresses' registries are read at once. */
const AT_ONCE = 6

export async function configRowsOf(named: readonly NamedTool[], now: number = Date.now()): Promise<ConfigRow[]> {
  // What each row asks a registry about: the package pages a tool was named by, else the tool's own address.
  // The list's read warms the registries for every address and every package page in one moment (lib/map-data.ts
  // `warningsOf`): one request to OSV for the whole config. The rows below then read what is already kept.
  const tools = await mapToolsOf(named, now, false)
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
